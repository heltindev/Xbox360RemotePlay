# Experimental native HTTP adapter

An owning application can initialize XNet/Winsock normally, start the native
listener on a specific private IPv4 address and explicitly supplied random
token, and poll it from a dedicated thread. It must close the listener on that
same thread before cleanup or unloading. No service is started automatically
by DashLaunch. No XNet security bypass is used.

Exports: RemotePlayHttpOpen, RemotePlayHttpPoll, RemotePlayHttpClose.
Authenticated GET /api/status and GET /api/frame use the existing gateway
response shape; unavailable timing metrics are null. Input/audio are explicitly
false on this transport. No CORS, browser assets, remote input endpoint or audio
wire format is included. Agent 02 may proxy this adapter using its own gateway.
Do not publish debug ports or this plaintext service to the Internet.

The encoder still needs a cooperative resolved surface. The adapter does not
obtain a game surface by itself. Runtime network availability depends on the
title's network initialization, XNet security configuration and RGH firmware.
This is compiled experimental code, not a hardware-validated HTTP server.
