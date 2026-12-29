"""CIE Daylight (D40~D100) 및 UV 비율 기반 ArgyllCMS용 .sp 스펙트럼 파일 생성기."""

from __future__ import annotations

import os
import time
from typing import List, Tuple

# CIE S0, S1, S2 기저 함수 테이블 (300nm ~ 830nm, 10nm 간격 54개 + 센티넬 1개)
# 출처: LittleArgyllGUI.py (Bruce Lindbloom / Hunt & Pointer 4판)
_SPD_BASIS: Tuple[Tuple[float, float, float], ...] = (
    (0.04, 0.02, 0.0),
    (6.0, 4.5, 2.0),
    (29.6, 22.4, 4.0),
    (55.3, 42.0, 8.5),
    (57.3, 40.6, 7.8),
    (61.8, 41.6, 6.7),
    (61.5, 38.0, 5.3),
    (68.8, 42.4, 6.1),
    (63.4, 38.5, 3.0),  # 380nm (RIT DaylightSeries.xlsx 오타 보정값)
    (65.8, 35.0, 1.2),
    (94.8, 43.4, -1.1),
    (104.8, 46.3, -0.5),
    (105.9, 43.9, -0.7),
    (96.8, 37.1, -1.2),
    (113.9, 36.7, -2.6),
    (125.6, 35.9, -2.9),
    (125.5, 32.6, -2.8),
    (121.3, 27.9, -2.6),
    (121.3, 24.3, -2.6),
    (113.5, 20.1, -1.8),
    (113.1, 16.2, -1.5),
    (110.8, 13.2, -1.3),
    (106.5, 8.6, -1.2),
    (108.8, 6.1, -1.0),
    (105.3, 4.2, -0.5),
    (104.4, 1.9, -0.3),
    (100.0, 0.0, 0.0),
    (96.0, -1.6, 0.2),
    (95.1, -3.5, 0.5),
    (89.1, -3.5, 2.1),
    (90.5, -5.8, 3.2),
    (90.3, -7.2, 4.1),
    (88.4, -8.6, 4.7),
    (84.0, -9.5, 5.1),
    (85.1, -10.9, 6.7),
    (81.9, -10.7, 7.3),
    (82.6, -12.0, 8.6),
    (84.9, -14.0, 9.8),
    (81.3, -13.6, 10.2),
    (71.9, -12.0, 8.3),
    (74.3, -13.3, 9.6),
    (76.4, -12.9, 8.5),
    (63.3, -10.6, 7.0),
    (71.7, -11.6, 7.6),
    (77.0, -12.2, 8.0),
    (65.2, -10.2, 6.7),
    (47.7, -7.8, 5.2),
    (68.6, -11.2, 7.4),
    (65.0, -10.4, 6.8),
    (66.0, -10.6, 7.0),
    (61.0, -9.7, 6.4),
    (53.3, -8.3, 5.5),
    (58.9, -9.3, 6.1),
    (61.9, -9.8, 6.5),
    (0.0, 0.0, 0.0),  # sentinel
)

WAVELENGTHS: Tuple[int, ...] = tuple(range(300, 831, 5))
_UV_TAPER_WEIGHTS: Tuple[float, ...] = (0.9, 0.8, 0.6, 0.4, 0.2, 0.1)


def normalize_illuminant_code(illuminant: str | int) -> Tuple[str, int]:
    """광원 코드(예: 'D55' 또는 55)를 정규화하고 색온도(K)를 반환한다."""
    if isinstance(illuminant, int):
        d_num = illuminant
    else:
        raw = str(illuminant).strip().upper()
        if raw.startswith("D"):
            raw = raw[1:]
        d_num = int(raw)

    if not (40 <= d_num <= 100):
        raise ValueError(f"광원은 D40~D100(4000K~10000K) 범위여야 합니다: D{d_num}")
    return f"D{d_num}", d_num * 100


def compute_daylight_spectrum(illuminant: str | int, uv: float = 1.0) -> Tuple[List[int], List[float]]:
    """지정된 D 광원과 UV 비율(0.00~3.00)에 대한 300~830nm(5nm 간격, 107밴드) 스펙트럼 값을 계산한다."""
    _, tc = normalize_illuminant_code(illuminant)
    if not (0.0 <= uv <= 3.0):
        raise ValueError(f"UV 비율은 0.00~3.00 범위여야 합니다: {uv}")

    if tc < 7000:
        x_d = (
            -4.6070 * (1e9 / (tc * tc * tc))
            + 2.9678 * (1e6 / (tc * tc))
            + 0.09911 * (1e3 / tc)
            + 0.244063
        )
    else:
        x_d = (
            -2.0064 * (1e9 / (tc * tc * tc))
            + 1.9018 * (1e6 / (tc * tc))
            + 0.24748 * (1e3 / tc)
            + 0.237040
        )
    y_d = -3.000 * x_d * x_d + 2.870 * x_d - 0.275

    m = 0.0241 + 0.2562 * x_d - 0.7341 * y_d
    m1 = (-1.3515 - 1.7703 * x_d + 5.9114 * y_d) / m
    m2 = (0.0300 - 31.4424 * x_d + 30.0717 * y_d) / m

    base_spectrum: List[float] = []
    for cur, nxt in zip(_SPD_BASIS, _SPD_BASIS[1:]):
        base_spectrum.append(cur[0] + m1 * cur[1] + m2 * cur[2])
        if nxt[0] > 0:
            base_spectrum.append(
                (cur[0] + nxt[0]) / 2.0
                + m1 * ((cur[1] + nxt[1]) / 2.0)
                + m2 * ((cur[2] + nxt[2]) / 2.0)
            )

    scaled: List[float] = []
    for idx, val in enumerate(base_spectrum):
        if idx < 16:  # 300 ~ 375nm
            scaled.append(val * uv)
        elif idx < 22:  # 380 ~ 405nm (테이퍼 구간)
            w = _UV_TAPER_WEIGHTS[idx - 16]
            scaled.append(val * (1.0 - w * (1.0 - uv)))
        else:  # 410 ~ 830nm
            scaled.append(val)

    return list(WAVELENGTHS), scaled


def format_spectrum_text(illuminant_code: str, uv: float, values: List[float]) -> str:
    """CGATS SPECT 형식의 .sp 파일 본문을 생성한다."""
    data_line = " ".join(f"{v:.3f}" for v in values) + " "
    descriptor = "Standard" if abs(uv - 1.0) < 1e-9 else f"{uv:.0%}"

    header = (
        "SPECT\n\n"
        f'DESCRIPTOR "Argyll {illuminant_code} illuminant spectral power, {descriptor} U.V."\n\n'
        'ORIGINATOR "ArgyllGUI_KR"\n\n'
        f'CREATED "{time.ctime()}"\n'
        'KEYWORD "SPECTRAL_BANDS"\n'
        'SPECTRAL_BANDS "107"\n'
        'KEYWORD "SPECTRAL_START_NM"\n'
        'SPECTRAL_START_NM "300.000000"\n'
        'KEYWORD "SPECTRAL_END_NM"\n'
        'SPECTRAL_END_NM "830.000000"\n'
        'KEYWORD "SPECTRAL_NORM"\n'
        'SPECTRAL_NORM "100.000000"\n\n'
    )
    kw_lines = "".join(f'KEYWORD "SPEC_{wl}"\n' for wl in WAVELENGTHS)
    fmt_fields = " ".join(f"SPEC_{wl}" for wl in WAVELENGTHS)

    return (
        header
        + kw_lines
        + "NUMBER_OF_FIELDS 107\n"
        + "BEGIN_DATA_FORMAT\n"
        + fmt_fields
        + " \n"
        + "END_DATA_FORMAT\n\n"
        + "NUMBER_OF_SETS 1\n"
        + "BEGIN_DATA\n"
        + data_line
        + "\nEND_DATA"
    )


def generate_spectrum_file(spectrum_root: str, illuminant: str | int, uv: float) -> str:
    """지정된 루트 폴더 아래 `<DXX>/<DXX>_<UV>.sp` 파일을 생성하고 전체 경로를 반환한다."""
    code, _ = normalize_illuminant_code(illuminant)
    _, values = compute_daylight_spectrum(code, uv)
    text = format_spectrum_text(code, uv, values)

    folder = os.path.join(spectrum_root, code)
    os.makedirs(folder, exist_ok=True)
    filename = f"{code}_{uv:.2f}.sp"
    out_path = os.path.join(folder, filename)
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(text)
    return out_path
