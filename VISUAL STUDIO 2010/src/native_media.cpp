#include "remoteplay_media.h"
#include <string.h>

static volatile LONG inputLock = 0, audioLock = 0;
static XINPUT_GAMEPAD input = {0};
static DWORD inputTime = 0;
static bool inputValid = false;
static const DWORD maxFrames = 960;
static SHORT pcm[maxFrames * 2];
static DWORD pcmFrames = 0, pcmSeq = 0;

class TryLock {
    volatile LONG* ptr_;
    bool held_;
public:
    explicit TryLock(volatile LONG* p) : ptr_(p),
        held_(InterlockedCompareExchange(p, 1, 0) == 0) {}
    ~TryLock() { if (held_) InterlockedExchange(ptr_, 0); }
    bool held() const { return held_; }
private:
    TryLock(const TryLock&);
    TryLock& operator=(const TryLock&);
};

RP_API HRESULT RemotePlaySetInput(const XINPUT_GAMEPAD* state)
{
    if (!state || (state->wButtons & 0x0c00)) return E_INVALIDARG;
    TryLock lock(&inputLock);
    if (!lock.held()) return HRESULT_FROM_WIN32(ERROR_BUSY);
    input = *state;
    inputTime = GetTickCount();
    inputValid = true;
    return S_OK;
}
RP_API HRESULT RemotePlayGetInput(XINPUT_GAMEPAD* state)
{
    if (!state) return E_INVALIDARG;
    memset(state, 0, sizeof(*state));
    TryLock lock(&inputLock);
    if (!lock.held()) return HRESULT_FROM_WIN32(ERROR_BUSY);
    // Unsigned subtraction also handles tick counter wrap.
    if (!inputValid || (DWORD)(GetTickCount() - inputTime) > 250)
        return S_FALSE;
    *state = input;
    return S_OK;
}
RP_API void RemotePlayResetInput()
{
    TryLock lock(&inputLock);
    if (lock.held()) { inputValid = false; memset(&input, 0, sizeof(input)); }
}
RP_API HRESULT RemotePlaySubmitPcm(const SHORT* samples, DWORD frames)
{
    if (!samples || !frames || frames > maxFrames) return E_INVALIDARG;
    TryLock lock(&audioLock);
    if (!lock.held()) return HRESULT_FROM_WIN32(ERROR_BUSY);
    memcpy(pcm, samples, frames * 2 * sizeof(SHORT));
    pcmFrames = frames;
    ++pcmSeq;
    return S_OK;
}
RP_API HRESULT RemotePlayReadPcm(SHORT* samples, DWORD capacityFrames,
    DWORD* frames, DWORD* sequence)
{
    if (!frames || !sequence) return E_INVALIDARG;
    *frames = *sequence = 0;
    TryLock lock(&audioLock);
    if (!lock.held()) return HRESULT_FROM_WIN32(ERROR_BUSY);
    *frames = pcmFrames; *sequence = pcmSeq;
    if (!pcmFrames) return S_FALSE;
    if (!samples || capacityFrames < pcmFrames)
        return HRESULT_FROM_WIN32(ERROR_INSUFFICIENT_BUFFER);
    memcpy(samples, pcm, pcmFrames * 2 * sizeof(SHORT));
    return S_OK;
}
RP_API void RemotePlayClearPcm()
{
    TryLock lock(&audioLock);
    if (lock.held()) { pcmFrames = 0; ++pcmSeq; }
}
