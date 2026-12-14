"""Local experimental Xbox 360 remote-play gateway. Not a console-hosted server."""
import argparse
import hmac
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import secrets
import threading
import time
from capture import Capture

WEB = Path(__file__).resolve().parents[1] / "WEB"

class Latest:
    def __init__(self, backend, height=240, quality=65, fps=15):
        self.backend, self.height, self.quality, self.fps = backend, height, quality, fps
        self.lock = threading.Lock()
        self.stop = threading.Event()
        self.data = None
        self.seq = 0
        self.error = "Waiting for first capture"
        self.size = (0,0)
        self.ms = 0
        self.last = 0
        self.rate = 0
        self.kbps = 0
    def run(self):
        while not self.stop.is_set():
            start = time.monotonic()
            try:
                data, size, ms = self.backend.frame(self.height, self.quality)
                now = time.monotonic()
                with self.lock:
                    interval = now-self.last if self.last else 0
                    self.rate = round(1/interval,1) if interval else 0
                    self.kbps = round(len(data)*8/interval/1000) if interval else 0
                    self.data, self.size, self.ms, self.last = data, size, ms, now
                    self.seq += 1
                    self.error = ""
            except Exception as exc:
                with self.lock:
                    self.error = str(exc)
                    self.data = None
                    self.last = self.rate = self.kbps = 0
                self.stop.wait(1)
            self.stop.wait(max(0,1/self.fps-(time.monotonic()-start)))
    def settings(self):
        return dict(height=self.height, quality=self.quality, fps=self.fps)
    def update_settings(self, height, quality, fps):
        # Validated by the handler; applied to the next capture.
        with self.lock:
            self.height, self.quality, self.fps = height, quality, fps
        return self.settings()
    def status(self):
        with self.lock:
            return dict(connected=self.data is not None, error=self.error, seq=self.seq,
                        width=self.size[0], height=self.size[1], capture_ms=self.ms,
                        fps=self.rate, kbps=self.kbps, audio=False,
                        protocol_version=1, transport=["jpeg-polling","mjpeg"],
                        settings=self.settings())

class Server(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, address, latest, token, controller=None):
        self.latest, self.token, self.controller = latest, token, controller
        self.last_input_at = 0.0
        self.input_lock = threading.Lock()
        self.streams = 0
        self.streams_lock = threading.Lock()
        super().__init__(address, Handler)

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"
    timeout = 10
    def log_message(self, *args):
        pass
    def send_bytes(self, code, data, mime):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; img-src 'self' blob:; style-src 'self'; script-src 'self'; frame-ancestors 'none'")
        self.end_headers()
        self.wfile.write(data)
    def reply(self, code, obj):
        self.send_bytes(code, json.dumps(obj).encode(), "application/json")
    def authorized(self):
        # Token is never in URLs. No CORS; localhost binding by default.
        value = self.headers.get("Authorization", "")
        return hmac.compare_digest(value.encode(), ("Bearer "+self.server.token).encode())
    def do_GET(self):
        static = {"/":("index.html","text/html; charset=utf-8"),
                  "/style.css":("style.css","text/css; charset=utf-8"),
                  "/app.js":("app.js","application/javascript; charset=utf-8"),
                  "/logic.js":("logic.js","application/javascript; charset=utf-8")}
        if self.path in static:
            name,mime = static[self.path]
            self.send_bytes(200,(WEB/name).read_bytes(),mime)
            return
        if not self.authorized():
            self.reply(401,{"error":"Authentication required"})
            return
        if self.path == "/api/status":
            status = self.server.latest.status()
            status["input"] = self.server.controller is not None
            self.reply(200,status)
        elif self.path == "/api/ping":
            self.reply(200,{"ok":True,"seq":self.server.latest.seq,
                            "server_time_ms":int(time.time()*1000)})
        elif self.path == "/api/audio":
            # Honest placeholder: console audio capture does not exist yet.
            self.reply(501,{"error":"Audio capture unavailable","audio":False})
        elif self.path == "/api/stream.mjpeg":
            self.stream_mjpeg()
        elif self.path == "/api/frame":
            with self.server.latest.lock:
                frame = self.server.latest.data
            if frame is None: self.reply(503,{"error":"No frame available"})
            else: self.send_bytes(200,frame,"image/jpeg")
        else: self.reply(404,{"error":"Not found"})
    def stream_mjpeg(self):
        """Multipart MJPEG of latest frames only; slow clients skip frames.
        Bounded to 4 concurrent streams; ends when the client disconnects."""
        with self.server.streams_lock:
            if self.server.streams >= 4:
                self.reply(429,{"error":"Too many streams"})
                return
            self.server.streams += 1
        try:
            self.send_response(200)
            self.send_header("Content-Type","multipart/x-mixed-replace; boundary=frame")
            self.send_header("Cache-Control","no-store")
            self.send_header("X-Content-Type-Options","nosniff")
            self.send_header("Content-Security-Policy","default-src 'none'; frame-ancestors 'none'")
            self.end_headers()
            seq = -1
            while not self.server.latest.stop.is_set():
                with self.server.latest.lock:
                    frame, current = self.server.latest.data, self.server.latest.seq
                if frame is not None and current != seq:
                    seq = current
                    self.wfile.write(b"--frame\r\nContent-Type: image/jpeg\r\n")
                    self.wfile.write(f"Content-Length: {len(frame)}\r\n\r\n".encode())
                    self.wfile.write(frame)
                    self.wfile.write(b"\r\n")
                    self.wfile.flush()
                else:
                    time.sleep(0.01)
        except (BrokenPipeError,ConnectionResetError,OSError):
            pass
        finally:
            with self.server.streams_lock:
                self.server.streams -= 1
    def read_json(self, limit=512):
        n = int(self.headers.get("Content-Length", "0"))
        if not 0 < n <= limit: raise ValueError("Invalid length")
        payload = json.loads(self.rfile.read(n))
        if not isinstance(payload, dict): raise ValueError("Expected object")
        return payload
    def do_POST(self):
        if not self.authorized():
            self.reply(401,{"error":"Authentication required"})
            return
        if self.path == "/api/settings":
            try:
                payload = self.read_json()
                height, quality, fps = payload["height"], payload["quality"], payload["fps"]
                if type(height) is not int or height not in (240,360,480,720): raise ValueError
                if type(quality) is not int or not 30 <= quality <= 90: raise ValueError
                if type(fps) is not int or not 1 <= fps <= 30: raise ValueError
            except (ValueError,TypeError,KeyError):
                self.reply(400,{"error":"Invalid settings"})
                return
            settings = self.server.latest.update_settings(height, quality, fps)
            self.reply(200,{"ok":True,"settings":settings})
            return
        if self.path != "/api/input":
            self.reply(404,{"error":"Not found"})
            return
        if self.server.controller is None:
            self.reply(503,{"error":"Controller disabled"})
            return
        # Bound input rate so a stuck client cannot flood the console.
        now = time.monotonic()
        with self.server.input_lock:
            if now - self.server.last_input_at < 0.008:
                self.reply(429,{"error":"Input rate limit"})
                return
            self.server.last_input_at = now
        try:
            payload = self.read_json()
            self.server.controller.update(payload)
            self.reply(200,{"ok":True})
        except (ValueError,TypeError,KeyError):
            self.reply(400,{"error":"Invalid controller state"})
        except Exception:
            self.reply(503,{"error":"Controller backend unavailable"})

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--ip", required=True)
    p.add_argument("--port",type=int,default=8765)
    p.add_argument("--height",type=int,choices=(240,360,480,720),default=240)
    p.add_argument("--quality",type=int,choices=range(30,91),default=65)
    p.add_argument("--fps",type=int,choices=range(1,31),default=15)
    p.add_argument("--controller",type=int,choices=range(4),help="Opt-in XDK automation slot")
    p.add_argument("--lan",action="store_true",
                   help="Bind on all interfaces for phone/tablet access on a trusted LAN. "
                        "The session token is still required. Never port-forward this.")
    args = p.parse_args()
    latest = Latest(Capture(args.ip),args.height,args.quality,args.fps)
    controller = None
    if args.controller is not None:
        from controller import Controller
        controller = Controller(args.ip,args.controller)
    token = secrets.token_urlsafe(24)
    bind = "0.0.0.0" if args.lan else "127.0.0.1"
    srv = Server((bind,args.port),latest,token,controller)
    worker = threading.Thread(target=latest.run,daemon=True)
    try:
        worker.start()
        print(f"Open http://127.0.0.1:{args.port}/",flush=True)
        if args.lan:
            print("LAN mode: reachable from your local network. "
                  "Keep the token private and do not port-forward.",flush=True)
        print(f"Session token: {token}",flush=True)
        srv.serve_forever()
    except KeyboardInterrupt: pass
    finally:
        latest.stop.set()
        srv.server_close()
        if controller: controller.close()
        worker.join(timeout=9)

if __name__ == "__main__": main()
