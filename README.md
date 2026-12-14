# Xbox360RemotePlay

Open-source experimental remote play for Xbox 360 RGH/JTAG by **@heltonleiras**.

> Development preview. This is not a validated playable remote-play release. Video and controller operation have not yet been verified on a physical Xbox 360.

## Console-only runtime requirement

The Xbox must host the browser assets, authentication, capture, audio and
controller service. A release must work with the development PC switched off
and a browser on another device. The current Stage 01 plugin logs startup and requests a notification. Do not enable it at boot until the loader checks in BUILD.md pass.

## Optional Windows test harness

```text
Xbox 360 (XBDM) <--> Windows gateway <--> Browser
```

The Windows gateway uses a locally installed Xbox 360 XDK to request screenshots and optionally send automation controller states. The browser receives the latest JPEG over authenticated HTTP. The final goal is a self-hosted XEX without a PC.

### Developer tests only

Requirements: Windows, Python 3.10+, local Xbox 360 XDK, a trusted LAN, and your own RGH/JTAG console with XBDM enabled.

```powershell
python -m pip install -r GATEWAY/requirements.txt
python GATEWAY/server.py --ip 192.168.1.50 --height 240 --fps 15
```

Replace the example address with the actual console IP. Open http://127.0.0.1:8765 and enter the session token displayed in the terminal. For experimental controller automation, restart with an unused slot, e.g. `--controller 1`. Omit that option if automation is unsupported.

FPS is a target, not a performance promise. Capture latency is not end-to-end input latency. No real-time audio yet. The gateway listens only on loopback, so the current web UI is accessible on the PC hosting it, not directly on phones or tablets.

## Editable plugin

Open [VISUAL STUDIO 2010/Xbox360RemotePlay.sln](VISUAL%20STUDIO%202010/Xbox360RemotePlay.sln). The stage 01 plugin builds as a DLL-style XEX but logs initialization and requests a startup notification. It does not implement the PC gateway functions.

- [Build and safe console test](VISUAL%20STUDIO%202010/BUILD.md)
- [Capture experiment](DOCS/CAPTURE.md)
- [Controller experiment](DOCS/CONTROLLER.md)
- [Roadmap and validation](DOCS/STATUS.md)
- [Português](DOCS/README.pt-BR.md)

## Tests

```powershell
python -m unittest discover -s TESTS -v
python -m unittest discover -s TESTS/WEB -v
node --test TESTS/WEB/logic.test.js
```

Host tests use explicitly synthetic data; they do not prove console compatibility.

Do not forward XBDM ports to the internet. No proprietary SDK files are included. MIT license.
