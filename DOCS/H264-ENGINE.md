# H.264 engine assessment — ffmpeg360-h264-xenon-main

Local tree (owner-provided, not committed): `ffmpeg360-h264-xenon-main/`
in the repository root. 2,976 files, ~36.6 MB. FFmpeg 0.10.2 with a
Xenon-safe AltiVec rewrite, LGPL v2.1+ (see its `NOTICE.md`/`LICENSE`).
It stays untracked (`.gitignore`) so the MIT project does not silently
absorb a 36 MB third-party tree; distribution must respect its license.

## What it actually is (verified by reading the tree, 2026-12-14)

- A **H.264 decoder**, not an encoder. `verify/cfg-xenon-altivec.sh`
  configures `--disable-encoders --enable-decoder=h264` and the README
  says encoder-only metrics (SAD/SSE/hadamard/quantise) are compiled out.
  FFmpeg has no native H.264 encoder; `libx264.c` is only a wrapper for
  the external GPL x264 library, which is not in this tree.
- Built with the Free60 **devkitxenon** GCC toolchain + libxenon, not the
  XDK/VS2010 toolchain our sysdll plugin uses. That toolchain is not
  currently installed on the owner's PC.
- Evidence it works as a decoder: `verify/results/` records bit-exact
  decoding vs x86 reference under qemu-ppc (720p60 Main/CABAC streams,
  0 decode errors), a VMX opcode audit with **0 unsupported instructions**
  in the Xenon build, and mutation checks proving the tests catch damage.
- Its own NOTICE states it has **not yet been run on real Xbox 360
  hardware**. Treat "works" as proven under emulation, pending console.

## Why it still matters for Xbox360RemotePlay

Remote play needs the opposite direction: **encode** on the console,
decode in the browser (which already has hardware H.264). This tree
cannot encode, but it gives us, ready-made:

1. The exact list of VMX128 instructions Xenon lacks and proven
   rewrite patterns (shift-add, float chroma MC, `#pragma GCC poison`
   tripwire) — directly reusable when porting an encoder.
2. `verify/vmxaudit.py` to audit any PowerPC binary we ship for trapping
   opcodes, plus the qemu bit-exactness harness pattern.
3. `docs/low-latency-flags.md`: decoder-side latency rules that also
   define what our encoder must emit (no B-frames, low-delay, slice
   threading, flush on IDR request).
4. A reference decoder to validate our future encoder's output on PC
   (encode a test pattern, decode with this tree under qemu, diff MD5s).

## Encoder path to 100% on-console H.264

In order of preference, all needing the VMX-safe treatment above:

1. **MJPEG now** (already implemented): proves capture/transport/input
   end-to-end on hardware before codec work.
2. **OpenH264** (BSD-licensed) ported to Xenon/XDK: license-compatible
   with MIT distribution, real-time oriented, Baseline profile is enough
   for browsers via MSE/WebRTC-style playback.
3. **x264** port: best quality/speed, but GPL — adopting it relicenses
   the combined work; owner decision required before any code lands.
4. FFmpeg native MPEG-4 encoder from this tree: exists, but browsers do
   not play raw MPEG-4 Part 2, so it does not solve the client side.

Whichever encoder is chosen, validate with this tree's decoder harness
and opcode audit before claiming it works, then on the physical console.
