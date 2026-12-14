# Visual Studio 2010

Editable Xbox360RemotePlay Stage 01 plugin project.

- `Xbox360RemotePlay.sln` — Visual Studio 2010 solution
- `Xbox360RemotePlay.vcxproj` — Xbox 360 C/C++ dynamic-library project
- `Xbox360RemotePlay.vcxproj.filters` — IDE source organization
- `src/` and `include/` — minimal entry point and debug logging
- [BUILD.md](BUILD.md) — build, installation, recovery and validation notes

Release XEX compiled successfully. Physical console validation is pending; this is not yet a working remote-play implementation.

## Native development preview

The new cooperative capture/media/HTTP APIs are available in the editable project. They are not automatically activated by DashLaunch. See [integration](../DOCS/NATIVE/INTEGRATION.md) and [HTTP adapter](../DOCS/NATIVE/HTTP.md). BUILD.md describes the original minimal loader test; the current binary requires separate runtime validation.
