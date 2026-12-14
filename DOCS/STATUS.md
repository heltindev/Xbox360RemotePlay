# Roadmap and validation status

| Stage | Status |
| --- | --- |
| 01 | Native minimal XEX compiled, physical load pending |
| 02 | Real XDK screenshot adapter implemented; physical capture timed out |
| 03 | Authenticated HTTP gateway implemented and host-tested; not in XEX |
| 04 | Latest-JPEG polling implemented; no hardware FPS measurements |
| 05 | Optional XDK controller automation implemented; synthetic watchdog tests pass; hardware unverified |
| 06 | Audio research only; no live audio backend |
| 07 | Responsive English/Portuguese browser UI implemented; JS syntax checked; browser/device usability not yet validated |
| 08 | Single-frame buffer, capture rate cap and backoff implemented; console performance unmeasured |
| 09 | Local-only gateway; remote internet access not implemented |
| 10 | Source and docs published; stable release blocked by hardware validation |

## Hardware test

The XDK already had a console address configured. A read-only screenshot attempt with xbcapture expired after eight seconds; a TCP connectivity check to the configured XBDM service did not establish a connection. No IP address or private configuration is published. The console may be off, its address may have changed, or XBDM may not be running. No game or controller changes were attempted.

## Audio research (stage 06)

The installed SDK includes xbmovie, a console movie capture utility supporting raw XBM and WMV file output with audio format presets. Its help documents file capture/conversion, not a browser-compatible live PCM or encoded stream. Do not treat saved movie conversion as low-latency audio streaming. Next: validate an accessible audio-capture API on hardware, timestamp samples and frames using a common monotonic clock, and measure drift and buffering. Audio is explicitly disabled in the gateway.

## Performance (stage 08)

Start at 240p and 15 requested FPS. Measure actual capture frequency, byte throughput, and capture milliseconds. Repeated screenshot utility launches are a baseline and can be a bottleneck. Compare with a persistent XBDM capture implementation only after hardware connectivity is established. Measure game FPS and input-to-photon latency independently. A single latest-frame buffer prevents a growing queue but does not make capture faster.

## Remote access (stage 09)

No public bind, port forwarding, UPnP, or internet relay is enabled. Once LAN capture and controller work, consider an authenticated VPN plus a TLS-protected gateway with per-client session authorization. Do not expose port 730 or other debug services publicly. Current implementation deliberately uses loopback only. Mobile connectivity and internet latency remain untested.

## Publication (stage 10)

Keep the editable native solution in VISUAL STUDIO 2010. Keep generated XEX and SDK files out of source control. Publish stable binary releases only after verifying the plugin, capture, input, audio and safe removal on a physical console. Source commits are development previews, not stable releases.
