#include <xtl.h>
#include "log.h"

// XAM notification ABI observed in Byrom90/XeUnshackle, Utils.cpp.
// Optional, undocumented export. Keep UI calls out of the loader callback.
typedef void (*QueueNotification)(int, DWORD, ULONGLONG, PWCHAR, PVOID);
static WCHAR loadedText[] = L"Xbox360RemotePlay: plugin carregado";

static DWORD WINAPI NotifyLoaded(LPVOID)
{
    // DashLaunch may start before the dashboard UI. No polling or network.
    Sleep(10000);
    HMODULE xam = GetModuleHandleA("xam.xex");
    if (!xam) {
        RemotePlayLog("[Xbox360RemotePlay] XAM unavailable\n");
        return 0;
    }
    QueueNotification notify = reinterpret_cast<QueueNotification>(
        GetProcAddress(xam, reinterpret_cast<LPCSTR>(656)));
    if (!notify) {
        RemotePlayLog("[Xbox360RemotePlay] notification unavailable\n");
        return 0;
    }
    notify(14, 0, 2, loadedText, NULL);
    RemotePlayLog("[Xbox360RemotePlay] startup notification requested\n");
    return 0;
}

BOOL APIENTRY DllMain(HANDLE module, DWORD reason, LPVOID reserved)
{
    (void)module;
    (void)reserved;
    if (reason == DLL_PROCESS_ATTACH)
    {
        RemotePlayLog("[Xbox360RemotePlay] Stage 01: loaded\n");
        HANDLE worker = CreateThread(NULL, 0, NotifyLoaded, NULL, 0, NULL);
        if (worker)
            CloseHandle(worker);
        else
            RemotePlayLog("[Xbox360RemotePlay] notification thread failed\n");
    }
    else if (reason == DLL_PROCESS_DETACH)
        RemotePlayLog("[Xbox360RemotePlay] Stage 01: unloaded\n");
    return TRUE;
}

extern "C" __declspec(dllexport) DWORD RemotePlayVersion()
{
    return 0x00010000;
}
