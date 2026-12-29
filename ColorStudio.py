"""SenaCore Color Studio, Windows loopback launcher."""
import argparse
import sys
import threading
import webbrowser
from werkzeug.serving import make_server, WSGIRequestHandler
from argyll_kr.web.app import create_app
from argyll_kr import __version__


class QuietHandler(WSGIRequestHandler):
    def log_request(self, *args, **kwargs):
        pass


def main():
    if sys.argv[1:] == ["--picker"]:
        from argyll_kr.picker import dialog
        return dialog()
    parser = argparse.ArgumentParser(description="SenaCore Color Studio")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()
    server = make_server("127.0.0.1", args.port, create_app(), threaded=True,
                         request_handler=QuietHandler)
    url = f"http://127.0.0.1:{server.server_port}/"
    print("SenaCore Color Studio", __version__, "\n", url, flush=True)
    print("사용 중에는 이 창을 열어 두세요. 종료하려면 Ctrl+C를 누르세요.")
    print("AGPLv3 | https://github.com/zmsqnfl-commits/argyllcms-kr")
    if not args.no_browser:
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
