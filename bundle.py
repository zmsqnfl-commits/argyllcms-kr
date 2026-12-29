"""Package original Windows tools, selected reference data and notices."""
import hashlib
from pathlib import Path
import zipfile

ROOT = Path(__file__).resolve().parent
VERSION = "0.1.0-beta.2"
ENGINE = "Argyll_V3.5.0"
BASE = "SenaCore-Color-Studio-" + VERSION
NAME = BASE + "-windows-x64"
TOOLS = "dispwin iccdump dispcal targen dispread colprof printtarg chartread printcal applycal scanin spotread xicclu"
SOURCE = "https://www.argyllcms.com/Argyll_V3.5.0_src.zip"


def verified(kind, digest):
    path = ROOT / (ENGINE + "_" + kind + ".zip")
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError("Check archive against original release: " + path.name)
    return zipfile.ZipFile(path)


def main():
    out = ROOT / "dist" / (NAME + ".zip")
    with verified("win64_exe", "c80f78ba30e715079a00a14c2e7c9f533c58e6c8fdbc27f2d32b3d7813f9d132") as win, \
         verified("src", "f8576ce5589fd15620abb73ff049ea31f55ddbd1bba6d1ffa87452658e7bc85f") as src, \
         zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as archive:
        def add(path, data):
            archive.writestr(NAME + "/" + path, data)

        add("SenaCore-Color-Studio.exe", (ROOT / "dist/SenaCore-Color-Studio.exe").read_bytes())
        for f in ["README.md", "NOTICE.md", "LICENSE", "assets/fonts/Pretendard-OFL.txt",
                  "assets/fonts/spacegrotesk-OFL.txt"]:
            add(f, (ROOT / f).read_bytes())
        for f in (ROOT / "licenses").glob("*.txt"):
            add("licenses/" + f.name, f.read_bytes())
        files = ["bin/" + tool + ".exe" for tool in TOOLS.split()]
        files += ["License.txt", "ReadMe.txt", "bin/License.txt", "ref/ReadMe.txt",
                  "ref/License.txt", "ref/sRGB.icm", "ref/cmyk.icm", "ref/ClayRGB1998.icm"]
        for f in files:
            path = ENGINE + "/" + f
            add(path, win.read(path))
        for entry in src.namelist():
            rel = entry[len(ENGINE)+1:]
            basename = rel.rsplit("/", 1)[-1].lower()
            if basename.startswith(("license", "copying", "copyright")) or rel == "jpeg/README":
                add("licenses/Argyll/" + rel, src.read(entry))
            elif rel in {"xicc/iccjpeg.c", "spectro/mongoose.c", "ucmm/ucmm.c", "jcnf/jcnf.c"}:
                data = src.read(entry)
                end = data.index(b"*/") + 2
                add("licenses/Argyll/" + rel + ".txt", data[:end])
        add("START.txt", ("""SenaCore Color Studio for Windows x64
압축을 모두 풀고 SenaCore-Color-Studio.exe를 실행하세요.
Argyll_V3.5.0 폴더는 실행 파일 옆에 그대로 두세요.
브라우저에서 작업하세요. 종료하려면 콘솔에서 Ctrl+C를 누르세요.
차트 생성에는 측정기가 필요 없습니다. 측정 단계에서는 호환 장비와 드라이버가 필요합니다.
이 시험판은 코드 서명 전입니다. i1Studio 실측과 ICC 품질은 검증 전입니다.
GUI source: https://github.com/zmsqnfl-commits/argyllcms-kr/releases/tag/v""" +
             VERSION + "\nArgyllCMS 3.5.0 source: " + SOURCE + "\n").encode("utf-8-sig"))
    print(out.name, out.stat().st_size)


if __name__ == "__main__":
    main()
