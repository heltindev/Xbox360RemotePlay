#ifndef X360RP_MEDIA_H
#define X360RP_MEDIA_H
#include "remoteplay_native.h"

// Cooperative input: producer writes a complete state; the owning title polls.
// This API does not patch XInput or override a physical controller.
RP_API HRESULT RemotePlaySetInput(const XINPUT_GAMEPAD* state);
RP_API HRESULT RemotePlayGetInput(XINPUT_GAMEPAD* state);
RP_API void RemotePlayResetInput();

// Cooperative audio: the owning title submits interleaved signed 16-bit PCM.
// Format fixed at 48 kHz stereo; one latest block (maximum 20 ms).
// No global mixer capture or resampling is claimed.
RP_API HRESULT RemotePlaySubmitPcm(const SHORT* samples, DWORD frames);
RP_API HRESULT RemotePlayReadPcm(SHORT* samples, DWORD capacityFrames,
    DWORD* frames, DWORD* sequence);
RP_API void RemotePlayClearPcm();
#endif
