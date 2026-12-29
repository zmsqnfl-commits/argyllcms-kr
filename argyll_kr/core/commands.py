"""ArgyllCMS CLI 명령어 문자열 생성기 (모든 워크플로우 및 옵션 포괄)."""

from __future__ import annotations

import os
from typing import Any, Mapping


def _s(val: Any) -> str:
    """문자열 양쪽 공백을 제거하고 None/공백만 있는 경우 빈 문자열을 반환한다."""
    if val is None:
        return ""
    text = str(val).strip()
    return text


def _q(val: str) -> str:
    """Windows/Argyll CLI 인자용 쌍따옴표 감싸기."""
    return f'"{val}"'


def _stem(path_or_name: str) -> str:
    """확장자를 제거한 경로/기본 이름을 반환한다."""
    cleaned = _s(path_or_name)
    if not cleaned:
        return ""
    return os.path.splitext(cleaned)[0]


def _num_str(val: Any, digits: int = 2) -> str:
    return f"{float(val):.{digits}f}"


def _clean_float_str(val: float) -> str:
    """로케일 영향 없이 깔끔한 숫자 문자열을 생성한다 (예: 210.0 -> '210', 210.5 -> '210.5')."""
    text = f"{val:g}"
    return text


# ---------------------------------------------------------------------------
# 공통 참조 상수 (UI 콤보박스에서도 재사용)
# ---------------------------------------------------------------------------

COLORANT_COMBINATIONS = [
    ("", "(선택 안 함 — 기본)"),
    ("0", "0: 흑백 인쇄 (Print grey)"),
    ("1", "1: 비디오 그레이 (Video grey)"),
    ("2", "2: RGB 프린터 (Print RGB)"),
    ("3", "3: 비디오 RGB (Video RGB)"),
    ("4", "4: CMYK"),
    ("5", "5: CMY"),
    ("6", "6: CMYK + Light C/M (6색)"),
    ("7", "7: CMYK + Light C/M/K (7색)"),
    ("8", "8: CMYK + Red + Blue"),
    ("9", "9: CMYK + Orange + Green"),
    ("10", "10: CMYK + Red + Green + Blue"),
    ("11", "11: CMYK + Orange + Green + Violet"),
    ("12", "12: CMYK + Orange + Green + Blue"),
    ("13", "13: CMYK + Light C/M/K + Light Light K (8색)"),
    ("14", "14: CMYK + Orange + Green + Light C/M"),
    ("15", "15: CMYK + Light C/M + Medium C/M"),
]

ADD_COLORANTS = [
    ("", "(추가/제거 안 함)"),
    ("0", "0: 가법 혼합 (Additive)"),
    ("1", "1: Cyan"),
    ("2", "2: Magenta"),
    ("3", "3: Yellow"),
    ("4", "4: Black"),
    ("5", "5: Orange"),
    ("6", "6: Red"),
    ("7", "7: Green"),
    ("8", "8: Blue"),
    ("9", "9: Violet"),
    ("10", "10: White"),
    ("11", "11: Light Cyan"),
    ("12", "12: Light Magenta"),
    ("13", "13: Light Yellow"),
    ("14", "14: Light Black"),
    ("15", "15: Medium Cyan"),
    ("16", "16: Medium Magenta"),
    ("17", "17: Medium Yellow"),
    ("18", "18: Medium Black"),
    ("19", "19: Light Light Black"),
]

OFPS_OVERRIDES = [
    ("", "기본 (OFPS 자동)"),
    ("-t", "-t: 점진적 원점 배치 (Incremental Far Point)"),
    ("-r", "-r: 장치 공간 무작위 (Device random)"),
    ("-R", "-R: 지각 공간 무작위 (Perceptual random)"),
    ("-q", "-q: 장치 공간 준무작위 (Device quasi-random)"),
    ("-Q", "-Q: 지각 공간 준무작위 (Perceptual quasi-random)"),
    ("-i", "-i: 장치 BCC 격자 (Device BCC grid)"),
    ("-I", "-I: 지각 BCC 격자 (Perceptual BCC grid)"),
]

PRINT_INSTRUMENTS = [
    ("", "(측색기 선택)"),
    ("CM", "i1Studio / ColorMunki (CM)"),
    ("i1", "i1Pro / i1Pro2"),
    ("3p", "i1Pro 3 Plus"),
    ("20", "X-Rite DTP20"),
    ("22", "X-Rite DTP22"),
    ("41", "X-Rite DTP41"),
    ("51", "X-Rite DTP51"),
    ("SS", "SpectroScan"),
]

PAPER_SIZES = [
    ("", "(기본 용지 크기)"),
    ("A4", "A4 (210 × 297 mm)"),
    ("A4R", "A4 가로 (297 × 210 mm)"),
    ("A3", "A3 (297 × 420 mm)"),
    ("A2", "A2 (420 × 594 mm)"),
    ("Letter", "Letter (8.5 × 11 in)"),
    ("LetterR", "Letter 가로 (11 × 8.5 in)"),
    ("Legal", "Legal (8.5 × 14 in)"),
    ("4x6", "4×6 사진용 (101.6 × 152.4 mm)"),
    ("11x17", "11×17 (Tabloid)"),
    ("custom:", "사용자 지정 (직접 입력)"),
]

ILLUMINANTS = [
    ("", "(기본값 — D50)"),
    ("D50", "D50 (인쇄 표준 5000K)"),
    ("D65", "D65 (모니터/웹 표준 6500K)"),
    ("D50M2", "D50M2 (M2 UV 차단 D50)"),
    ("A", "A (백열등 2856K)"),
    ("C", "C (표준 주광 C)"),
    ("F5", "F5 (형광등)"),
    ("F8", "F8 (고연색 형광등)"),
    ("F10", "F10 (삼파장 형광등)"),
    ("file.sp:", "사용자 .sp 스펙트럼 파일 지정"),
]

FWA_ILLUMINANTS = [
    ("", "(형광증백제 보정 안 함)"),
    ("none (use with -i)", "측정 시 광원 그대로 (-f, -i와 함께 사용)"),
    ("M0", "M0 (UV 포함 백열등 기준)"),
    ("M1", "M1 (D50 UV 규격 기준)"),
    ("M2", "M2 (UV 차단 기준)"),
    ("D50", "D50"),
    ("D50M2", "D50M2"),
    ("D65", "D65"),
    ("A", "A"),
    ("C", "C"),
    ("F5", "F5"),
    ("F8", "F8"),
    ("F10", "F10"),
    ("file.sp:", "사용자 .sp 스펙트럼 파일 지정"),
]

VIEWING_CONDITIONS_IN = [
    ("", "(기본값)"),
    ("mt", "mt: 투과형 모니터 / 라이트박스"),
    ("mb", "mb: 반사형/일반 밝기 모니터"),
    ("md", "md: 어두운 환경 모니터"),
    ("pp", "pp: 실제 인쇄물 관찰 (D50 표준)"),
    ("pe", "pe: ICC 기본 관찰 조건 (D50)"),
    ("pm", "pm: 매트/저조도 인쇄물"),
    ("pc", "pc: 컬러 교정 부스"),
    ("jm", "jm: 영화/프로젝터 어두운 환경"),
    ("jd", "jd: 어두운 실내 프로젝션"),
    ("pcd", "pcd: PhotoCD"),
    ("ob", "ob: 야외/고휘도"),
    ("cx", "cx: Cut sheet transparency"),
]

VIEWING_CONDITIONS_OUT = [
    ("", "(기본값)"),
    ("pp", "pp: 실제 인쇄물 관찰 (D50 표준)"),
    ("pe", "pe: ICC 기본 관찰 조건 (D50)"),
    ("pm", "pm: 매트/저조도 인쇄물"),
    ("pc", "pc: 컬러 교정 부스"),
    ("mt", "mt: 투과형 모니터 / 라이트박스"),
    ("mb", "mb: 반사형/일반 밝기 모니터"),
    ("md", "md: 어두운 환경 모니터"),
    ("jm", "jm: 영화/프로젝터 어두운 환경"),
    ("jd", "jd: 어두운 실내 프로젝션"),
    ("pcd", "pcd: PhotoCD"),
    ("ob", "ob: 야외/고휘도"),
    ("cx", "cx: Cut sheet transparency"),
]

DISPLAY_TYPES = [
    ("", "(자동/기본)"),
    ("l", "l: LCD / LED / OLED (일반 평판)"),
    ("c", "c: CRT"),
    ("g", "g: 일반 (Generic)"),
]

QUALITY_LEVELS = [
    ("", "(기본 품질)"),
    ("l", "l: 낮음 (빠른 테스트용)"),
    ("m", "m: 보통 (표준)"),
    ("h", "h: 높음 (최종 프로파일 권장)"),
]

COLPROF_QUALITY_LEVELS = [
    ("", "(기본 품질)"),
    ("l", "l: 낮음 (빠른 테스트용)"),
    ("m", "m: 보통 (표준)"),
    ("h", "h: 높음 (권장)"),
    ("u", "u: 초고품질 (Ultra — 최대 정밀도, 시간 소요)"),
]

COLPROF_ALGORITHMS = [
    ("", "(기본 알고리즘)"),
    ("l", "l: Lab cLUT (범용 고품질)"),
    ("x", "x: XYZ cLUT"),
    ("m", "m: 단순 매트릭스 (Matrix)"),
    ("g", "g: 감마 + 매트릭스 (채널별 곡선)"),
    ("G", "G: 감마 + 매트릭스 (단일 곡선)"),
    ("s", "s: 쉐이퍼 + 매트릭스 (채널별 곡선)"),
    ("S", "S: 쉐이퍼 + 매트릭스 (단일 곡선)"),
]

RENDERING_INTENTS = [
    ("", "(기본값)"),
    ("p", "p: 지각적 (Perceptual — 사진 권장)"),
    ("r", "r: 상대 색도계 (Relative Colorimetric)"),
    ("s", "s: 채도 우선 (Saturation)"),
    ("a", "a: 절대 색도계 (Absolute Colorimetric)"),
]

CHARTREAD_FILTERS = [
    ("", "(필터 없음 — 측색기 기본)"),
    ("n", "n: 없음 (None)"),
    ("p", "p: 편광 필터 (Polarizing)"),
    ("6", "6: D65 필터"),
    ("u", "u: UV 차단 필터 (UV Cut)"),
]

BLACK_INK_GENERATION = [
    ("", "(기본 K 생성)"),
    ("z", "z: 최소 K (0.0)"),
    ("h", "h: 중간 K (0.5)"),
    ("x", "x: 최대 K (1.0)"),
    ("r", "r: 선형 K (기본)"),
    ("p", "p: 사용자 지정 곡선 (-kp / -Kp)"),
]


# ---------------------------------------------------------------------------
# 1. 디스플레이 프로파일 관리 (dispwin / iccdump)
# ---------------------------------------------------------------------------

def build_dispwin_set(icc_path: str) -> str:
    icc = _s(icc_path)
    return f"dispwin {_q(icc)}" if icc else "dispwin"


def build_dispwin_clear() -> str:
    return "dispwin -c"


def build_dispwin_check() -> str:
    return "dispwin -r"


def build_iccdump(icc_path: str) -> str:
    icc = _s(icc_path)
    return f"iccdump {_q(icc)}" if icc else "iccdump"


# ---------------------------------------------------------------------------
# 2. 모니터 캘리브레이션 (dispcal)
# ---------------------------------------------------------------------------

def build_dispcal_check() -> str:
    return "dispcal -?"


def _dispcal_common_hw_flags(p: Mapping[str, Any]) -> list[str]:
    parts: list[str] = []
    y = _s(p.get("display_type"))
    if y:
        parts.append(f"-y{y}")
    if p.get("use_display_num"):
        parts.append(f"-d{int(p.get('display_num', 1))}")
    if p.get("use_instrument_num"):
        parts.append(f"-c{int(p.get('instrument_num', 1))}")
    if p.get("instrument_cal"):
        parts.append("-K")
    if p.get("high_res"):
        parts.append("-H")
    if p.get("use_window_pos"):
        ph = _num_str(p.get("pos_h", 0.62), 2)
        pv = _num_str(p.get("pos_v", 0.50), 2)
        parts.append(f"-P {ph},{pv},1")
    return parts


def build_dispcal(p: Mapping[str, Any]) -> str:
    parts = ["dispcal", "-v1"]

    if p.get("create_icc"):
        parts.append("-o")
        desc = _s(p.get("description"))
        if desc:
            parts.append(f"-O {_q(desc)}")

    wp = _s(p.get("white_point"))
    if wp:
        parts.append(f"-t {wp}")

    bright = _s(p.get("brightness"))
    if bright:
        parts.append(f"-b {bright}")

    gamma_id = _s(p.get("gamma_id"))
    gamma_text = _s(p.get("gamma_text"))
    if gamma_id:
        parts.append(f"-g{gamma_id}")
    elif gamma_text:
        parts.append(f"-g {gamma_text}")

    q = _s(p.get("quality"))
    if q:
        parts.append(f"-q{q}")

    y = _s(p.get("display_type"))
    if y:
        parts.append(f"-y{y}")
    if p.get("use_display_num"):
        parts.append(f"-d{int(p.get('display_num', 1))}")
    if p.get("use_instrument_num"):
        parts.append(f"-c{int(p.get('instrument_num', 1))}")
    if p.get("instrument_cal"):
        parts.append("-K")
    if p.get("high_res"):
        parts.append("-H")
    if p.get("skip_controls"):
        parts.append("-m")
    if p.get("use_window_pos"):
        ph = _num_str(p.get("pos_h", 0.62), 2)
        pv = _num_str(p.get("pos_v", 0.50), 2)
        parts.append(f"-P {ph},{pv},1")
    if p.get("update_cal"):
        parts.append("-u")

    ccmx = _s(p.get("ccmx_path"))
    if ccmx:
        parts.append(f"-X {_q(ccmx)}")
    ccss = _s(p.get("ccss_path"))
    if ccss:
        parts.append(f"-X {_q(ccss)}")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


def build_dispcal_report(p: Mapping[str, Any], calibrated: bool = True) -> str:
    parts = ["dispcal", "-v1"]
    parts.extend(_dispcal_common_hw_flags(p))
    ccmx = _s(p.get("ccmx_path"))
    if ccmx:
        parts.append(f"-X {_q(ccmx)}")
    ccss = _s(p.get("ccss_path"))
    if ccss:
        parts.append(f"-X {_q(ccss)}")
    parts.append("-r" if calibrated else "-R")
    return " ".join(parts)


# ---------------------------------------------------------------------------
# 3. 모니터 프로파일링 (targen / dispread / colprof)
# ---------------------------------------------------------------------------

def build_display_targen(p: Mapping[str, Any]) -> str:
    parts = ["targen", "-v", "-d3", "-G"]
    for key, flag in (
        ("neutral_steps", "-n"),
        ("gray_steps", "-g"),
        ("full_spread", "-f"),
    ):
        val = _s(p.get(key))
        if val:
            parts.append(f"{flag}{val}")

    if p.get("use_neutral_emphasis"):
        parts.append(f"-N {_num_str(p.get('neutral_emphasis', 0.50), 2)}")
    if p.get("use_dark_emphasis"):
        parts.append(f"-V {_num_str(p.get('dark_emphasis', 1.00), 2)}")

    for key, flag in (
        ("white_patches", "-e"),
        ("black_patches", "-B"),
        ("single_steps", "-s"),
        ("multid_steps", "-m"),
        ("bcc_steps", "-b"),
    ):
        val = _s(p.get(key))
        if val:
            parts.append(f"{flag}{val}")

    override = _s(p.get("ofps_override"))
    if override:
        parts.append(override)

    pcp = _s(p.get("precond_profile"))
    if pcp:
        parts.append(f"-c {_q(pcp)}")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


def build_dispread(p: Mapping[str, Any]) -> str:
    # LittleArgyllGUI.py L4722의 combo113 오참조 버그를 수정하여 자체 display_type 사용
    parts = ["dispread", "-v"]
    y = _s(p.get("display_type"))
    if y:
        parts.append(f"-y{y}")
    if p.get("use_display_num"):
        parts.append(f"-d{int(p.get('display_num', 1))}")
    if p.get("use_instrument_num"):
        parts.append(f"-c{int(p.get('instrument_num', 1))}")
    if p.get("instrument_cal"):
        parts.append("-J")
    if p.get("high_res"):
        parts.append("-H")
    if p.get("use_window_pos"):
        ph = _num_str(p.get("pos_h", 0.62), 2)
        pv = _num_str(p.get("pos_v", 0.50), 2)
        parts.append(f"-P {ph},{pv},1")
    if p.get("use_scale_cal"):
        parts.append(f"-h {_num_str(p.get('scale_cal', 1.00), 2)}")
    if p.get("save_spectral"):
        parts.append("-s")

    ccmx = _s(p.get("ccmx_path"))
    if ccmx:
        parts.append(f"-X {_q(ccmx)}")
    ccss = _s(p.get("ccss_path"))
    if ccss:
        parts.append(f"-X {_q(ccss)}")

    cal = _s(p.get("cal_file"))
    if cal:
        parts.append(f"-k {_q(cal)}")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


def build_display_colprof(p: Mapping[str, Any]) -> str:
    parts = ["colprof", "-v"]
    q = _s(p.get("quality"))
    if q:
        parts.append(f"-q{q}")
    a = _s(p.get("algorithm"))
    if a:
        parts.append(f"-a{a}")
    if p.get("use_dark_emphasis"):
        parts.append(f"-V {_num_str(p.get('dark_emphasis', 1.00), 2)}")
    out_icc = _s(p.get("output_icc"))
    if out_icc:
        parts.append(f"-O {_q(out_icc)}")
    desc = _s(p.get("description"))
    if desc:
        parts.append(f"-D {_q(desc)}")
    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


# ---------------------------------------------------------------------------
# 4. 프린터 프로파일링 (targen / printtarg / chartread / colprof)
# ---------------------------------------------------------------------------

def build_printer_targen(p: Mapping[str, Any]) -> str:
    parts = ["targen", "-v", "-G"]
    d = _s(p.get("colorant"))
    if d:
        parts.append(f"-d{d}")
    D = _s(p.get("add_colorant"))
    if D:
        parts.append(f"-D{D}")

    for key, flag in (
        ("neutral_steps", "-n"),
        ("gray_steps", "-g"),
        ("full_spread", "-f"),
    ):
        val = _s(p.get(key))
        if val:
            parts.append(f"{flag}{val}")

    if p.get("use_neutral_emphasis"):
        parts.append(f"-N {_num_str(p.get('neutral_emphasis', 0.50), 2)}")
    if p.get("use_dark_emphasis"):
        parts.append(f"-V {_num_str(p.get('dark_emphasis', 1.00), 2)}")

    for key, flag in (
        ("white_patches", "-e"),
        ("black_patches", "-B"),
        ("single_steps", "-s"),
        ("multid_steps", "-m"),
        ("bcc_steps", "-b"),
    ):
        val = _s(p.get(key))
        if val:
            parts.append(f"{flag}{val}")

    override = _s(p.get("ofps_override"))
    if override:
        parts.append(override)

    ink_limit = _s(p.get("ink_limit"))
    if ink_limit:
        parts.append(f"-l{ink_limit}")

    pcp = _s(p.get("precond_profile"))
    if pcp:
        parts.append(f"-c {_q(pcp)}")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


def build_printtarg(p: Mapping[str, Any]) -> str:
    parts = ["printtarg", "-v"]
    inst = _s(p.get("instrument"))
    if inst:
        parts.append(f"-i {inst}")

    page = _s(p.get("page_size"))
    if page == "custom:":
        try:
            w = float(_s(p.get("custom_width")))
            h = float(_s(p.get("custom_height")))
            if w > 0 and h > 0:
                if p.get("page_unit") == "in":
                    w_str = f"{w * 25.4:.0f}"
                    h_str = f"{h * 25.4:.0f}"
                else:
                    w_str = _clean_float_str(w)
                    h_str = _clean_float_str(h)
                parts.append(f"-p {w_str}x{h_str}")
        except (TypeError, ValueError):
            pass
    elif page:
        parts.append(f"-p {page}")

    margin_raw = _s(p.get("margin"))
    if margin_raw:
        try:
            m = float(margin_raw)
            if p.get("margin_unit") == "in":
                m_str = f"{m * 25.4:.0f}"
            else:
                m_str = _clean_float_str(m)
            parts.append(f"-m {m_str}")
        except ValueError:
            pass

    scale = _s(p.get("patch_scale"))
    if scale:
        parts.append(f"-a {scale}")

    op_type = _s(p.get("output_type"))
    if op_type in ("-t", "-T"):
        dpi = _s(p.get("dpi"))
        parts.append(f"{op_type}{dpi}")
        if p.get("no_compression"):
            parts.append("-C")
        if p.get("alpha_channels"):
            parts.append("-N")
    elif op_type:
        parts.append(op_type)

    start_num = _s(p.get("start_number"))
    if start_num:
        parts.append(f"-R{start_num}")
    if p.get("double_density"):
        parts.append("-h")
    if p.get("no_randomize"):
        parts.append("-r")

    cal = _s(p.get("cal_file"))
    if cal:
        parts.append(f"-K {_q(cal)}")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


def build_chartread_check() -> str:
    return "chartread -?"


def build_chartread(p: Mapping[str, Any]) -> str:
    parts = ["chartread", "-v"]
    if p.get("use_instrument_num"):
        parts.append(f"-c{int(p.get('instrument_num', 1))}")

    cie = _s(p.get("save_cie"))
    if cie:
        parts.append(cie)

    cal = _s(p.get("override_cal"))
    if cal:
        parts.append(f"-I {_q(cal)}")

    filt = _s(p.get("filter"))
    if filt:
        parts.append(f"-F{filt}")

    if p.get("patch_by_patch"):
        parts.append("-p")
    if p.get("high_res"):
        parts.append("-H")
    tol = _s(p.get("tolerance"))
    if tol:
        parts.append(f"-T{tol}")
    if p.get("resume"):
        parts.append("-r")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


def build_printer_colprof(p: Mapping[str, Any]) -> str:
    parts = ["colprof", "-v"]
    for key, flag in (
        ("description", "-D"),
        ("manufacturer", "-A"),
        ("model", "-M"),
        ("copyright", "-C"),
    ):
        val = _s(p.get(key))
        if val:
            parts.append(f"{flag} {_q(val)}")

    intent = _s(p.get("intent"))
    if intent:
        parts.append(f"-Z{intent}")
    q = _s(p.get("quality"))
    if q:
        parts.append(f"-q{q}")
    avg_dev = _s(p.get("avg_deviation"))
    if avg_dev:
        parts.append(f"-r{avg_dev}")

    fwa = _s(p.get("fwa"))
    if fwa == "none (use with -i)":
        parts.append("-f")
    elif fwa == "file.sp:":
        fwa_sp = _s(p.get("fwa_sp"))
        if fwa_sp:
            parts.append(f"-f {_q(fwa_sp)}")
    elif fwa:
        parts.append(f"-f {fwa}")

    illum = _s(p.get("illuminant"))
    if illum == "file.sp:":
        illum_sp = _s(p.get("illuminant_sp"))
        if illum_sp:
            parts.append(f"-i {_q(illum_sp)}")
    elif illum:
        parts.append(f"-i {illum}")

    src_p = _s(p.get("src_gamut_p"))
    if src_p:
        parts.append(f"-s {_q(src_p)}")
    src_p_pct = _s(p.get("src_compress_pct"))
    if src_p_pct:
        parts.append(f"-s {src_p_pct}")

    src_ps = _s(p.get("src_gamut_ps"))
    if src_ps:
        parts.append(f"-S {_q(src_ps)}")
    src_ps_pct = _s(p.get("src_expand_pct"))
    if src_ps_pct:
        parts.append(f"-S {src_ps_pct}")

    vc_in = _s(p.get("viewing_in"))
    if vc_in:
        parts.append(f"-c{vc_in}")
    vc_out = _s(p.get("viewing_out"))
    if vc_out:
        parts.append(f"-d{vc_out}")

    if p.get("use_cmyk_options"):
        k_mode = _s(p.get("black_gen"))
        if k_mode:
            flag = "-K" if p.get("proportional_black") else "-k"
            if k_mode == "p":
                curve = " ".join(
                    _num_str(p.get(k_name, default), 2)
                    for k_name, default in (
                        ("k_stle", 0.00),
                        ("k_stpo", 0.00),
                        ("k_enpo", 1.00),
                        ("k_enle", 1.00),
                        ("k_shape", 1.00),
                    )
                )
                parts.append(f"{flag}p {curve}")
            else:
                parts.append(f"{flag}{k_mode}")
        total_ink = _s(p.get("total_ink_limit"))
        if total_ink:
            parts.append(f"-l{total_ink}")
        black_ink = _s(p.get("black_ink_limit"))
        if black_ink:
            parts.append(f"-L{black_ink}")

    out_icc = _s(p.get("output_icc"))
    if out_icc:
        parts.append(f"-O {_q(out_icc)}")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


# ---------------------------------------------------------------------------
# 5. 프린터 캘리브레이션 (targen / printcal / applycal)
# ---------------------------------------------------------------------------

def build_printer_cal_targen(p: Mapping[str, Any]) -> str:
    parts = ["targen", "-v"]
    d = _s(p.get("colorant"))
    if d:
        parts.append(f"-d{d}")
    D = _s(p.get("add_colorant"))
    if D:
        parts.append(f"-D{D}")
    s = _s(p.get("single_steps"))
    if s:
        parts.append(f"-s{s}")
    pw = _s(p.get("power"))
    if pw:
        parts.append(f"-p{pw}")
    parts.append("-f0")
    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)


def build_printcal(p: Mapping[str, Any]) -> str:
    parts = ["printcal", "-v2"]
    mode = _s(p.get("mode"))
    if mode:
        parts.append(mode)

    for key, flag in (
        ("description", "-D"),
        ("manufacturer", "-A"),
        ("model", "-M"),
        ("copyright", "-C"),
    ):
        val = _s(p.get(key))
        if val:
            parts.append(f"{flag} {_q(val)}")

    for prefix in ("x", "m", "n", "t"):
        for ch in range(4):
            val = _s(p.get(f"{prefix}{ch}"))
            if val:
                parts.append(f"-{prefix}{ch} {val}")

    prev_cal = _s(p.get("prev_cal"))
    if prev_cal and mode not in ("-i", "-I"):
        parts.append(_q(_stem(prev_cal)))

    base = _stem(p.get("base_name", ""))
    if base:
        parts.append(_q(base))
    return " ".join(parts)


def build_applycal(p: Mapping[str, Any]) -> str:
    parts = ["applycal", "-v"]
    mode = _s(p.get("mode"))
    if mode:
        parts.append(mode)

    cal = _s(p.get("cal_file"))
    if cal and mode not in ("-u", "-c"):
        parts.append(_q(cal))

    in_icc = _s(p.get("in_icc"))
    if in_icc:
        parts.append(_q(in_icc))

    out_icc = _s(p.get("out_icc"))
    if out_icc and mode != "-c":
        parts.append(_q(out_icc))

    return " ".join(parts)


# ---------------------------------------------------------------------------
# 6. 스캐너 / 카메라 입력 프로파일링 (scanin / colprof)
# ---------------------------------------------------------------------------

def build_scanin(p: Mapping[str, Any]) -> str:
    parts = ["scanin", "-v1", "-p", "-a", "-dipn"]
    gamma = _s(p.get("gamma"))
    if gamma:
        parts.append(f"-G {gamma}")

    out_base = _stem(p.get("out_base", ""))
    if out_base:
        parts.append(f"-O {_q(out_base + '.ti3')}")

    tif = _s(p.get("target_tif"))
    parts.append(_q(tif))

    cht = _s(p.get("cht_file"))
    if cht:
        parts.append(_q(cht))

    cie = _s(p.get("cie_file"))
    if cie:
        parts.append(_q(cie))

    return " ".join(parts)


def build_input_colprof(p: Mapping[str, Any]) -> str:
    parts = ["colprof", "-v"]
    for key, flag in (
        ("description", "-D"),
        ("manufacturer", "-A"),
        ("model", "-M"),
        ("copyright", "-C"),
    ):
        val = _s(p.get(key))
        if val:
            parts.append(f"{flag} {_q(val)}")

    # LittleArgyllGUI.py L5155 잠재 TypeError 방지: intent가 비어있어도 문자열로 안전 처리
    z = _s(p.get("intent"))
    if p.get("is_transparency"):
        z += "t"
    if p.get("is_matte"):
        z += "m"
    if p.get("is_negative"):
        z += "n"
    if p.get("is_bw"):
        z += "b"
    if z:
        parts.append(f"-Z{z}")

    q = _s(p.get("quality"))
    if q:
        parts.append(f"-q{q}")
    a = _s(p.get("algorithm"))
    if a:
        parts.append(f"-a{a}")
    if p.get("auto_scale_wp"):
        parts.append("-u")

    out_icc = _s(p.get("output_icc"))
    if out_icc:
        parts.append(f"-O {_q(out_icc)}")

    base = _stem(p.get("base_name", ""))
    parts.append(_q(base))
    return " ".join(parts)
