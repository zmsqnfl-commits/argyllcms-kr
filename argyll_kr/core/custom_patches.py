"""커스텀 LCh/Lab 패치 좌표 생성, 패치 수 계산 및 기존 .ti1 파일 병합."""

from __future__ import annotations

import os
import re
import sys
import time
from typing import Callable, List, Optional, Tuple

from .runner import run_xicclu_batch

_DIG_2 = sys.float_info.dig - 2


def trunc_float(val: float) -> float:
    """부동소수점 누적 오차를 줄이기 위해 신뢰 자릿수로 자른다 (과학적 표기법 안전 처리)."""
    if not isinstance(val, float):
        return val
    # 0에 매우 가까운 값은 0으로 정규화
    if abs(val) < 1e-12:
        return 0.0
    text = f"{val:.12f}"
    if "." in text:
        head, frac = text.split(".", 1)
        text = f"{head}.{frac[:_DIG_2]}"
    return float(text)


def triangular(n: float) -> float:
    return (n * (n + 1.0)) / 2.0


def estimate_lch_patch_count(l_steps: int, c_steps: int, h_start: float, h_end: float) -> int:
    """LCh 동심원 패치 생성 시 예상 패치 수를 계산한다."""
    wedges = (h_end - h_start) / 60.0
    per_l = (
        triangular(c_steps)
        + min(max(wedges - 1.0, 0.0), 4.0) * triangular(c_steps - 1)
        + max(wedges - 5.0, 0.0) * triangular(c_steps - 2)
    )
    return int(round(l_steps * per_l))


def estimate_lab_patch_count(l_steps: int, a_steps: int, b_steps: int) -> int:
    """Lab 3차원 격자 예상 패치 수를 계산한다."""
    return int(l_steps) * int(a_steps) * int(b_steps)


def generate_lch_coordinates(
    l_start: float,
    l_max: float,
    l_steps: int,
    c_max: float,
    c_steps: int,
    h_start: float,
    h_end: float,
) -> List[Tuple[float, float, float]]:
    """LCh 동심원 공간 채우기 좌표를 생성한다."""
    l_inc = trunc_float((l_max - l_start) / max(l_steps - 1, 1)) or 1.0
    c_inc = trunc_float(c_max / max(c_steps - 1, 1)) or 1.0
    h_range = h_end - h_start

    coords: List[Tuple[float, float, float]] = []
    l_val = float(l_start)
    while l_val <= l_max + 1e-9:
        c_val = 0.0
        c_ring = 0
        while c_val <= c_max + 1e-9:
            h_val = float(h_start)
            h_inc = 360.0 if c_ring == 0 else trunc_float(360.0 / (c_ring * 6))
            while (h_val - h_start <= h_range + 1e-9) and (h_val - h_start < 360.0 - 1e-9):
                coords.append((l_val, c_val, h_val))
                h_val = trunc_float(h_val + h_inc)
            c_ring += 1
            c_val = trunc_float(c_val + c_inc)
        l_val = trunc_float(l_val + l_inc)
    return coords


def generate_lab_coordinates(
    l_start: float,
    l_max: float,
    l_steps: int,
    a_start: float,
    a_max: float,
    a_steps: int,
    b_start: float,
    b_max: float,
    b_steps: int,
) -> List[Tuple[float, float, float]]:
    """Lab 균등 3D 격자 좌표를 생성한다."""
    l_inc = trunc_float((l_max - l_start) / max(l_steps - 1, 1)) or 1.0
    a_inc = trunc_float((a_max - a_start) / max(a_steps - 1, 1)) or 1.0
    b_inc = trunc_float((b_max - b_start) / max(b_steps - 1, 1)) or 1.0

    coords: List[Tuple[float, float, float]] = []
    l_val = float(l_start)
    while l_val <= l_max + 1e-9:
        a_val = float(a_start)
        while a_val <= a_max + 1e-9:
            b_val = float(b_start)
            while b_val <= b_max + 1e-9:
                coords.append((l_val, a_val, b_val))
                b_val = trunc_float(b_val + b_inc)
            a_val = trunc_float(a_val + a_inc)
        l_val = trunc_float(l_val + l_inc)
    return coords


def generate_custom_patches(
    space: str,
    coords: List[Tuple[float, float, float]],
    profile_path: str,
    argyll_bin: str,
    working_folder: str,
    progress_cb: Optional[Callable[[int, int], None]] = None,
    cancel_check: Optional[Callable[[], bool]] = None,
) -> List[Tuple[float, float, float, float, float, float]]:
    """xicclu 역방향 조회로 (L, p, q, R, G, B[0..1]) 리스트를 생성한다."""
    mode = "-pL" if space == "LCh" else "-pl"
    lines = [f"{c[0]} {c[1]} {c[2]}" for c in coords]
    out_lines = run_xicclu_batch(
        args=["-v0", "-fif", "-ir", mode, profile_path],
        input_lines=lines,
        argyll_bin=argyll_bin,
        working_folder=working_folder,
        chunk_size=100,
        progress_cb=progress_cb,
        cancel_check=cancel_check,
    )

    patches: List[Tuple[float, float, float, float, float, float]] = []
    for coord, out_line in zip(coords, out_lines):
        nums = re.findall(r"-?[\d\.]+", out_line)
        if len(nums) < 3:
            raise RuntimeError(f"xicclu 출력 파싱 실패: {out_line!r}")
        r, g, b = float(nums[0]), float(nums[1]), float(nums[2])
        patches.append((coord[0], coord[1], coord[2], r, g, b))
    return patches


def inject_patches_into_ti1(
    ti1_path: str,
    patches: List[Tuple[float, float, float, float, float, float]],
    profile_path: str,
    suffix: str,
    argyll_bin: str,
    working_folder: str,
) -> Tuple[str, int]:
    """생성된 RGB 패치를 xicclu 정방향 조회(RGB+XYZ) 후 기존 .ti1 파일에 추가하여 새 파일을 저장한다."""
    if not patches:
        raise ValueError("먼저 커스텀 패치를 생성해 주세요.")
    if not os.path.isfile(ti1_path):
        raise FileNotFoundError(f".ti1 파일을 찾을 수 없습니다: {ti1_path}")

    with open(ti1_path, "r", encoding="utf-8", errors="replace") as f:
        txt = f.read()

    sets_match = re.search(r"NUMBER_OF_SETS\s+(\d+)", txt)
    if not sets_match:
        raise ValueError("유효한 .ti1 파일이 아닙니다 (NUMBER_OF_SETS 누락).")
    current_count = int(sets_match.group(1))

    # RGB [0..1] -> [0..100] 정방향 변환으로 R G B X Y Z 획득
    in_lines = [f"{p[3] * 100.0} {p[4] * 100.0} {p[5] * 100.0}" for p in patches]
    out_lines = run_xicclu_batch(
        args=["-v1", "-ff", "-ir", "-pX", "-s100", profile_path],
        input_lines=in_lines,
        argyll_bin=argyll_bin,
        working_folder=working_folder,
        chunk_size=100,
    )
    if len(out_lines) != len(patches):
        raise RuntimeError(
            f"xicclu 출력 줄 수 불일치 (요청 {len(patches)}개, 응답 {len(out_lines)}개)"
        )

    appended_rows: List[str] = []
    idx = current_count
    for out_line in out_lines:
        nums = re.findall(r"-?[\d\.]+", out_line)
        if len(nums) < 6:
            raise RuntimeError(f"xicclu 정방향 변환 결과 부족: {out_line!r}")
        idx += 1
        appended_rows.append(
            f"{idx} {nums[0]} {nums[1]} {nums[2]} {nums[3]} {nums[4]} {nums[5]} "
        )

    new_block = "\n".join(appended_rows) + "\n"
    txt = re.sub(r"(NUMBER_OF_SETS\s+)\d+", rf"\g<1>{idx}", txt, count=1)
    if not re.search(r"END_DATA\b", txt):
        raise ValueError(".ti1 파일에서 END_DATA 마커를 찾을 수 없습니다.")
    txt = re.sub(r"(END_DATA)", lambda m: new_block + m.group(1), txt, count=1)

    if re.search(r"CREATED.*", txt):
        modified_line = f'MODIFIED "{time.ctime()}"'
        txt = re.sub(r"(CREATED[^\r\n]*)", rf"\g<1>\n{modified_line}", txt, count=1)

    clean_suffix = (suffix or "").strip() or "_modified"
    stem, ext = os.path.splitext(ti1_path)
    out_path = f"{stem}{clean_suffix}{ext or '.ti1'}"
    with open(out_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(txt)

    return out_path, idx
