from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from argyll_kr.core.config import ConfigManager
from argyll_kr.core.runner import arguments
from argyll_kr.web.app import create_app


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        cfg = ConfigManager(self.root)
        state = cfg.load()
        state.working_folder = temp.name
        cfg.save(state)
        self.client = create_app(cfg).test_client()
        self.client.environ_base["HTTP_HOST"] = "127.0.0.1"
        self.host = "http://127.0.0.1"
        self.headers = {"X-SenaCore": "local", "Origin": self.host}

    def get(self, path):
        return self.client.get(path, base_url=self.host, headers=self.headers)

    def test_auto_setup(self):
        folder = self.root / "Argyll_V3.5.0" / "bin"
        folder.mkdir(parents=True)
        for tool in ["targen", "colprof", "dispcal"]:
            (folder / (tool + ".exe")).touch()
        cfg = ConfigManager(self.root)
        cfg.settings_file.unlink()
        state = cfg.load()
        self.assertEqual(Path(state.argyll_bin), folder)
        self.assertTrue(Path(state.working_folder).is_dir())

    def test_ui(self):
        self.assertIn(b"SenaCore", self.get("/").data)
        self.assertIn("presets", self.get("/api/bootstrap").json)

    def test_chart_command(self):
        result = self.client.post("/api/build_command", base_url=self.host, headers=self.headers,
                                  json={"tool":"printer_targen","params":{"base_name":"demo","full_spread":"210"}})
        self.assertIn("-f210", result.json["command"])

    def test_profile_extension(self):
        (self.root / "example.icm").touch()
        result = self.get("/api/workflow/status?name=example")
        self.assertEqual("example.icm", result.json["icc_name"])
        self.assertTrue(result.json["icc_exists"])

    def test_quoted_path(self):
        (self.root / "targen.exe").touch()
        args = arguments('targen -v "test job"', str(self.root))
        self.assertEqual(args[1:], ["-v", "test job"])

    def test_spectrum(self):
        result = self.client.post("/api/spectrum/generate", base_url=self.host, headers=self.headers,
                                  json={"illuminant":65, "uv":1})
        self.assertTrue(result.json["ok"])
