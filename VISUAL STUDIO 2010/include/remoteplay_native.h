#ifndef X360RP_NATIVE_H
#define X360RP_NATIVE_H
#include <xtl.h>
#include <d3d9.h>
#ifdef X360RP_BUILD
#define RP_API extern "C" __declspec(dllexport)
#else
#define RP_API extern "C" __declspec(dllimport)
#endif

// Cooperative API. Call from the owning title, not from DllMain.
// A surface must be resolved/readable and valid on the calling render thread.
// Caller owns output memory; no SDK object or heap crosses module boundaries.
RP_API HRESULT RemotePlayEncodeSurface(
    IDirect3DDevice9* device, IDirect3DSurface9* surface,
    DWORD maxHeight, BYTE* output, DWORD capacity,
    DWORD* written, DWORD* width, DWORD* height);

// On success the latest frame replaces the previous frame. No frame queue.
// Callers serialize producer calls on their own render thread.
RP_API HRESULT RemotePlayPublishSurface(
    IDirect3DDevice9* device, IDirect3DSurface9* surface, DWORD maxHeight);
RP_API HRESULT RemotePlayReadFrame(BYTE* output, DWORD capacity,
    DWORD* written, DWORD* width, DWORD* height, DWORD* sequence);
RP_API void RemotePlayClearFrame();
#endif
