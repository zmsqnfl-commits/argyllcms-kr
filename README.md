# SenaCore Color Studio

**ArgyllCMS용 독립 한국어 GUI · Windows x64 · v0.1.0-beta.2**

프린터용 패치와 인쇄 차트를 만들고, 측정한 데이터를 ICC 프로파일로 변환하는 과정을 한국어로 안내합니다. 모니터 교정 마법사와 전문가용 프리셋, 사용자 광원 스펙트럼 계산, 패치 병합 도구도 제공합니다. ArgyllCMS의 공식 한국어판이 아닙니다.

[Windows 시험판과 대응 소스](https://github.com/zmsqnfl-commits/argyllcms-kr/releases) · [원본 엔진](https://www.argyllcms.com/downloadwin.html) · [장비별 안내](https://www.argyllcms.com/doc/instruments.html)

## 처음 실행하기

1. Windows x64용 ZIP과 SHA256SUMS.txt를 내려받습니다. PowerShell에서 Get-FileHash -Algorithm SHA256 파일명으로 비교하고 새 폴더에 전부 풉니다. 코드 서명 전 시험판입니다. 발행자나 파일을 신뢰할 수 없으면 실행하지 마세요.
2. **압축을 푼 폴더 안에서 SenaCore-Color-Studio.exe를 실행하세요.** ArgyllCMS 3.5.0의 지원 도구와 필수 프로파일이 포함되어 있습니다. Python 설치나 엔진 다운로드, bin 경로 지정은 필요 없습니다. EXE만 따로 이동하지 마세요.
3. 브라우저에서 프린터 또는 모니터를 선택합니다. 작업 폴더는 자동으로 생성됩니다. 상단 경로를 누르면 폴더가 열립니다. 콘솔은 작업 중 열어 두세요.
4. 프린터 마법사에서 영문 작업 이름을 정합니다. 설정이나 용지가 달라지면 새 이름을 사용합니다. 생성된 TIFF 수를 확인하고 색 보정과 크기 변경 없이 모든 시트를 인쇄합니다. 실제 측정은 호환 측정기가 필요합니다.
5. 작업을 끝내고 콘솔에서 Ctrl+C로 종료합니다. 탭만 닫으면 프로그램은 계속 실행됩니다.

## 시험 범위와 주의 사항

- 장비 미연결 상태와 차트 생성까지 확인했습니다. i1Studio 실측, ICC 품질, 실제 모니터 적용, 드라이버 호환성은 미검증입니다. 기기 감지는 USB 존재 여부를 참고하는 기능입니다. 드라이버 설치 기능은 없습니다. [Windows 설치 문서](https://www.argyllcms.com/doc/Installing_MSWindows.html)를 확인하세요.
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
