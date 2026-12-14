#include <xtl.h>
#include "log.h"

void RemotePlayLog(const char* message)
{
    OutputDebugStringA(message);
}
