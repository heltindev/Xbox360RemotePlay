"""Run the actual Stage 01 DLL export, without emulating the Xbox kernel."""
from pathlib import Path
import sys
import pefile
from unicorn import Uc, UC_ARCH_PPC, UC_MODE_PPC32, UC_MODE_BIG_ENDIAN
from unicorn.ppc_const import UC_PPC_REG_3, UC_PPC_REG_LR, UC_PPC_REG_PC, UC_PPC_REG_1

folder = Path(__file__).resolve().parents[1] / "VISUAL STUDIO 2010" / "bin"
stem = folder / (sys.argv[1] if len(sys.argv) > 1 else "Release") / "Xbox360RemotePlay"
xex = stem.with_suffix(".xex").read_bytes()
if xex[:8] != b"XEX2\0\0\0\x0a":
    raise ValueError("Expected XEX2 system DLL")
pe = pefile.PE(str(stem.with_suffix(".dll")))
if pe.FILE_HEADER.Machine != 0x1F2:
    raise ValueError("Expected PPCBE")
entry = next(s.address for s in pe.DIRECTORY_ENTRY_EXPORT.symbols
             if s.name == b"RemotePlayVersion")
base = pe.OPTIONAL_HEADER.ImageBase
cpu = Uc(UC_ARCH_PPC, UC_MODE_PPC32 | UC_MODE_BIG_ENDIAN)
# XDK sections may start inside a page. Preserve their exact RVAs.
cpu.mem_map(base, (pe.OPTIONAL_HEADER.SizeOfImage + 4095) & ~4095)
for section in pe.sections:
    cpu.mem_write(base + section.VirtualAddress, section.get_data())
cpu.mem_map(0x100000, 0x20000)
cpu.reg_write(UC_PPC_REG_1, 0x11f000)
cpu.reg_write(UC_PPC_REG_LR, 0x100000)
cpu.emu_start(base + entry, 0x100000, count=1000)
result = cpu.reg_read(UC_PPC_REG_3)
if cpu.reg_read(UC_PPC_REG_PC) != 0x100000 or result != 0x10000:
    raise RuntimeError(f"Unexpected Stage 01 return: {result:#x}")
print(f"{stem.parent.name}: XEX2 system DLL, PPCBE RemotePlayVersion returned {result:#x}")
