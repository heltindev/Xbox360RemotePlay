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

The plugin logs attach/detach and starts a one-shot worker. After 10 seconds it requests a system toast (Xbox360RemotePlay: plugin carregado) using the undocumented XAM export 656 observed in [XeUnshackle](https://github.com/Byrom90/XeUnshackle/blob/main/Utils.cpp). No achievement is awarded. Dashboard readiness and notification settings can affect visibility. Keep the module loaded until shutdown. Hot unloading during the worker can crash the console. No HTTP listener, network sockets or persistent writes.

## Physical console test (not yet performed)

**Experimental.** This build uses a fixed system DLL base. Verify
loader compatibility and check the address range against
the console's loaded modules before enabling autoload. If either check is
unavailable, do not install. Confirm an independent recovery path to edit
launch.ini with the console off before proceeding.

1. Back up the active DashLaunch launch.ini and keep an independently accessible copy.
2. Copy the XEX to a folder on the console HDD, e.g. Hdd:\Plugins\Xbox360RemotePlay.xex.
3. In DashLaunch, select an unused plugin slot; do not replace existing plugins. Save the configuration to the intended device.
4. Reboot and verify the dashboard starts normally. If a debug log receiver is already configured and available, check for "[Xbox360RemotePlay] Stage 01: loaded".
5. Launch an offline game and return to the dashboard. Record stability and any errors. A normal boot alone does not prove that the plugin was loaded; obtain the debug message or independently verify the module is loaded.
6. To remove the test plugin, clear only its slot and save/reboot. Before testing, ensure you know your console's DashLaunch plugin bypass/recovery procedure and can restore the backed-up launch.ini. Do not modify NAND to recover from a plugin issue.

## Validation

Both Debug and Release use the XDK's inherited runtime libraries. Explicitly
linking the release xapilib in Debug caused LNK2005 and LNK1169.
After rebuilding both configurations, run from the repository root in a
Python virtual environment:

```powershell
python -m pip install unicorn==2.1.4 pefile==2024.8.26
python TESTS/check_ppc.py Debug
python TESTS/check_ppc.py Release
```

Both returned 0x10000 in PPC32 big-endian emulation. The test checks the
XEX header and runs the linked DLL's version export. It does not boot the
XEX, execute DllMain, emulate the kernel or validate DashLaunch.

### Optional Xenon instruction check

Keep the separately supplied FFmpeg 0.10.2 Xenon tree at
`ffmpeg360-h264-xenon-main/` in the repository root. With XEDK set and
both builds present, run `python -B TESTS/audit_xenon.py` from the root.
The adapter passes XDK dumpbin instruction words to the original
`verify/vmxaudit.py` classifier. It checks a known positive and negative
and fails on empty disassembly or flagged words. A clean scan only covers
the classifier's 22 patterns in the disassembled DLLs.

The supplied `verify/cfg-xenon-altivec.sh` enables H.264 decoding and
disables encoders. The libx264 wrappers in libavcodec require a separate
encoder. No FFmpeg code is linked into the Stage 01 plugin. Keep the
vendor tree and its NOTICE.md and license files intact.

- Release build: successful on Visual Studio 2010 Xbox 360 toolchain (compiler 16.00.11886.00, imagexex 2.0.21256.0).
- Release rebuild: 233472 bytes, XEX2, module flags 0x0A (previously 0x09),
  image base 0x808F0000, Release end 0x80950000 (exclusive).
  The old 0x80100000 default overlapped the kernel on the test console.
  The new range did not overlap the observed module list. Other configurations
  and startup modules can differ. Never reuse the old binary for autoload.
  The sysdll and export container configuration rebuilt without warnings.
- Runtime verification: pending on a physical console.
- This plugin has no video, audio or input. Separate gateway and branch
  experiments do not validate stage 01 or qualify for a stable release.
- SDK files and generated build outputs are excluded from source control.
