"""한글 ArgyllCMS 웹앱 Flask 서버 및 JSON API."""

from __future__ import annotations

import json
import os
import subprocess
import sys
from dataclasses import asdict
from pathlib import Path
from typing import Any, Dict, List, Optional

from flask import Flask, jsonify, render_template, request, send_from_directory

from ..core import commands as cmd_mod
from ..core.config import (
    TAB_IDS,
    ConfigManager,
    detect_argyll_bin,
    get_argyll_ref_dir,
    get_argyll_usb_dir,
    resolve_preset_state,
    validate_argyll_bin,
)
from ..core.custom_patches import (
    estimate_lab_patch_count,
    estimate_lch_patch_count,
    generate_custom_patches,
    generate_lab_coordinates,
    generate_lch_coordinates,
    inject_patches_into_ti1,
)
from ..core.presets_data import (
    DISPLAY_CAL_PRESETS,
    DISPLAY_PROFILE_PRESETS,
    INPUT_PROFILE_PRESETS,
    PRINTER_CAL_PRESETS,
    PRINTER_PROFILE_PRESETS,
)
from ..core.runner import launch_interactive_console
from ..core.spectrum import compute_daylight_spectrum, generate_spectrum_file, normalize_illuminant_code
from .runner_web import WebDriverManager, WebProcessManager

_COMMAND_BUILDERS = {
    "dispwin_set": lambda p: cmd_mod.build_dispwin_set(p.get("icc_path", "")),
    "dispwin_clear": lambda _p: cmd_mod.build_dispwin_clear(),
    "dispwin_check": lambda _p: cmd_mod.build_dispwin_check(),
    "iccdump": lambda p: cmd_mod.build_iccdump(p.get("icc_path", "")),
    "dispcal_check": lambda _p: cmd_mod.build_dispcal_check(),
    "dispcal": cmd_mod.build_dispcal,
    "dispcal_report_cal": lambda p: cmd_mod.build_dispcal_report(p, calibrated=True),
    "dispcal_report_uncal": lambda p: cmd_mod.build_dispcal_report(p, calibrated=False),
    "display_targen": cmd_mod.build_display_targen,
    "dispread": cmd_mod.build_dispread,
    "display_colprof": cmd_mod.build_display_colprof,
    "printer_targen": cmd_mod.build_printer_targen,
    "printtarg": cmd_mod.build_printtarg,
    "chartread_check": lambda _p: cmd_mod.build_chartread_check(),
    "chartread": cmd_mod.build_chartread,
    "printer_colprof": cmd_mod.build_printer_colprof,
    "printer_cal_targen": cmd_mod.build_printer_cal_targen,
    "printcal": cmd_mod.build_printcal,
    "applycal": cmd_mod.build_applycal,
    "scanin": cmd_mod.build_scanin,
    "input_colprof": cmd_mod.build_input_colprof,
}


def _choices_payload() -> Dict[str, List[Dict[str, str]]]:
    def to_list(items: list[tuple[str, str]]) -> List[Dict[str, str]]:
        return [{"value": v, "label": lbl} for v, lbl in items]

    return {
        "colorant_combinations": to_list(cmd_mod.COLORANT_COMBINATIONS),
        "add_colorants": to_list(cmd_mod.ADD_COLORANTS),
        "ofps_overrides": to_list(cmd_mod.OFPS_OVERRIDES),
        "print_instruments": to_list(cmd_mod.PRINT_INSTRUMENTS),
        "paper_sizes": to_list(cmd_mod.PAPER_SIZES),
        "illuminants": to_list(cmd_mod.ILLUMINANTS),
        "fwa_illuminants": to_list(cmd_mod.FWA_ILLUMINANTS),
        "viewing_conditions_in": to_list(cmd_mod.VIEWING_CONDITIONS_IN),
        "viewing_conditions_out": to_list(cmd_mod.VIEWING_CONDITIONS_OUT),
        "display_types": to_list(cmd_mod.DISPLAY_TYPES),
        "quality_levels": to_list(cmd_mod.QUALITY_LEVELS),
        "colprof_quality_levels": to_list(cmd_mod.COLPROF_QUALITY_LEVELS),
        "colprof_algorithms": to_list(cmd_mod.COLPROF_ALGORITHMS),
        "rendering_intents": to_list(cmd_mod.RENDERING_INTENTS),
        "chartread_filters": to_list(cmd_mod.CHARTREAD_FILTERS),
        "black_ink_generation": to_list(cmd_mod.BLACK_INK_GENERATION),
    }


def _paths_payload(cfg_mgr: ConfigManager, argyll_bin: str) -> Dict[str, str]:
    ref_dir = get_argyll_ref_dir(argyll_bin)

    def _ref_file(name: str) -> str:
        if not ref_dir:
            return ""
        p = os.path.join(ref_dir, name)
        return p if os.path.isfile(p) else ""

    return {
        "ref_dir": ref_dir,
        "usb_dir": get_argyll_usb_dir(argyll_bin),
        "illuminants_dir": str(cfg_mgr.illuminants_dir),
        "data_dir": str(cfg_mgr.data_dir),
        "log_file": str(cfg_mgr.log_file),
        "ref_srgb": _ref_file("sRGB.icm"),
        "ref_cmyk": _ref_file("cmyk.icm"),
        "ref_adobergb": _ref_file("ClayRGB1998.icm"),
    }


def _presets_payload(config_mgr: ConfigManager, argyll_bin: str) -> Dict[str, Any]:
    rec_map = {
        "printer_profile": PRINTER_PROFILE_PRESETS,
        "display_cal": DISPLAY_CAL_PRESETS,
        "display_profile": DISPLAY_PROFILE_PRESETS,
        "printer_cal": PRINTER_CAL_PRESETS,
        "input_profile": INPUT_PROFILE_PRESETS,
        "custom_patches": [],
    }
    recommended = {
        k: [{"name": n, "desc": d, "state": resolve_preset_state(st, argyll_bin)} for n, d, st in items]
        for k, items in rec_map.items()
    }
    user = {tid: config_mgr.list_presets(tid) for tid in TAB_IDS if tid != "home"}
    return {"recommended": recommended, "user": user}


def create_app(config_mgr: Optional[ConfigManager] = None) -> Flask:
    cfg_mgr = config_mgr or ConfigManager()
    cfg = cfg_mgr.load()

    app = Flask(
        __name__,
        template_folder="templates",
        static_folder="static",
    )
    app.config["JSON_AS_ASCII"] = False

    proc_mgr = WebProcessManager(cfg_mgr.log_file)
    drv_mgr = WebDriverManager(cfg_mgr.app_root)

    def _resolve_working_path(raw: str) -> str:
        text = (raw or "").strip()
        if not text:
            return ""
        if os.path.isabs(text):
            return text
        return os.path.join(cfg.working_folder, text)

    fonts_dir = Path(os.path.abspath(__file__)).parents[2] / "assets" / "fonts"

    app.config["TRUSTED_HOSTS"] = ["127.0.0.1"]

    @app.before_request
    def local_only():
        if request.remote_addr != "127.0.0.1":
            return "", 403
        if request.path.startswith("/api/"):
            if request.headers.get("X-SenaCore") != "local":
                return "", 403
            if request.method != "GET" and request.headers.get("Origin") != request.host_url.rstrip("/"):
                return "", 403

    @app.after_request
    def local_headers(response):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
            "object-src 'none'; frame-ancestors 'none'; base-uri 'none'")
        response.headers["Cache-Control"] = "no-store"
        return response

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/assets/fonts/<path:filename>")
    def serve_fonts(filename: str):
        return send_from_directory(str(fonts_dir), filename)

    @app.get("/api/bootstrap")
    def api_bootstrap():
        ok, msg = validate_argyll_bin(cfg.argyll_bin)
        return jsonify(
            {
                "config": asdict(cfg),
                "argyll_status": {"ok": ok, "message": msg},
                "paths": _paths_payload(cfg_mgr, cfg.argyll_bin),
                "choices": _choices_payload(),
                "presets": _presets_payload(cfg_mgr, cfg.argyll_bin),
            }
        )

    @app.post("/api/settings")
    def api_settings():
        data = request.get_json(silent=True) or {}
        action = data.get("action")

        if action == "auto_detect_argyll":
            found = detect_argyll_bin(cfg_mgr.app_root)
            if found:
                cfg.argyll_bin = found
                cfg_mgr.save(cfg)
            ok, msg = validate_argyll_bin(cfg.argyll_bin)
            return jsonify({"ok": bool(found), "config": asdict(cfg), "argyll_status": {"ok": ok, "message": msg}})

        if action == "reset_tabs":
            cfg.tab_states.clear()
            cfg_mgr.save(cfg)
            return jsonify({"ok": True, "config": asdict(cfg)})

        for key in (
            "argyll_bin",
            "working_folder",
            "theme",
            "font_size",
            "expert_mode",
            "last_tab",
            "console_expanded",
            "auto_check_i1studio_driver",
            "tab_states",
        ):
            if key in data:
                if key == "working_folder":
                    wf = str(data[key] or "").strip()
                    if wf and os.path.isdir(wf):
                        cfg.working_folder = wf
                elif key == "font_size":
                    cfg.font_size = max(9, min(16, int(data[key])))
                elif key == "theme":
                    if data[key] in ("light", "dark"):
                        cfg.theme = data[key]
                else:
                    setattr(cfg, key, data[key])

        cfg_mgr.save(cfg)
        ok, msg = validate_argyll_bin(cfg.argyll_bin)
        return jsonify(
            {
                "ok": True,
                "config": asdict(cfg),
                "argyll_status": {"ok": ok, "message": msg},
                "paths": _paths_payload(cfg_mgr, cfg.argyll_bin),
            }
        )

    @app.post("/api/build_command")
    def api_build_command():
        data = request.get_json(silent=True) or {}
        tool = str(data.get("tool", ""))
        params = data.get("params") or {}
        builder = _COMMAND_BUILDERS.get(tool)
        if builder is None:
            return jsonify({"error": f"알 수 없는 도구: {tool}"}), 400
        return jsonify({"command": builder(params)})

    @app.post("/api/run")
    def api_run():
        data = request.get_json(silent=True) or {}
        cmd = str(data.get("command", "")).strip()
        interactive = bool(data.get("interactive", False))
        force = bool(data.get("force", False))

        if not cmd:
            return jsonify({"ok": False, "error": "실행할 명령어가 비어 있습니다."}), 400

        ok, msg = validate_argyll_bin(cfg.argyll_bin)
        if not ok:
            return jsonify({"ok": False, "error": f"{msg} [환경 설정]의 Argyll/bin 폴더를 먼저 확인해 주세요."}), 400

        tool_name = cmd.split(" ", 1)[0].strip().strip('"').lower()
        if not force and tool_name in ("dispcal", "dispread", "chartread", "spotread"):
            drv_state = drv_mgr.get_cached_or_refresh(refresh=False)
            res = drv_state.get("result") or {}
            if res.get("status") == "driver_missing":
                return jsonify(
                    {
                        "ok": False,
                        "needs_driver_warning": True,
                        "message": "Windows 장치 관리자에서 i1Studio 상태를 먼저 확인하세요.",
                    }
                )

        if interactive:
            try:
                launch_interactive_console(cmd, cfg.argyll_bin, cfg.working_folder)
                proc_mgr.append_info(f"(대화형 콘솔 실행) {cmd}")
                return jsonify({"ok": True, "interactive": True})
            except Exception as exc:
                return jsonify({"ok": False, "error": str(exc)}), 500

        try:
            proc_mgr.run(cmd, cfg.argyll_bin, cfg.working_folder)
            return jsonify({"ok": True, "interactive": False})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 409

    @app.post("/api/run_sequence")
    def api_run_sequence():
        data = request.get_json(silent=True) or {}
        raw_steps = data.get("steps") or []
        steps = [
            (str(s.get("label", "")).strip(), str(s.get("command", "")).strip())
            for s in raw_steps
            if isinstance(s, dict) and str(s.get("command", "")).strip()
        ]
        if not steps:
            return jsonify({"ok": False, "error": "실행할 단계 명령이 없습니다."}), 400

        ok, msg = validate_argyll_bin(cfg.argyll_bin)
        if not ok:
            return jsonify({"ok": False, "error": f"{msg} [환경 설정]의 Argyll/bin 폴더를 먼저 확인해 주세요."}), 400

        try:
            proc_mgr.run_sequence(steps, cfg.argyll_bin, cfg.working_folder)
            return jsonify({"ok": True, "step_total": len(steps)})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 409

    @app.get("/api/workflow/status")
    def api_workflow_status():
        raw_name = str(request.args.get("name", "")).strip()
        stem = os.path.splitext(os.path.basename(raw_name))[0] if raw_name else ""
        out_icc = str(request.args.get("output_icc", "")).strip()

        wf = cfg.working_folder
        ti1_exists = bool(stem and os.path.isfile(os.path.join(wf, f"{stem}.ti1")))
        ti2_exists = bool(stem and os.path.isfile(os.path.join(wf, f"{stem}.ti2")))
        ti3_exists = bool(stem and os.path.isfile(os.path.join(wf, f"{stem}.ti3")))
        cal_exists = bool(stem and os.path.isfile(os.path.join(wf, f"{stem}.cal")))

        chart_files: List[str] = []
        if stem and os.path.isdir(wf):
            prefix = stem.lower()
            for fname in sorted(os.listdir(wf)):
                low = fname.lower()
                if not low.endswith((".tif", ".tiff", ".ps", ".eps")):
                    continue
                f_stem = os.path.splitext(low)[0]
                if f_stem == prefix or f_stem.startswith(prefix + "_"):
                    chart_files.append(fname)

        icc_name = out_icc or (f"{stem}.icc" if stem else "")
        icc_path = os.path.join(wf, icc_name) if icc_name else ""
        if icc_name and not os.path.isfile(icc_path) and not icc_name.lower().endswith((".icc", ".icm")):
            for ext in (".icc", ".icm"):
                cand = os.path.join(wf, icc_name + ext)
                if os.path.isfile(cand):
                    icc_path = cand
                    icc_name = icc_name + ext
                    break
        if icc_name and not os.path.isfile(icc_path) and icc_name.lower().endswith(".icc"):
            other = os.path.splitext(icc_path)[0] + ".icm"
            if os.path.isfile(other):
                icc_path, icc_name = other, os.path.basename(other)
        icc_exists = bool(icc_path and os.path.isfile(icc_path))

        return jsonify(
            {
                "working_folder": wf,
                "stem": stem,
                "ti1_exists": ti1_exists,
                "ti2_exists": ti2_exists,
                "ti3_exists": ti3_exists,
                "cal_exists": cal_exists,
                "chart_files": chart_files,
                "icc_exists": icc_exists,
                "icc_name": icc_name if icc_exists else "",
                "icc_path": icc_path if icc_exists else "",
            }
        )

    @app.get("/api/runner/status")
    def api_runner_status():
        since = int(request.args.get("since", "0"))
        return jsonify(proc_mgr.get_status(since=since))

    @app.post("/api/runner/stop")
    def api_runner_stop():
        stopped = proc_mgr.stop()
        return jsonify({"ok": True, "stopped": stopped})

    @app.post("/api/runner/clear")
    def api_runner_clear():
        proc_mgr.clear()
        return jsonify({"ok": True})

    @app.get("/api/driver/status")
    def api_driver_status():
        refresh = request.args.get("refresh", "0") == "1"
        return jsonify(drv_mgr.get_cached_or_refresh(refresh=refresh))

    @app.post("/api/spectrum/preview")
    def api_spectrum_preview():
        data = request.get_json(silent=True) or {}
        try:
            code, tc = normalize_illuminant_code(data.get("illuminant", 55))
            uv = float(data.get("uv", 1.0))
            wl, vals = compute_daylight_spectrum(code, uv)
            return jsonify({"ok": True, "code": code, "tc": tc, "uv": uv, "wavelengths": wl, "values": vals})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 400

    @app.post("/api/spectrum/generate")
    def api_spectrum_generate():
        data = request.get_json(silent=True) or {}
        try:
            code, _ = normalize_illuminant_code(data.get("illuminant", 55))
            uv = float(data.get("uv", 1.0))
            out_path = generate_spectrum_file(str(cfg_mgr.illuminants_dir), code, uv)
            return jsonify({"ok": True, "path": out_path})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 400

    @app.post("/api/custom_patches/generate")
    def api_custom_patches_generate():
        data = request.get_json(silent=True) or {}
        space = str(data.get("space", "LCh"))
        profile = _resolve_working_path(str(data.get("profile", "")))
        if not profile or not os.path.isfile(profile):
            return jsonify({"ok": False, "error": "유효한 기준 RGB ICC 프로파일을 선택해 주세요."}), 400

        try:
            if space == "LCh":
                l0 = float(data.get("l0", 0))
                l1 = float(data.get("l1", 100))
                ls = int(data.get("ls", 101))
                c1 = float(data.get("c1", 1))
                cs = int(data.get("cs", 2))
                h0 = float(data.get("h0", 0))
                h1 = float(data.get("h1", 360))
                est = estimate_lch_patch_count(ls, cs, h0, h1)
                coords = generate_lch_coordinates(l0, l1, ls, c1, cs, h0, h1)
            else:
                l0 = float(data.get("l0", 0))
                l1 = float(data.get("l1", 100))
                ls = int(data.get("ls", 101))
                a0 = float(data.get("a0", -1))
                a1 = float(data.get("a1", 1))
                as_ = int(data.get("as", 3))
                b0 = float(data.get("b0", -1))
                b1 = float(data.get("b1", 1))
                bs = int(data.get("bs", 3))
                est = estimate_lab_patch_count(ls, as_, bs)
                coords = generate_lab_coordinates(l0, l1, ls, a0, a1, as_, b0, b1, bs)

            patches = generate_custom_patches(
                space=space,
                coords=coords,
                profile_path=profile,
                argyll_bin=cfg.argyll_bin,
                working_folder=cfg.working_folder,
            )
            return jsonify(
                {
                    "ok": True,
                    "space": space,
                    "estimated": est,
                    "count": len(patches),
                    "patches": [list(p) for p in patches],
                }
            )
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 500

    @app.post("/api/custom_patches/merge")
    def api_custom_patches_merge():
        data = request.get_json(silent=True) or {}
        ti1_path = _resolve_working_path(str(data.get("ti1_path", "")))
        profile = _resolve_working_path(str(data.get("profile", "")))
        suffix = str(data.get("suffix", "_modified"))
        raw_patches = data.get("patches") or []
        patches = [tuple(float(x) for x in row) for row in raw_patches]

        try:
            out_path, total_sets = inject_patches_into_ti1(
                ti1_path=ti1_path,
                patches=patches,  # type: ignore[arg-type]
                profile_path=profile,
                suffix=suffix,
                argyll_bin=cfg.argyll_bin,
                working_folder=cfg.working_folder,
            )
            return jsonify({"ok": True, "path": out_path, "total_sets": total_sets})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 400

    @app.get("/api/presets/<tab_id>")
    def api_list_presets(tab_id: str):
        return jsonify({"presets": cfg_mgr.list_presets(tab_id)})

    @app.post("/api/presets/<tab_id>")
    def api_save_preset(tab_id: str):
        data = request.get_json(silent=True) or {}
        name = str(data.get("name", "")).strip()
        state = data.get("state") or {}
        try:
            cfg_mgr.save_preset(tab_id, name, state)
            return jsonify({"ok": True, "presets": cfg_mgr.list_presets(tab_id)})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 400

    @app.get("/api/presets/<tab_id>/<name>")
    def api_load_preset(tab_id: str, name: str):
        try:
            state = cfg_mgr.load_preset(tab_id, name)
            return jsonify({"ok": True, "state": state})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 404

    @app.delete("/api/presets/<tab_id>/<name>")
    def api_delete_preset(tab_id: str, name: str):
        try:
            deleted = cfg_mgr.delete_preset(tab_id, name)
            return jsonify({"ok": deleted, "presets": cfg_mgr.list_presets(tab_id)})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 400

    @app.get("/api/working_files")
    def api_working_files():
        files: List[str] = []
        if os.path.isdir(cfg.working_folder):
            files = sorted(
                f
                for f in os.listdir(cfg.working_folder)
                if f.lower().endswith((".tif", ".tiff", ".ps", ".eps"))
            )
        return jsonify({"working_folder": cfg.working_folder, "files": files})

    @app.post("/api/open_path")
    def api_open_path():
        data = request.get_json(silent=True) or {}
        kind = data.get("kind", "")
        raw_path = str(data.get("path", "")).strip()

        if kind == "colorcpl":
            try:
                subprocess.Popen(["colorcpl.exe"])
                return jsonify({"ok": True})
            except Exception as exc:
                return jsonify({"ok": False, "error": str(exc)}), 500

        if kind == "select_file":
            target = _resolve_working_path(raw_path)
            if not target or not os.path.exists(target):
                return jsonify({"ok": False, "error": f"파일을 찾을 수 없습니다: {target}"}), 404
            try:
                if os.name == "nt":
                    subprocess.Popen(["explorer.exe", f"/select,{os.path.normpath(target)}"])
                else:
                    os.startfile(os.path.dirname(target))
                return jsonify({"ok": True, "path": target})
            except Exception as exc:
                return jsonify({"ok": False, "error": str(exc)}), 500

        if kind == "working_dir":
            target = cfg.working_folder
        elif kind == "usb_dir":
            target = get_argyll_usb_dir(cfg.argyll_bin)
        elif kind == "data_dir":
            target = str(cfg_mgr.data_dir)
        elif kind == "log_file":
            target = str(cfg_mgr.log_file)
        elif kind == "working_file":
            target = os.path.join(cfg.working_folder, raw_path)
        else:
            target = _resolve_working_path(raw_path)

        if not target or not os.path.exists(target):
            return jsonify({"ok": False, "error": f"경로를 찾을 수 없습니다: {target}"}), 404
        try:
            if not os.path.isdir(target) and Path(target).suffix.lower() not in {
                ".tif", ".tiff", ".ps", ".eps", ".log", ".icc", ".icm", ".txt", ".sp", ".ti1", ".ti2", ".ti3"
            }:
                return jsonify({"ok": False, "error": "지원하지 않는 파일 형식입니다."}), 400
            os.startfile(target)
            return jsonify({"ok": True, "path": target})
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 500

    @app.post("/api/browse")
    def api_browse():
        data = request.get_json(silent=True) or {}
        mode = str(data.get("mode", "file"))  # file | save_file | dir
        title = str(data.get("title", "선택"))
        quick = str(data.get("quick_dir", ""))
        relative = bool(data.get("relative", False))
        stem_only = bool(data.get("stem_only", False))
        filetypes = data.get("filetypes") or [["모든 파일", "*.*"]]

        if quick == "ref":
            init_dir = get_argyll_ref_dir(cfg.argyll_bin) or cfg.working_folder
        elif quick == "illuminants":
            init_dir = str(cfg_mgr.illuminants_dir)
        else:
            init_dir = cfg.working_folder

        if not os.path.isdir(init_dir):
            init_dir = os.path.expanduser("~")

        from ..picker import browse
        try:
            chosen = browse(mode, title, init_dir, filetypes)
        except Exception as exc:
            return jsonify({"ok": False, "error": str(exc)}), 500

        if not chosen:
            return jsonify({"ok": True, "cancelled": True, "path": ""})

        if stem_only:
            out_val = os.path.splitext(os.path.basename(chosen))[0]
        elif relative:
            try:
                out_val = os.path.relpath(chosen, cfg.working_folder)
            except ValueError:
                out_val = chosen
        else:
            out_val = chosen

        return jsonify({"ok": True, "cancelled": False, "path": out_val})

    return app
