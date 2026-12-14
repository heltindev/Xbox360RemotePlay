#include "remoteplay_native.h"
#include <d3dx9.h>
#include <string.h>

// Bound both the encoded output and the largest accepted source dimensions.
// No allocation, graphics or file IO occurs in DllMain.
static const DWORD kFrameLimit = 1024 * 1024;
static BYTE g_frame[kFrameLimit];
static volatile LONG g_guard = 0;
static DWORD g_size = 0, g_width = 0, g_height = 0, g_seq = 0;

class FrameGuard {
    bool locked_;
public:
    FrameGuard() : locked_(InterlockedCompareExchange(&g_guard, 1, 0) == 0) {}
    ~FrameGuard() { if (locked_) InterlockedExchange(&g_guard, 0); }
    bool locked() const { return locked_; }
private:
    FrameGuard(const FrameGuard&);
    FrameGuard& operator=(const FrameGuard&);
};

static bool ValidHeight(DWORD h)
{
    return h == 240 || h == 360 || h == 480 || h == 720;
}

static HRESULT Encode(IDirect3DDevice9* device, IDirect3DSurface9* source,
    DWORD maxHeight, ID3DXBuffer** encoded, DWORD* w, DWORD* h)
{
    if (!device || !source || !encoded || !w || !h || !ValidHeight(maxHeight))
        return E_INVALIDARG;
    *encoded = NULL;
    D3DSURFACE_DESC desc;
    source->GetDesc(&desc);
    if (!desc.Width || !desc.Height || desc.Width > 4096 || desc.Height > 2160)
        return E_INVALIDARG;

    // Preserve the source aspect ratio; do not upscale.
    DWORD width = desc.Width, height = desc.Height;
    if (height > maxHeight) {
        width = (width * maxHeight) / height;
        height = maxHeight;
    }
    const DWORD maxWidth = maxHeight * 16 / 9;
    if (width > maxWidth) {
        height = (height * maxWidth) / width;
        width = maxWidth;
    }
    if (!width) width = 1;
    if (!height) height = 1;

    IDirect3DTexture9* resized = NULL;
    IDirect3DSurface9* dest = NULL;
    HRESULT hr = device->CreateTexture(width, height, 1, 0,
        D3DFMT_LIN_A8R8G8B8, D3DPOOL_DEFAULT, &resized, NULL);
    if (SUCCEEDED(hr) && resized) {
        hr = resized->GetSurfaceLevel(0, &dest);
        if (SUCCEEDED(hr) && dest) {
            hr = D3DXLoadSurfaceFromSurface(dest, NULL, NULL, source, NULL,
                NULL, D3DX_FILTER_LINEAR, 0);
            if (SUCCEEDED(hr))
                hr = D3DXSaveSurfaceToFileInMemory(encoded, D3DXIFF_JPG,
                    dest, NULL, NULL);
            dest->Release();
        } else if (SUCCEEDED(hr)) hr = E_FAIL;
        resized->Release();
    } else if (SUCCEEDED(hr)) hr = E_FAIL;
    if (FAILED(hr)) {
        if (*encoded) { (*encoded)->Release(); *encoded = NULL; }
        return hr;
    }
    if (!*encoded || !(*encoded)->GetBufferSize() ||
        (*encoded)->GetBufferSize() > kFrameLimit) {
        if (*encoded) { (*encoded)->Release(); *encoded = NULL; }
        return E_FAIL;
    }
    *w = width; *h = height;
    return S_OK;
}

RP_API HRESULT RemotePlayEncodeSurface(IDirect3DDevice9* device,
    IDirect3DSurface9* source, DWORD maxHeight, BYTE* output, DWORD capacity,
    DWORD* written, DWORD* width, DWORD* height)
{
    if (!written || !width || !height || !output) return E_INVALIDARG;
    *written = *width = *height = 0;
    ID3DXBuffer* encoded = NULL;
    HRESULT hr = Encode(device, source, maxHeight, &encoded, width, height);
    if (FAILED(hr)) return hr;
    *written = encoded->GetBufferSize();
    if (capacity < *written) hr = HRESULT_FROM_WIN32(ERROR_INSUFFICIENT_BUFFER);
    else memcpy(output, encoded->GetBufferPointer(), *written);
    encoded->Release();
    return hr;
}

RP_API HRESULT RemotePlayPublishSurface(IDirect3DDevice9* device,
    IDirect3DSurface9* source, DWORD maxHeight)
{
    ID3DXBuffer* encoded = NULL;
    DWORD w = 0, h = 0;
    HRESULT hr = Encode(device, source, maxHeight, &encoded, &w, &h);
    if (FAILED(hr)) return hr;
    {
        FrameGuard guard;
        if (!guard.locked()) hr = HRESULT_FROM_WIN32(ERROR_BUSY);
        else {
            g_size = encoded->GetBufferSize();
            memcpy(g_frame, encoded->GetBufferPointer(), g_size);
            g_width = w; g_height = h; ++g_seq;
        }
    }
    encoded->Release();
    return hr;
}

RP_API HRESULT RemotePlayReadFrame(BYTE* output, DWORD capacity,
    DWORD* written, DWORD* width, DWORD* height, DWORD* sequence)
{
    if (!written || !width || !height || !sequence) return E_INVALIDARG;
    *written = *width = *height = *sequence = 0;
    FrameGuard guard;
    if (!guard.locked()) return HRESULT_FROM_WIN32(ERROR_BUSY);
    *written = g_size; *width = g_width; *height = g_height; *sequence = g_seq;
    if (!g_size) return S_FALSE;
    if (!output || capacity < g_size)
        return HRESULT_FROM_WIN32(ERROR_INSUFFICIENT_BUFFER);
    memcpy(output, g_frame, g_size);
    return S_OK;
}

RP_API void RemotePlayClearFrame()
{
    FrameGuard guard;
    if (guard.locked()) { g_size = g_width = g_height = 0; ++g_seq; }
}
