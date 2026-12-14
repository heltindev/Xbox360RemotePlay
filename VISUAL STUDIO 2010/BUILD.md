# Build and test — Stage 01

## Requirements

- Visual Studio 2010 with the Xbox 360 platform integration.
- A legally available local Xbox 360 XDK installation.
- Physical RGH/JTAG console for runtime validation.

Open `Xbox360RemotePlay.sln`, choose **Release | Xbox 360**, and build (not Deploy).
Or run from a PowerShell prompt in this directory:

```powershell
& "$env:WINDIR\Microsoft.NET\Framework\v4.0.30319\MSBuild.exe" ".\Xbox360RemotePlay.sln" "/t:Build" "/p:Configuration=Release" "/p:Platform=Xbox 360"
```

Output: `bin\Release\Xbox360RemotePlay.xex`.

## Stage 01 behavior

This DLL-style XEX only logs process attach/detach through OutputDebugStringA and exports a version function. It does not create worker threads, open network sockets, hook games, modify the NAND or write persistent data.

## Physical console test (not yet performed)

1. Back up the active DashLaunch launch.ini and keep an independently accessible copy.
2. Copy the XEX to a folder on the console HDD, e.g. Hdd:\Plugins\Xbox360RemotePlay.xex.
3. In DashLaunch, select an unused plugin slot; do not replace existing plugins. Save the configuration to the intended device.
4. Reboot and verify the dashboard starts normally. If a debug log receiver is already configured and available, check for "[Xbox360RemotePlay] Stage 01: loaded".
5. Launch an offline game and return to the dashboard. Record stability and any errors. A normal boot alone does not prove that the plugin was loaded; obtain the debug message or independently verify the module is loaded.
6. To remove the test plugin, clear only its slot and save/reboot. Before testing, ensure you know your console's DashLaunch plugin bypass/recovery procedure and can restore the backed-up launch.ini. Do not modify NAND to recover from a plugin issue.

## Validation

- Release build: successful on Visual Studio 2010 Xbox 360 toolchain (compiler 16.00.11886.00, imagexex 2.0.21256.0).
- Generated XEX: 233472 bytes, XEX2 magic.
- Runtime verification: pending on a physical console.
- Video, audio and remote input are not implemented. No stage 02 work until stage 01 is verified.
- SDK files and generated build outputs are excluded from source control.
