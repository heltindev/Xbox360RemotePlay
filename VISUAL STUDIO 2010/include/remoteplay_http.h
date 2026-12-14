#ifndef X360RP_HTTP_H
#define X360RP_HTTP_H
#include "remoteplay_native.h"

// The owning application initializes Winsock/XNet first, then calls these
// on ONE dedicated thread, never from DllMain or the render thread.
// Bind a specific private LAN IPv4 address (not 0.0.0.0).
// token: 32-64 ASCII letters/digits/hyphen/underscore, generated externally.
// HTTP plaintext: trusted LAN only; use a secure gateway for remote access.
RP_API HRESULT RemotePlayHttpOpen(const char* ipv4, WORD port, const char* token);
// Serve at most one request. Returns S_FALSE if idle. Bounded I/O deadlines.
RP_API HRESULT RemotePlayHttpPoll();
RP_API void RemotePlayHttpClose();
#endif
