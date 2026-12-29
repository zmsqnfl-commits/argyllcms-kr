"""애플리케이션 설정, Argyll 경로 자동 탐색, 작업 폴더 및 프리셋 관리."""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

from .spectrum import generate_spectrum_file

TAB_IDS = (
    "home",
    "printer_profile",
    "display_cal",
    "display_profile",
    "printer_cal",
    "input_profile",
    "custom_patches",
)

REQUIRED_ARGYLL_EXES = ("dispcal.exe", "targen.exe", "colprof.exe")


def get_app_root() -> Path:
    import sys
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parents[2]


def detect_argyll_bin(app_root: Optional[Path] = None) -> str:
    """앱 폴더 내 Argyll_V*/bin 또는 Argyll*/bin 경로를 자동 탐색한다."""
    root = app_root or get_app_root()
    candidates: List[Path] = []
    exact = root / "Argyll_V3.5.0" / "bin"
    if exact.is_dir():
        candidates.append(exact)

    for entry in sorted(root.iterdir(), reverse=True):
        if entry.is_dir() and entry.name.lower().startswith("argyll"):
            bin_dir = entry / "bin"
            if bin_dir.is_dir() and bin_dir not in candidates:
                candidates.append(bin_dir)

    for cand in candidates:
        if validate_argyll_bin(str(cand))[0]:
            return str(cand)
    return str(candidates[0]) if candidates else ""


def validate_argyll_bin(bin_path: str) -> tuple[bool, str]:
    """Argyll/bin 폴더의 유효성과 버전을 확인한다."""
    cleaned = (bin_path or "").strip()
    if not cleaned:
        return False, "Argyll/bin 경로가 지정되지 않았습니다."
    p = Path(cleaned)
    if not p.is_absolute() or not p.is_dir():
        return False, f"폴더를 찾을 수 없습니다: {cleaned}"

    missing = [exe for exe in REQUIRED_ARGYLL_EXES if not (p / exe).is_file()]
    if missing:
        return False, f"필수 실행 파일 누락: {', '.join(missing)}"

    parent_name = p.parent.name
    return True, f"{parent_name} 연결됨" if parent_name else "ArgyllCMS 연결됨"


def get_argyll_ref_dir(bin_path: str) -> str:
    """Argyll/bin에 대응하는 ref 폴더 경로를 반환한다."""
    if not bin_path:
        return ""
    ref_dir = Path(bin_path).parent / "ref"
    return str(ref_dir) if ref_dir.is_dir() else ""


def get_argyll_usb_dir(bin_path: str) -> str:
    """Argyll/bin에 대응하는 usb 드라이버 폴더 경로를 반환한다."""
    if not bin_path:
        return ""
    usb_dir = Path(bin_path).parent / "usb"
    return str(usb_dir) if usb_dir.is_dir() else ""


@dataclass
class AppConfig:
    argyll_bin: str = ""
    working_folder: str = field(default_factory=lambda: os.path.expanduser("~"))
    theme: str = "light"
    font_size: int = 10
    expert_mode: bool = False
    last_tab: int = 0
    window_x: int = 80
    window_y: int = 60
    window_w: int = 1260
    window_h: int = 840
    window_maximized: bool = False
    console_expanded: bool = False
    auto_check_i1studio_driver: bool = True
    tab_states: Dict[str, Dict[str, Any]] = field(default_factory=dict)


class ConfigManager:
    """설정, 로그 경로, 광원 스펙트럼 폴더 및 탭별 사용자 프리셋 관리."""

    def __init__(self, app_root: Optional[Path] = None):
        self.app_root = app_root or get_app_root()
        self.data_dir = (Path(os.environ["LOCALAPPDATA"]) / "SenaCore" / "ColorStudioBundle" if app_root is None else self.app_root / "data")
        self.presets_dir = self.data_dir / "presets"
        self.illuminants_dir = self.data_dir / "illuminants"
        self.logs_dir = self.data_dir / "logs"
        self.settings_file = self.data_dir / "settings.json"
        self.log_file = self.logs_dir / "argyll_gui_kr.log"

        self.ensure_directories()

    def ensure_directories(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.presets_dir.mkdir(parents=True, exist_ok=True)
        self.illuminants_dir.mkdir(parents=True, exist_ok=True)
        self.logs_dir.mkdir(parents=True, exist_ok=True)
        for tab_id in TAB_IDS:
            if tab_id != "home":
                (self.presets_dir / tab_id).mkdir(parents=True, exist_ok=True)

        default_sp = self.illuminants_dir / "D55" / "D55_1.00.sp"
        if not default_sp.is_file():
            generate_spectrum_file(str(self.illuminants_dir), "D55", 1.00)

    def load(self) -> AppConfig:
        cfg = AppConfig()
        if self.settings_file.is_file():
            try:
                raw = json.loads(self.settings_file.read_text(encoding="utf-8"))
                if isinstance(raw, dict):
                    for key in AppConfig.__dataclass_fields__:
                        if key in raw:
                            setattr(cfg, key, raw[key])
            except Exception:
                pass

        # A moved portable folder must not keep using the previous copy.
        bundled = self.app_root / "Argyll_V3.5.0" / "bin"
        old = Path(cfg.argyll_bin)
        if (not cfg.argyll_bin or old.parent.name == "Argyll_V3.5.0") and validate_argyll_bin(str(bundled))[0]:
            if old != bundled and cfg.argyll_bin:
                def relocate(value):
                    if isinstance(value, str):
                        return value.replace(str(old.parent / "ref") + os.sep,
                                             str(bundled.parent / "ref") + os.sep)
                    if isinstance(value, dict):
                        return {k: relocate(v) for k, v in value.items()}
                    return value
                cfg.tab_states = relocate(cfg.tab_states)
            cfg.argyll_bin = str(bundled)
        if not cfg.argyll_bin or not validate_argyll_bin(cfg.argyll_bin)[0]:
            detected = detect_argyll_bin(self.app_root)
            if detected:
                cfg.argyll_bin = detected

        if not self.settings_file.exists() or not os.path.isdir(cfg.working_folder):
            folder = self.data_dir / "Projects"
            folder.mkdir(exist_ok=True)
            cfg.working_folder = str(folder)

        cfg.font_size = max(9, min(15, int(cfg.font_size or 10)))
        if cfg.theme not in ("light", "dark"):
            cfg.theme = "light"
        return cfg

    def save(self, cfg: AppConfig) -> None:
        self.ensure_directories()
        self.settings_file.write_text(
            json.dumps(asdict(cfg), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    # ---- 탭별 사용자 프리셋 ----

    def _safe_preset_path(self, tab_id: str, name: str) -> Path:
        if tab_id not in TAB_IDS:
            raise ValueError("지원하지 않는 작업입니다.")
        safe_name = "".join(c for c in name.strip() if c not in r'\/:*?"<>|')
        if not safe_name:
            raise ValueError("유효한 프리셋 이름을 입력해 주세요.")
        folder = self.presets_dir / tab_id
        folder.mkdir(parents=True, exist_ok=True)
        return folder / f"{safe_name}.json"

    def list_presets(self, tab_id: str) -> List[str]:
        folder = self.presets_dir / tab_id
        if not folder.is_dir():
            return []
        return sorted(p.stem for p in folder.glob("*.json") if p.is_file())

    def save_preset(self, tab_id: str, name: str, data: Dict[str, Any]) -> Path:
        path = self._safe_preset_path(tab_id, name)
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        return path

    def load_preset(self, tab_id: str, name: str) -> Dict[str, Any]:
        path = self._safe_preset_path(tab_id, name)
        if not path.is_file():
            raise FileNotFoundError(f"프리셋을 찾을 수 없습니다: {name}")
        data = json.loads(path.read_text(encoding="utf-8"))
        if not isinstance(data, dict):
            raise ValueError("프리셋 파일 형식이 올바르지 않습니다.")
        return data

    def delete_preset(self, tab_id: str, name: str) -> bool:
        path = self._safe_preset_path(tab_id, name)
        if path.is_file():
            path.unlink()
            return True
        return False


def resolve_preset_state(state: Dict[str, Any], argyll_bin: str) -> Dict[str, Any]:
    """프리셋 상태 내 `__ARGYLL_REF__/` 플레이스홀더를 실제 Argyll ref 경로로 치환한다."""
    ref_dir = get_argyll_ref_dir(argyll_bin)
    resolved: Dict[str, Any] = {}
    prefix = "__ARGYLL_REF__/"
    for k, v in state.items():
        if isinstance(v, str) and v.startswith(prefix):
            rel = v[len(prefix) :]
            if ref_dir:
                candidate = os.path.join(ref_dir, rel)
                resolved[k] = candidate if os.path.isfile(candidate) else rel
            else:
                resolved[k] = rel
        else:
            resolved[k] = v
    return resolved
