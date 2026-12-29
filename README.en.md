[한국어](README.md) · **English**　|　[Official website](https://color.nexai.ai.kr/en/) · [한국어 홈페이지](https://color.nexai.ai.kr/)

![SenaCore Color Studio — Print, Display, ICC](docs/images/cover.svg)

# Printer profiling and display calibration on Windows

**SenaCore Color Studio** guides you through creating a test chart, measuring printed patches and building an ICC profile with ArgyllCMS. The Windows app has a **Korean interface**. This English guide includes the Korean button labels so you can follow along.

SenaCore develops this independent project. It is not an official Korean edition of ArgyllCMS.

[![Download for Windows x64 · ZIP 31.4 MB](docs/images/download.svg)](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SenaCore-Color-Studio-0.1.0-beta.2-windows-x64.zip)

**[Download the Windows bundle](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SenaCore-Color-Studio-0.1.0-beta.2-windows-x64.zip)** · [v0.1.0-beta.2 release notes](https://github.com/zmsqnfl-commits/argyllcms-kr/releases/tag/v0.1.0-beta.2) · [SHA-256](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SHA256SUMS.txt) · [GUI source](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SenaCore-Color-Studio-0.1.0-beta.2-source.zip) · [ArgyllCMS 3.5.0 source](https://www.argyllcms.com/Argyll_V3.5.0_src.zip)

> You only need the Windows ZIP. It includes 13 original ArgyllCMS 3.5.0 tools and three reference profiles. The app finds them automatically. No Python installation is required. This beta is unsigned. USB drivers are not included.

![Start screen with the printer wizard on the left and display wizard on the right](docs/images/home.png)

## Start the app

1. Choose **Extract All** in Windows. Keep the `Argyll_V3.5.0` folder beside the executable, even if you move the app.
2. Double-click **`SenaCore-Color-Studio.exe`**. The app creates a project folder and opens in your default browser.
3. Choose **프린터 마법사 시작** (start the printer wizard) or **모니터 마법사 시작** (start the display wizard). Leave the console open while you work. When finished, press <kbd>Ctrl</kbd> + <kbd>C</kbd> in the console. Closing the browser tab leaves the app running.

<details>
<summary>Verify the download</summary>

Open PowerShell in your download folder and run the command below. Compare the full result with the Windows ZIP entry in [SHA256SUMS.txt](https://raw.githubusercontent.com/zmsqnfl-commits/argyllcms-kr/b0d5a1d694621716eed099593ac53fe6f7451abc/SHA256SUMS.txt). If the values differ or you do not trust the file, do not run it.

```powershell
Get-FileHash -Algorithm SHA256 .\SenaCore-Color-Studio-0.1.0-beta.2-windows-x64.zip
```

</details>

## Make your first printer chart

You can generate a chart before connecting a meter. Select **프린터 마법사 시작**, name your project using Latin letters, then choose the paper and patch count.

![Printer wizard with job name, paper and RGB or CMYK chart options](docs/images/printer.webp)

| Step | What to do |
| --- | --- |
| Generate the chart | Select **테스트 차트 만들기** (create test chart). Click the project path at the top to see how many TIFF files were created. |
| Print and dry | Turn off color correction and scaling. Print every sheet. Use a new project name whenever you change paper or print settings. |
| Measure | Let the prints dry fully. Connect a compatible meter and follow the prompts to read the patches. |
| Build a profile | Create the ICC profile from the measurements. Use a separate validation chart to assess accuracy. |

## Display wizard and expert mode

| Display wizard in dark mode | Expert printer controls |
| --- | --- |
| [![Display wizard showing three calibration presets](docs/images/dark.webp)](docs/images/dark.webp) | [![Advanced printer chart settings](docs/images/pro.webp)](docs/images/pro.webp) |
| Choose a target for photo editing, print comparison or sRGB web content. Review the targets before calibration. | Set the printer type and patch count, then save frequently used settings as presets. |

Expert mode also includes tools for calculating custom illuminant spectra and merging patch sets.

## What we tested

The Windows x64 beta found its bundled tools automatically and generated a 210-patch chart without a meter connected. Our settings produced three TIFF files. The sheet count varies with paper size and layout.

- **Meters.** USB detection alone does not establish compatibility. We have not verified physical i1Studio measurements, ICC accuracy, display calibration or driver compatibility. See [supported instruments](https://www.argyllcms.com/doc/instruments.html) and [Windows setup](https://www.argyllcms.com/doc/Installing_MSWindows.html). The app does not install drivers.
- **Displays.** Loading calibration curves and setting the default Windows profile are separate steps. Record your previous settings and confirm which display you are adjusting.
- **Local use.** The app runs on `127.0.0.1` without administrator privileges. Keep it off public servers and reverse proxies. Use trusted files and tools. Expert mode runs supported tools from the selected `bin` directory.
- **Privacy.** Settings, presets and logs are stored in `%LOCALAPPDATA%\SenaCore\ColorStudioBundle`. Logs may contain personal paths. Keep raw logs and measurement files out of public issue reports.

## Run and build from source

We used Windows x64 with CPython 3.13.7 and Tcl/Tk. In PowerShell, run these commands from the project directory.

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements-build.txt
.\.venv\Scripts\python -B -m unittest -v test_release
.\.venv\Scripts\python -B ColorStudio.py
# Close the app before building
.\.venv\Scripts\python -B build.py
```

The executable is written to `dist`. To build the portable bundle, place both original archives below beside `build.py` and run `.\.venv\Scripts\python bundle.py`. The bundle omits drivers, unused tools and extra reference files. For redistribution, include LICENSE, NOTICE.md, the licenses directory, font notices, the README and matching source and build files.

[Original Windows x64 ZIP](https://www.argyllcms.com/Argyll_V3.5.0_win64_exe.zip) · [ArgyllCMS source ZIP](https://www.argyllcms.com/Argyll_V3.5.0_src.zip) · [Support ArgyllCMS](https://www.argyllcms.com/)

## License and credits

Independent Korean-language Windows front end by SenaCore. No affiliation with the upstream projects. The Windows bundle contains unmodified ArgyllCMS 3.5.0 tools. Drivers are not included. The GUI is distributed under GNU AGPL v3, subject to the third-party terms in [NOTICE.md](NOTICE.md). No warranty.

Thanks to Graeme W. Gill for [ArgyllCMS](https://www.argyllcms.com/) and Russell W. Cottrell for [The Little Argyll GUI](https://www.russellcottrell.com/photo/LittleArgyllGUI.asp).
