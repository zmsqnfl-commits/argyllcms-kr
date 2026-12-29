"""웹앱용 스레드 기반 비동기 명령 실행기 및 i1Studio 드라이버 관리자."""

from __future__ import annotations

import os
import subprocess
import threading
from collections import deque
from dataclasses import asdict
from datetime import datetime
from pathlib import Path
from typing import Any, Deque, Dict, List, Optional, Tuple

from ..core.runner import arguments, build_process_env_dict

def _decode_line(raw: bytes) -> str:
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("cp949", errors="replace")


class WebProcessManager:
    """비대화형 ArgyllCMS CLI 명령을 백그라운드에서 실행하고 로그를 스트리밍한다."""

    def __init__(self, log_file: Path):
        self._log_file = log_file
        self._lock = threading.Lock()
        self._lines: Deque[str] = deque(maxlen=4000)
        self._total_lines = 0
        self._running = False
        self._current_cmd = ""
        self._step_index = 0
        self._step_total = 0
        self._step_label = ""
        self._stop_requested = False
        self._last_exit_code: Optional[int] = None
        self._proc: Optional[subprocess.Popen] = None

    def _append_log(self, text: str) -> None:
        if not text:
            return
        with self._lock:
            for line in text.splitlines(keepends=True):
                self._lines.append(line)
                self._total_lines += 1
        try:
            self._log_file.parent.mkdir(parents=True, exist_ok=True)
            with open(self._log_file, "a", encoding="utf-8") as f:
                f.write(text)
        except Exception:
            pass

    def append_info(self, text: str) -> None:
        stamp = datetime.now().strftime("%H:%M:%S")
        self._append_log(f"[{stamp}] {text.rstrip()}\n")

    def run(self, command: str, argyll_bin: str, working_folder: str) -> None:
        cmd_text = (command or "").strip()
        if not cmd_text:
            raise ValueError("실행할 명령어가 비어 있습니다.")
        self.run_sequence([("", cmd_text)], argyll_bin, working_folder)

    def run_sequence(
        self,
        steps: List[Tuple[str, str]],
        argyll_bin: str,
        working_folder: str,
    ) -> None:
        cleaned = [(str(lbl or "").strip(), str(cmd or "").strip()) for lbl, cmd in steps if str(cmd or "").strip()]
        if not cleaned:
            raise ValueError("실행할 명령어가 비어 있습니다.")

        with self._lock:
            if self._running:
                raise RuntimeError("이미 다른 명령이 실행 중입니다. 완료 후 다시 시도하세요.")
            self._running = True
            self._stop_requested = False
            self._step_index = 0
            self._step_total = len(cleaned)
            self._step_label = cleaned[0][0]
            self._current_cmd = cleaned[0][1]
            self._last_exit_code = None

        thread = threading.Thread(
            target=self._sequence_worker,
            args=(cleaned, argyll_bin, working_folder),
            daemon=True,
        )
        thread.start()

    def _sequence_worker(
        self,
        steps: List[Tuple[str, str]],
        argyll_bin: str,
        working_folder: str,
    ) -> None:
        env = build_process_env_dict(argyll_bin)
        cwd = working_folder if (working_folder and os.path.isdir(working_folder)) else os.getcwd()
        creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        exit_code = -1

        try:
            for idx, (label, cmd_text) in enumerate(steps, start=1):
                with self._lock:
                    if self._stop_requested:
                        break
                    self._step_index = idx
                    self._step_label = label or cmd_text.split(" ", 1)[0]
                    self._current_cmd = cmd_text

                stamp = datetime.now().strftime("%H:%M:%S")
                step_tag = f" ({label})" if label else ""
                self._append_log(f"\n[{stamp}]{step_tag} $ {cmd_text}\n")

                proc = subprocess.Popen(
                    arguments(cmd_text, argyll_bin), cwd=cwd, env=env,
                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                    creationflags=creationflags)
                with self._lock:
                    self._proc = proc

                if proc.stdout is not None:
                    try:
                        while True:
                            raw = proc.stdout.readline()
                            if not raw:
                                break
                            self._append_log(_decode_line(raw))
                    finally:
                        proc.stdout.close()

                exit_code = proc.wait()
                with self._lock:
                    self._proc = None
                if exit_code != 0:
                    break
        except Exception as exc:
            self._append_log(f"\n[실행 오류] {exc}\n")
        finally:
            with self._lock:
                self._proc = None
                self._running = False
                self._last_exit_code = exit_code
            status = "완료 (종료 코드 0)" if exit_code == 0 else f"종료 (코드 {exit_code})"
            self._append_log(f"\n[결과: {status}]\n")

    def stop(self) -> bool:
        with self._lock:
            self._stop_requested = True
            proc = self._proc
            was_running = self._running
        if was_running and proc is not None:
            try:
                proc.kill()
            except Exception:
                pass
            self._append_log("\n[사용자에 의해 작업이 강제 중지되었습니다]\n")
            return True
        return False

    def clear(self) -> None:
        with self._lock:
            self._lines.clear()

    def get_status(self, since: int = 0) -> Dict[str, Any]:
        with self._lock:
            total = self._total_lines
            buf = list(self._lines)
            base_idx = total - len(buf)
            start_pos = max(0, since - base_idx)
            new_lines = buf[start_pos:]
            return {
                "running": self._running,
                "current_cmd": self._current_cmd,
                "step_index": self._step_index,
                "step_total": self._step_total,
                "step_label": self._step_label,
                "exit_code": self._last_exit_code,
                "total_lines": total,
                "text": "".join(new_lines),
            }


class WebDriverManager:
    """Observe the Windows device status. Never install or replace drivers."""
    def __init__(self, app_root):
        self.last = None
        self.lock = threading.Lock()

    def get_cached_or_refresh(self, refresh=False):
        with self.lock:
            if self.last and not refresh:
                return self.last
            ps = Path(os.environ["SystemRoot"]) / "System32/WindowsPowerShell/v1.0/powershell.exe"
            query = ("$ErrorActionPreference='Stop'; "
                     "$d=@(Get-PnpDevice -PresentOnly | Where-Object { $_.InstanceId -like 'USB\\VID_0765&PID_6008*' }); "
                     "if(!$d.Count){'not_connected'}elseif($d.Count -gt 1){'multiple_devices'}"
                     "elseif($d[0].Status -ne 'OK'){'driver_missing'}else{'present'}")
            try:
                state = subprocess.check_output([str(ps), "-NoProfile", "-NonInteractive", "-Command", query],
                                                creationflags=subprocess.CREATE_NO_WINDOW,
                                                stderr=subprocess.DEVNULL, timeout=12).decode("ascii").strip()
            except (OSError, UnicodeError, subprocess.SubprocessError):
                state = "error"
            messages = {"not_connected": "i1Studio 미연결", "multiple_devices": "측정기를 한 대만 연결하세요.",
                        "driver_missing": "Windows에서 기기 상태를 확인하세요.",
                        "present": "i1Studio 감지 · Argyll 호환 여부는 측정 전 확인하세요.",
                        "error": "기기 상태를 확인하지 못했습니다."}
            self.last = {"checking": False, "installing": False, "result": {
                "status": state, "message": messages.get(state, messages["error"])}}
            return self.last
