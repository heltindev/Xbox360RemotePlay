# Stage 02 — capture baseline (experimental)

Use Windows with a locally installed Xbox 360 XDK, Python 3.10+ and Pillow.
The console must be yours, have XBDM enabled on a trusted LAN, and be running a dashboard or game.

```powershell
python -m pip install -r GATEWAY/requirements.txt
python GATEWAY/capture.py 192.168.1.50 --out capture.jpg
```

Replace the example IP with your actual console IP. This calls the installed xbcapture tool, converts its bitmap to JPEG and measures the elapsed time. No framebuffer addresses or game hooks are assumed.

**Status:** xbcapture exists and its documented command-line syntax was verified locally. Actual screenshots, capture timings and game compatibility require a physical console. Repeated process launches and XBDM frame transfers may be slow; this is a baseline, not a claim of playable frame rates. A PC is required for this prototype. Native capture remains research.
