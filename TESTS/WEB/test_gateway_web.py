"""Host-only gateway tests for the web client protocol (Agent 02).

Synthetic frame backend only; nothing here proves console compatibility.
Run: python -m unittest discover -s TESTS/WEB -v
"""
import io
import json
from pathlib import Path
import sys
import threading
import time
import unittest
from urllib.error import HTTPError
from urllib.request import Request, urlopen

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "GATEWAY"))
from server import Latest, Server  # noqa: E402

TOKEN = "test-token-web"


class SyntheticCapture:
    def frame(self, *args):
        return b"\xff\xd8synthetic-jpeg\xff\xd9", (320, 180), 1


class GatewayWebTests(unittest.TestCase):
    def setUp(self):
        self.latest = Latest(SyntheticCapture(), fps=20)
        self.worker = threading.Thread(target=self.latest.run, daemon=True)
        self.worker.start()
        self.srv = Server(("127.0.0.1", 0), self.latest, TOKEN)
        self.thread = threading.Thread(target=self.srv.serve_forever, daemon=True)
        self.thread.start()
        self.base = f"http://127.0.0.1:{self.srv.server_port}"
        deadline = time.monotonic() + 2
        while not self.latest.status()["connected"] and time.monotonic() < deadline:
            time.sleep(0.02)

    def tearDown(self):
        self.latest.stop.set()
        self.srv.shutdown()
        self.srv.server_close()
        self.worker.join(2)
        self.thread.join(2)

    def request(self, path, method="GET", body=None, auth=True):
        data = json.dumps(body).encode() if body is not None else None
        headers = {"Content-Type": "application/json"}
        if auth:
            headers["Authorization"] = "Bearer " + TOKEN
        return urlopen(Request(self.base + path, data=data, headers=headers,
                               method=method), timeout=2)

    def test_static_client_files(self):
        for path, needle in (("/", b"Xbox360"), ("/app.js", b"RPLogic"),
                             ("/logic.js", b"BUTTON_BITS"), ("/style.css", b"--accent")):
            with self.request(path, auth=False) as r:
                self.assertIn(needle, r.read())

    def test_status_advertises_protocol_and_settings(self):
        with self.request("/api/status") as r:
            status = json.load(r)
        self.assertEqual(status["protocol_version"], 1)
        self.assertEqual(status["transport"], ["jpeg-polling", "mjpeg"])
        self.assertFalse(status["audio"])
        self.assertEqual(status["settings"]["height"], 240)

    def test_ping_and_audio_unavailable(self):
        with self.request("/api/ping") as r:
            self.assertTrue(json.load(r)["ok"])
        with self.assertRaises(HTTPError) as ctx:
            self.request("/api/audio")
        self.assertEqual(ctx.exception.code, 501)

    def test_settings_roundtrip_and_validation(self):
        with self.request("/api/settings", "POST",
                          {"height": 480, "quality": 80, "fps": 30}) as r:
            self.assertEqual(json.load(r)["settings"]["height"], 480)
        self.assertEqual(self.latest.settings(),
                         {"height": 480, "quality": 80, "fps": 30})
        for bad in ({"height": 999, "quality": 80, "fps": 30},
                    {"height": 480, "quality": 1, "fps": 30},
                    {"height": 480, "quality": 80, "fps": True},
                    {"height": 480}):
            with self.assertRaises(HTTPError) as ctx:
                self.request("/api/settings", "POST", bad)
            self.assertEqual(ctx.exception.code, 400)

    def test_mjpeg_stream_sends_multipart_frames(self):
        response = self.request("/api/stream.mjpeg")
        try:
            self.assertIn("multipart/x-mixed-replace",
                          response.headers["Content-Type"])
            chunk = response.read(4096)
            self.assertIn(b"--frame", chunk)
            self.assertIn(b"Content-Type: image/jpeg", chunk)
            self.assertIn(b"synthetic-jpeg", chunk)
        finally:
            response.close()

    def test_auth_required_for_api(self):
        for path in ("/api/status", "/api/ping", "/api/frame", "/api/audio", "/api/stream.mjpeg"):
            with self.assertRaises(HTTPError) as ctx:
                self.request(path, auth=False)
            self.assertEqual(ctx.exception.code, 401)


if __name__ == "__main__":
    unittest.main()


class EmbedAssetsTests(unittest.TestCase):
    def test_embedded_assets_header_contains_client(self):
        import subprocess
        import tempfile
        root = Path(__file__).resolve().parents[2]
        with tempfile.TemporaryDirectory() as tmp:
            output = Path(tmp) / "embedded_assets.h"
            subprocess.run(
                [sys.executable, str(root / "WEB" / "embed_assets.py"),
                 str(output)], check=True, capture_output=True)
            header = output.read_text()
        for needle in ("rp_embedded_assets", '"/index.html"', '"/app.js"',
                       '"/logic.js"', '"/style.css"', "RpEmbeddedAsset"):
            self.assertIn(needle, header)
        # Every asset byte is present: lengths in the header match the files.
        for name in ("index.html", "style.css", "logic.js", "app.js"):
            size = (root / "WEB" / name).stat().st_size
            self.assertIn(f"_len = {size};", header)
