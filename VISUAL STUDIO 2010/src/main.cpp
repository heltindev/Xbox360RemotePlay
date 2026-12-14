#include <xtl.h>
#include "log.h"

// Stage 01: no worker threads, hooks, network, or persistent writes.
BOOL APIENTRY DllMain(HANDLE module, DWORD reason, LPVOID reserved)
{
    (void)module;
    (void)reserved;
    if (reason == DLL_PROCESS_ATTACH)
        RemotePlayLog("[Xbox360RemotePlay] Stage 01: loaded\n");
    else if (reason == DLL_PROCESS_DETACH)
        RemotePlayLog("[Xbox360RemotePlay] Stage 01: unloaded\n");
    return TRUE;
}

extern "C" __declspec(dllexport) DWORD RemotePlayVersion()
{
    return 0x00010000;
}
