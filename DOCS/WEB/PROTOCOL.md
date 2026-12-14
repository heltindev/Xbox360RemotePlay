# Web/gateway protocol — v1

Contract between the browser client (`WEB/`, Agent 02), the PC gateway
(`GATEWAY/server.py`, Agent 02) and, in the future, the native console
plugin (`VISUAL STUDIO 2010/`, Agent 01). The plugin does **not** implement
this protocol yet; today the gateway is the only server.

## Transport and authentication

- HTTP/1.0, JSON bodies, JPEG frames. No WebSocket yet.
- Every `/api/*` route requires `Authorization: Bearer <session token>`.
  The token is generated per gateway run, printed in its terminal, never
  accepted in URLs, and kept in browser memory only.
- The gateway binds `127.0.0.1` by default. `--lan` explicitly binds all
  interfaces for phone/tablet access on a trusted LAN; the token is still
  required. Never port-forward the gateway or XBDM (port 730).

## Endpoints

| Route | Method | Auth | Result |
| --- | --- | --- | --- |
| `/`, `/app.js`, `/logic.js`, `/style.css` | GET | no | Static web client |
| `/api/status` | GET | yes | Status object below |
| `/api/frame` | GET | yes | Latest JPEG, or `503` when no frame exists |
| `/api/stream.mjpeg` | GET | yes | Multipart MJPEG (`--frame` parts with `Content-Length`), latest frames only, max 4 concurrent streams (`429` beyond) |
| `/api/ping` | GET | yes | `{ok, seq, server_time_ms}` heartbeat |
| `/api/settings` | POST | yes | Applies `{height, quality, fps}` to next captures |
| `/api/input` | POST | yes | Complete controller state; `503` when input is disabled, `429` above ~125 states/s |
| `/api/audio` | GET | yes | `501` — audio capture is not implemented |

Errors are JSON: `{"error": "..."}` with `400` invalid payload, `401`
unauthenticated, `404` unknown route, `429` rate limit, `501` unavailable
feature, `503` backend unavailable.

## Status object

```json
{
  "connected": true, "error": "", "seq": 123,
  "width": 426, "height": 240, "capture_ms": 40,
  "fps": 14.8, "kbps": 900, "audio": false, "input": true,
  "protocol_version": 1, "transport": ["jpeg-polling", "mjpeg"],
  "settings": {"height": 240, "quality": 65, "fps": 15}
}
```

`seq` increases per captured frame. Clients poll status and fetch
`/api/frame` only when `seq` changes, so slow clients skip stale frames
instead of queueing them. `fps`/`kbps` are measured, `settings.fps` is the
requested target.

## Controller state

Complete state, sent by the client while connected (target 20–60 Hz):

```json
{"buttons": 4096, "lt": 0, "rt": 255, "lx": 0, "ly": 0, "rx": 0, "ry": 0}
```

- `buttons`: bitmask — D-pad `1/2/4/8`, Start `16`, Back `32`,
  LS `64`, RS `128`, LB `256`, RB `512`, A `4096`, B `8192`,
  X `16384`, Y `32768`. Bits `0x0c00` (system/Guide) are rejected.
- `lt`/`rt`: `0..255`. Sticks: `-32768..32767`, Y positive up.
- The client sends a neutral state on disconnect, blur, tab hide and page
  close, and the gateway watchdog neutralizes after 250 ms without updates.
  Effective release still depends on connectivity to the console.

## Settings

`POST /api/settings` accepts exactly
`{"height": 240|360|480|720, "quality": 30..90, "fps": 1..30}` (integers).
Anything else is `400` and changes nothing.

## Available vs unavailable

- Available today: JPEG polling and MJPEG video, controller state input (experimental
  XDK automation), settings, heartbeat, English/Portuguese UI.
- Unavailable: console audio (`audio: false`, `/api/audio` → `501`),
  H.264/WebRTC transports, native plugin hosting, internet access.
  The client transport boundary is ready for those, but they must not be
  presented as working until a backend advertises them in `transport`.

## Versioning

`protocol_version` starts at `1`. Additive fields keep the version;
renaming/removing fields or changing controller semantics requires a new
version and coordination with Agent 01 before the plugin implements it.
