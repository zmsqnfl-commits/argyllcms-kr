**한국어** · [English](README.en.md)　|　[공식 홈페이지](https://color.nexai.ai.kr/) · [English website](https://color.nexai.ai.kr/en/)

![SenaCore Color Studio — Print, Display, ICC](docs/images/cover.svg)

# 프린터와 모니터 색상 관리를 한국어로

**SenaCore Color Studio**는 ArgyllCMS 명령어를 직접 입력하지 않고 인쇄용 차트 제작부터 측정과 ICC 프로파일 생성까지 따라갈 수 있는 Windows용 한국어 GUI입니다. SenaCore가 개발한 독립 프로젝트이며 ArgyllCMS 공식 한국어판이 아닙니다.

[![Windows x64 통합판 다운로드 · ZIP 31.4 MB](docs/images/download.svg)](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SenaCore-Color-Studio-0.1.0-beta.2-windows-x64.zip)

**[Windows 통합판 받기](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SenaCore-Color-Studio-0.1.0-beta.2-windows-x64.zip)** · [v0.1.0-beta.2 변경 사항](https://github.com/zmsqnfl-commits/argyllcms-kr/releases/tag/v0.1.0-beta.2) · [SHA-256](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SHA256SUMS.txt) · [GUI 소스](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SenaCore-Color-Studio-0.1.0-beta.2-source.zip) · [ArgyllCMS 3.5.0 소스](https://www.argyllcms.com/Argyll_V3.5.0_src.zip)

> Windows ZIP 하나만 받으세요. ArgyllCMS 3.5.0 원본 도구 13개와 참조 프로파일 3개가 포함되어 있습니다. Python 설치나 경로 지정은 필요 없습니다. 코드 서명 전 시험판이며 측정기용 USB 드라이버는 포함하지 않습니다.

![시작 화면에서 프린터 프로파일 만들기 또는 모니터 색상 맞추기 선택](docs/images/home.png)

## 처음 실행하기

1. **모두 압축 풀기**를 선택합니다. 압축을 푼 뒤에도 `Argyll_V3.5.0` 폴더와 실행 파일을 함께 두세요.
2. **`SenaCore-Color-Studio.exe`를 두 번 클릭**합니다. 기본 브라우저에 한국어 화면이 열리고 작업 폴더가 자동으로 만들어집니다.
3. **프린터** 또는 **모니터**를 선택합니다. 사용 중에는 콘솔을 열어 두세요. 작업이 끝나면 콘솔에서 <kbd>Ctrl</kbd> + <kbd>C</kbd>를 눌러 종료합니다. 브라우저 탭만 닫으면 프로그램이 계속 실행됩니다.

<details>
<summary>다운로드 파일 확인 방법</summary>

ZIP을 받은 폴더에서 PowerShell을 열고 아래 명령의 결과를 [SHA256SUMS.txt](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SHA256SUMS.txt)의 Windows ZIP 항목과 비교하세요. 값이 다르거나 파일을 신뢰할 수 없으면 실행하지 마세요.

```powershell
Get-FileHash -Algorithm SHA256 .\SenaCore-Color-Studio-0.1.0-beta.2-windows-x64.zip
```

</details>

## 프린터 마법사로 첫 차트 만들기

측정기가 없어도 인쇄용 차트를 만들 수 있습니다. **프린터 마법사 시작**을 누르고 영문 작업 이름을 입력한 뒤 용지와 패치 수를 선택하세요.

![프린터 마법사 1단계에서 작업 이름과 RGB 또는 CMYK 차트 유형을 설정하는 화면](docs/images/printer.webp)

| 단계 | 할 일 |
| --- | --- |
| 차트 선택·생성 | **테스트 차트 만들기**를 누릅니다. 상단의 작업 경로를 클릭해 TIFF 파일 수를 확인하세요. |
| 인쇄·건조 | 색 보정과 크기 변경을 끄고 모든 시트를 인쇄합니다. 용지나 인쇄 조건이 달라지면 새 작업 이름을 사용하세요. |
| 측정 | 인쇄물이 충분히 마른 뒤 호환 측정기를 연결하고 화면 안내에 따라 패치를 읽습니다. |
| 프로파일 생성 | 측정 데이터를 바탕으로 ICC 프로파일을 만듭니다. 정확도는 별도 검증 차트로 확인하세요. |

## 모니터 마법사와 전문가 모드

| 모니터 색상 맞추기 | 프린터 전문가 모드 |
| --- | --- |
| [![다크 모드에서 모니터 작업 목적 선택](docs/images/dark.webp)](docs/images/dark.webp) | [![전문가 모드의 프린터 차트 생성 옵션](docs/images/pro.webp)](docs/images/pro.webp) |
| 사진 작업, 인쇄물 비교, sRGB 웹 작업 중 목적을 선택하고 교정 목표를 확인합니다. | 프린터 유형과 패치 수를 직접 조정하고 자주 쓰는 설정을 프리셋으로 관리합니다. |

전문가 모드에서는 사용자 광원 스펙트럼 계산과 패치 병합 도구도 사용할 수 있습니다.

**이번 시험판에서 확인한 범위**는 Windows x64에서의 자동 경로 설정과 210패치 차트 생성입니다. 테스트 설정에서 TIFF 3장이 생성됐습니다. 용지와 배치에 따라 장수는 달라집니다.

## 시험 범위와 주의 사항

- 장비 미연결 상태와 차트 생성까지 확인했습니다. i1Studio 실측, ICC 품질, 실제 모니터 적용, 드라이버 호환성은 미검증입니다. 기기 감지는 USB 존재 여부를 참고하는 기능입니다. 드라이버 설치 기능은 없습니다. [장비별 안내](https://www.argyllcms.com/doc/instruments.html)와 [Windows 설치 문서](https://www.argyllcms.com/doc/Installing_MSWindows.html)를 확인하세요.
- 모니터의 곡선 로드와 Windows 기본 프로파일 등록은 별도입니다. 기존 설정을 기록한 후 변경하세요. 교정 중 대상 화면을 확인하세요.
- 로컬 PC의 127.0.0.1에서만 사용합니다. 인터넷·역프록시·공용 서버에 노출하지 마세요. 관리자 권한은 필요하지 않습니다. 신뢰하는 원본과 작업 파일만 선택합니다. 전문가 모드에서는 선택한 bin의 지원 도구만 실행합니다.
- 설정, 프리셋과 실행 기록은 %LOCALAPPDATA%\SenaCore\ColorStudioBundle에 저장됩니다. 로그에는 개인 경로가 포함될 수 있습니다. 버그 신고 시 원본 로그와 측정 파일을 게시하지 마세요.

## 소스 실행과 빌드

Windows x64, CPython 3.13.7과 Tcl/Tk를 기준으로 만들었습니다. Windows PowerShell에서 아래 명령을 실행합니다.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-build.txt
.\.venv\Scripts\python -B -m unittest -v test_release
.\.venv\Scripts\python -B ColorStudio.py
# 위 프로그램 종료 후
.\.venv\Scripts\python -B build.py
```

dist 폴더에 EXE가 생성됩니다. 아래 원본 ZIP 두 개를 build.py와 같은 폴더에 놓고 python bundle.py를 실행하면 통합 ZIP이 만들어집니다. 배포 시 LICENSE, NOTICE.md, licenses와 글꼴 고지, 이 문서 및 동일 버전의 소스와 빌드 파일을 함께 제공합니다. USB 드라이버와 미사용 도구, 추가 참조 자료는 제외됩니다. 필요한 경우 원본 전체판을 이용하세요.

[Windows x64 원본 ZIP](https://www.argyllcms.com/Argyll_V3.5.0_win64_exe.zip) · [엔진 대응 소스 ZIP](https://www.argyllcms.com/Argyll_V3.5.0_src.zip) · [원본 개발 지원](https://www.argyllcms.com/)

## License and credits

Independent Korean-language Windows front end by SenaCore. No affiliation with the upstream projects. The Windows bundle contains unmodified ArgyllCMS 3.5.0 tools. Drivers are not included. The GUI is distributed under GNU AGPL v3, subject to the third-party terms in [NOTICE.md](NOTICE.md). No warranty.

Thanks to Graeme W. Gill for [ArgyllCMS](https://www.argyllcms.com/) and Russell W. Cottrell for [The Little Argyll GUI](https://www.russellcottrell.com/photo/LittleArgyllGUI.asp).
