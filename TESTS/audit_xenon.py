"""Use the supplied ffmpeg360 VMX checker with XDK dumpbin, offline."""
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys

sys.dont_write_bytecode = True
root = Path(__file__).resolve().parents[1]
verify = root / "ffmpeg360-h264-xenon-main" / "verify"
tool = Path(os.environ["XEDK"]) / "bin/win32/dumpbin.exe"


def audit(binary, classify):
    result = subprocess.run([tool, "/disasm", binary], check=True,
                            stdout=subprocess.PIPE)
    words = re.findall(rb"^\s*([\da-fA-F]{8}):\s+([\da-fA-F]{8})\b",
                       result.stdout, re.M)
    if not words:
        raise ValueError(f"No PPC instructions parsed in {binary}")
    hits = []
    for address, raw in words:
        opcode = classify(int(raw, 16))
        if opcode:
            hits.append((address.decode(), opcode))
    print(binary.parent.name, len(words), "words,", len(hits), "VMX flags")
    for address, opcode in hits[:10]:
        print(address, opcode)
    return len(hits)


if __name__ == "__main__":
    checker = runpy.run_path(str(verify / "vmxaudit.py"))
    classify = checker["classify"]
    if classify(0x10000020) != "vmhaddshs" or classify(0x4e800020):
        raise ValueError("Classifier self-test failed")
    bins = root / "VISUAL STUDIO 2010" / "bin"
    count = sum(audit(bins / mode / "Xbox360RemotePlay.dll", classify)
                for mode in ("Debug", "Release"))
    sys.exit(int(count != 0))
