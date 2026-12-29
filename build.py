from pathlib import Path
import subprocess
import sys

root = Path(__file__).resolve().parent
cmd = [sys.executable, "-m", "PyInstaller", "--onefile", "--console",
       "--noupx", "--noconfirm", "--name", "SenaCore-Color-Studio"]
for item in ("argyll_kr/web/static","argyll_kr/web/templates","assets/fonts","licenses"):
    cmd += ["--add-data", item + ":" + item]
cmd += ["--add-data", "LICENSE:.", "ColorStudio.py"]
subprocess.run(cmd, cwd=root, check=True)
