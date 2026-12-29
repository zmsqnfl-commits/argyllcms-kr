"""Run the Tk dialog in a dedicated process, including in frozen builds."""
import json
import sys
import subprocess


def browse(mode, title, init_dir, filetypes):
    cmd = [sys.executable]
    if not getattr(sys, "frozen", False):
        cmd.append(sys.argv[0])
    response = subprocess.run(cmd + ["--picker"], check=True, text=True,
                              encoding="utf-8", capture_output=True,
                              input=json.dumps([mode, title, init_dir, filetypes]),
                              creationflags=subprocess.CREATE_NO_WINDOW)
    return json.loads(response.stdout)


def dialog():
    from tkinter import Tk, filedialog
    mode, title, folder, types = json.loads(sys.stdin.readline())
    root = Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    args = dict(parent=root, title=title, initialdir=folder)
    if mode == "dir":
        result = filedialog.askdirectory(**args)
    else:
        pick = filedialog.asksaveasfilename if mode == "save_file" else filedialog.askopenfilename
        result = pick(**args, filetypes=[tuple(item) for item in types])
    root.destroy()
    print(json.dumps(result or ""))
