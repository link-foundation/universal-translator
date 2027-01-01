"""Check assembled x86-64 calls on non-x86 hosts with Unicorn 2 and LLVM 18.

Run in the repository root. Stop at print_integer so no libc emulation is
required. The Node experiment on a matching host also checks native file I/O.
"""

import os
from pathlib import Path
from subprocess import check_output, run
from tempfile import TemporaryDirectory

from unicorn import Uc, UC_ARCH_X86, UC_MODE_64, UC_HOOK_CODE
from unicorn.x86_const import UC_X86_REG_RSP, UC_X86_REG_RDI, UC_X86_REG_RIP


def check(source):
    obj = source.with_suffix(".o")
    if source.name.startswith("nasm"):
        run(["nasm", "-f", "elf64", "-o", obj, source], check=True)
    else:
        run(["clang", "--target=x86_64-linux-gnu", "-c", source, "-o", obj], check=True)
    exe = source.with_suffix(".elf")
    run(["ld.lld", "-e", "main", "--defsym=printf=0x800000",
         "-Ttext=0x400000", obj, "-o", exe], check=True)
    blob = source.with_suffix(".bin")
    run(["llvm-objcopy-18", "-O", "binary", "-j", ".text", exe, blob], check=True)
    symbols = {}
    for row in check_output(["llvm-nm-18", exe], text=True).splitlines():
        addr, _, name = row.split()
        symbols[name] = int(addr, 16)
    cpu = Uc(UC_ARCH_X86, UC_MODE_64)
    cpu.mem_map(0x400000, 65536)
    cpu.mem_write(0x400000, blob.read_bytes())
    cpu.mem_map(0x200000, 65536)
    cpu.reg_write(UC_X86_REG_RSP, 0x20fff8)
    calls = []

    def inspect(machine, addr, _size, _data):
        if addr == symbols["combine"]:
            calls.append(machine.reg_read(UC_X86_REG_RSP) % 16)

    cpu.hook_add(UC_HOOK_CODE, inspect)
    cpu.emu_start(symbols["main"], symbols["print_integer"], count=5000)
    expected = int(source.with_suffix(".txt").read_text())
    assert cpu.reg_read(UC_X86_REG_RIP) == symbols["print_integer"]
    assert calls == [8, 8], calls
    assert cpu.reg_read(UC_X86_REG_RDI) == expected
    print(source.stem, expected, "both calls aligned")


with TemporaryDirectory() as output:
    run(["node", "experiments/issue-99/assembly-arguments.mjs", "gas", "nasm"],
        env=dict(os.environ, UT_ASSEMBLY_OUTPUT=output), check=True)
    for path in sorted(Path(output).glob("*.s")):
        check(path)
