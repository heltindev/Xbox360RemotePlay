"""Real XDK screenshot backend. No SDK binaries are redistributed."""
import io
import ipaddress
import os
from pathlib import Path
import subprocess
import tempfile
import time
from PIL import Image

def private_target(value):
    ip = ipaddress.IPv4Address(value)
    if not any(ip in ipaddress.IPv4Network(n) for n in
               ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
        raise ValueError("Use the console's private IPv4 address")
    return str(ip)

class Capture:
    def __init__(self, target, xdk=None):
        self.target = private_target(target)
        self.tool = Path(xdk or os.environ["XEDK"]) / "bin/win32/xbcapture.exe"
        if not self.tool.is_file():
            raise FileNotFoundError(self.tool)

    def frame(self, height=240, quality=65):
        start = time.monotonic()
        with tempfile.TemporaryDirectory(prefix="x360rp-") as folder:
            path = Path(folder) / "frame.bmp"
            result = subprocess.run([str(self.tool), "/X:" + self.target, str(path)],
                                    capture_output=True, timeout=8)
            if result.returncode or not path.is_file():
                raise RuntimeError("xbcapture failed (check console IP and XBDM)")
            with Image.open(path) as im:
                im = im.convert("RGB")
                im.thumbnail((height * 16 // 9, height), Image.Resampling.BILINEAR)
                out = io.BytesIO()
                im.save(out, "JPEG", quality=quality)
                return out.getvalue(), im.size, round((time.monotonic()-start)*1000)

if __name__ == "__main__":
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("ip")
    p.add_argument("--out", default="capture.jpg")
    p.add_argument("--height", type=int, choices=(240,360,480,720), default=240)
    a = p.parse_args()
    data, size, ms = Capture(a.ip).frame(a.height)
    Path(a.out).write_bytes(data)
    print(f"{size[0]}x{size[1]} in {ms} ms, {len(data)} bytes")
