"""Only start the selected local ArgyllCMS executables. Never use a shell."""
import ctypes
from ctypes import wintypes
import os
import subprocess
from pathlib import Path
from typing import Callable, List, Optional

TOOLS = frozenset("dispwin iccdump dispcal targen dispread colprof printtarg chartread printcal applycal scanin spotread xicclu".split())


def tool_path(name, folder):
    if name not in TOOLS or not Path(folder).is_absolute():
        raise ValueError("ArgyllCMS 도구와 bin 폴더를 확인하세요.")
    target = Path(folder) / (name + ".exe")
    if not target.is_file():
        raise FileNotFoundError(target)
    return str(target)


def arguments(command, folder):
    count = ctypes.c_int()
    parse = ctypes.windll.shell32.CommandLineToArgvW
    parse.argtypes = [wintypes.LPCWSTR, ctypes.POINTER(ctypes.c_int)]
    parse.restype = ctypes.POINTER(wintypes.LPWSTR)
    argv = parse(command.strip(), ctypes.byref(count))
    if not argv:
        raise ctypes.WinError()
    try:
        args = argv[:count.value]
    finally:
        free = ctypes.windll.kernel32.LocalFree
        free.argtypes = [ctypes.c_void_p]
        free.restype = ctypes.c_void_p
        free(argv)
    args[0] = tool_path(args[0].lower().removesuffix(".exe"), folder)
    return args


def launch_interactive_console(command, argyll_bin, working_folder):
    subprocess.Popen(arguments(command, argyll_bin), cwd=working_folder,
                     env=build_process_env_dict(argyll_bin),
                     creationflags=subprocess.CREATE_NEW_CONSOLE)


def build_process_env_dict(argyll_bin: str) -> dict[str, str]:
    """기존 OS 환경변수를 유지한 채 PATH 선두에 argyll_bin을 추가한다."""
    env = os.environ.copy()
    cleaned = (argyll_bin or "").strip()
    if cleaned:
        existing_path = env.get("PATH", "")
        env["PATH"] = f"{cleaned}{os.pathsep}{existing_path}" if existing_path else cleaned
    return env


def run_xicclu_batch(
    args: List[str],
    input_lines: List[str],
    argyll_bin: str,
    working_folder: str,
    chunk_size: int = 100,
    progress_cb: Optional[Callable[[int, int], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> List[str]:
    """xicclu.exe를 청크 단위 배치로 실행하여 표준 출력 줄 리스트를 반환한다."""
    if not input_lines:
        return []

    exe = tool_path("xicclu", argyll_bin)
    env = build_process_env_dict(argyll_bin)
    cwd = working_folder if (working_folder and os.path.isdir(working_folder)) else os.getcwd()
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0

    results: List[str] = []
    total = len(input_lines)

    for start in range(0, total, chunk_size):
        if cancel_check and cancel_check():
            return results

        chunk = input_lines[start : start + chunk_size]
        stdin_payload = "\n".join(chunk) + "\n"
        proc = subprocess.run(
            [exe, *args],
            input=stdin_payload,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            cwd=cwd,
            env=env,
            creationflags=creationflags,
        )
        if proc.returncode != 0:
            err_msg = (proc.stderr or proc.stdout or "").strip()
            raise RuntimeError(f"xicclu 실행 오류 (코드 {proc.returncode}): {err_msg}")

        out_lines = [line.strip() for line in proc.stdout.splitlines() if line.strip()]
        if len(out_lines) != len(chunk):
            raise RuntimeError(
                f"xicclu 출력 개수가 입력({len(chunk)}개)과 다릅니다({len(out_lines)}개)."
            )
        results.extend(out_lines)
        if progress_cb:
            progress_cb(min(start + len(chunk), total), total)

    return results
