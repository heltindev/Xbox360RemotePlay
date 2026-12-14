# 100% on-console architecture (no PC bridge)

Owner decision, 2026-12-14: **the final product must run entirely on the
Xbox 360.** The PC gateway is demoted to a development/test tool only; it
must never be required to play.

## Target shape

```text
Browser (phone/PC/tablet)  <--LAN-->  Xbox 360 plugin (sysdll XEX)
                                        |- serves embedded WEB/ assets
                                        |- /api/status, /api/frame, /api/stream.mjpeg
                                        |- /api/input, /api/settings, /api/ping
                                        |- frame capture + JPEG encode
                                        |- input injection
                                        '- audio capture + stream
```

The browser client already speaks exactly this protocol
(`DOCS/WEB/PROTOCOL.md`), so no client rewrite is needed when the server
moves from the PC to the console: the user just opens
`http://<console-ip>:<port>/` instead of the gateway address.

## What Agent 02 provides for the native server

- `WEB/embed_assets.py` generates `embedded_assets.h` with the complete
  interface (HTML/CSS/JS) as C byte arrays plus a path/content-type table,
  so the plugin can serve the UI from memory with no files on disk.
- The client needs these routes on the console, same shapes as the
  gateway: `GET /`, `/style.css`, `/logic.js`, `/app.js`,
  `GET /api/status`, `GET /api/frame`, `GET /api/stream.mjpeg`,
  `GET /api/ping`, `POST /api/settings`, `POST /api/input`, and audio when
  it exists. Authentication stays `Authorization: Bearer <token>`; the
  plugin should generate the token, show it on screen or in its log/config,
  and never accept it in URLs.

## Verified Stage 01 packaging fix (2026-12-14, on the owner's PC)

The `review/stage01-sysdll` build is a sysdll but based at `0x80100000`,
which is not the DashLaunch plugin range. Adding
`<baseaddr addr="0x91B00000"/>` alone fails with imagexex **IM1038**
(reproduced). The missing piece is the link step used by known DashLaunch
plugins (Xbox360AutoDNS, XenonFPS, XeProxy): link with `/XEX:NO` and
`/ALIGN:128,4096` so imagexex owns the base address.

Verified in a throwaway copy of `review/stage01-sysdll`, Release | Xbox 360
via MSBuild, exit 0, no warnings reported:

1. `Xbox360RemotePlay.xex.xml`:
   `<baseaddr addr="0x91B00000"/>`, `<sysdll/>`, compressed format,
   all media types, all regions, export container.
2. `Xbox360RemotePlay.vcxproj` Link section adds:
   `<AdditionalOptions>/XEX:NO /ALIGN:128,4096 %(AdditionalOptions)</AdditionalOptions>`
   and `<EntryPointSymbol>_DllMainCRTStartup</EntryPointSymbol>`.
3. Result: XEX2, **24576 bytes**, image base **`0x91B00000`**, entry
   `0x91B05D60`. (The manual cl/link/imagexex recipe also works: 16384
   bytes, same base.)

Still required before any console install: confirm `0x91B00000` does not
overlap the owner's installed plugins (`launch.ini`), keep an independent
recovery path to edit `launch.ini`, and validate loading in DashLaunch and
Aurora on the physical console. Compilation is not validation.

## Testing on the PC (PowerPC) and its limits

- The plugin is PowerPC code. It compiles on the PC with the XDK, and all
  gateway/web logic is host-tested there (17 automated tests).
- The Xenia emulator present on the owner's PC can run title XEX files,
  but it does **not** emulate DashLaunch, sysdll plugin loading, the
  dashboard, or RGH behavior. A plugin loading in Xenia would prove
  nothing about the real console, and failing there would not disprove it.
- Therefore the honest test ladder is: host tests -> XDK build + header
  inspection -> physical console with recovery path -> stable release.
  No step may be skipped in reporting.

## Remaining native blockers (Agent 01)

1. Apply the verified sysdll packaging above; validate load on hardware.
2. Global frame capture of the running title/dashboard (cooperative
   surface encoding exists; acquiring the active render context does not).
3. Input injection that games actually see (cooperative state exists;
   XInput-level injection does not).
4. Real audio capture and streaming.
5. Native HTTP server auto-starting from the plugin, serving the embedded
   assets and the full protocol, on the LAN only.
6. Merge the three branches (`review/stage01-sysdll`,
   `agent/capture-optimization`, `agent/web-client`) — web and capture
   branches already merge without conflicts — then a stable release only
   after physical validation.
