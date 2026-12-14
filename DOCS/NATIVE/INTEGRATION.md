# Native plugin integration (Agent 01)

The XEX now contains a cooperative JPEG encoder using actual XDK D3D9/D3DX APIs.
A caller with a valid, resolved, readable surface and its owning graphics device
can call RemotePlayPublishSurface from its render thread. The newest JPEG is
available via RemotePlayReadFrame (max 1 MiB, 240/360/480/720 requested height,
aspect ratio preserved). No graphics work occurs during DllMain. Read/write
contention returns ERROR_BUSY rather than blocking the producer.

The media ABI also supports complete XINPUT_GAMEPAD state and a 250 ms stale
input cutoff, plus latest-block 48 kHz stereo signed 16-bit PCM (up to 960 frames).
These are cooperative APIs: an owning title must explicitly submit audio and
poll input. No global controller injection or global game audio capture exists.

## Integration with Agent 02

Continue using the current gateway protocol (/api/status, /api/frame, /api/input).
This change does not edit the web or gateway server files. Native API exports
are not HTTP endpoints. No fake video or audio is generated. A transport adapter
can consume the JPEG buffer and expose the existing HTTP frame response.

## Hardware limitation

DashLaunch loading alone does not provide a game D3D device or readable surface.
Acquiring the active title's render context and safe cross-title lifecycle
remain unresolved. The SDK's GetFrontBuffer requires a device and is not a
global framebuffer getter. Do not call arbitrary addresses, construct a second
device in a running title, or claim game compatibility based on compilation.

JPEG encoder format support, surface lock/readback, CPU/GPU cost, and all native
runtime behavior need real hardware validation. PCM uses native-endian samples;
wire adapters must explicitly convert to the negotiated byte order.
