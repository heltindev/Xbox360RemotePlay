# Visual Studio 2010

This directory is reserved for the editable Xbox360RemotePlay Xbox 360 plugin project.

## Planned contents

- `Xbox360RemotePlay.sln`: Visual Studio 2010 solution.
- `Xbox360RemotePlay.vcxproj`: Xbox 360 C/C++ project configured for the locally installed Xbox 360 development toolchain.
- `Xbox360RemotePlay.vcxproj.filters`: source organization.
- `src/` and `include/`: plugin implementation and headers.
- `config/`: example configuration.
- `BUILD.md`: verified build instructions and dependencies.

## Status

Directory created; the solution and source files have not yet been implemented or compiled. The first milestone is to verify the toolchain and produce a minimal plugin tested on a physical RGH/JTAG console.

Do not commit proprietary XDK files, credentials, console identifiers, or local build paths. Use a legally available, locally installed toolchain. Do not claim a successful Xbox 360 build until the resulting XEX has been generated and tested.
