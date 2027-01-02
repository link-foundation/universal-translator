"""Translate one freestanding program, build three variants and run them on Linux.

The Rattle optimizer reserves 9 GiB of virtual address space. Check resident
memory separately while compiling this small input. No proofs run here.
"""
import os
from pathlib import Path
import resource
import subprocess
import sys
import tempfile
import time

compiler = os.getenv('RATTLE', 'rattle')
emulator = os.getenv('RATTLE_QEMU')
prefix = [emulator, '-s', '67108864', '-cpu', 'max'] if emulator else []
original = Path(sys.argv[1]) / 'tests/language/erased_runs/src/main.rt'


def limits():
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    for which, size in ((resource.RLIMIT_STACK, 64 << 20),
                        (resource.RLIMIT_AS, 11 << 30)):
        _, hard = resource.getrlimit(which)
        resource.setrlimit(which, (size if hard < 0 else min(hard, size), hard))


def run(*args):
    peak = 0
    with subprocess.Popen([*prefix, *args], preexec_fn=limits) as child:
        status = Path(f'/proc/{child.pid}/status')
        while child.poll() is None:
            try:
                for line in status.read_text().splitlines():
                    if line.startswith('VmRSS:'):
                        peak = max(peak, int(line.split()[1]))
                        if peak > 192 * 1024:
                            child.kill()
                            raise MemoryError(f'RSS exceeded 192 MiB ({peak} KiB)')
            except ProcessLookupError:
                break
            time.sleep(0.01)
        if child.wait():
            raise subprocess.CalledProcessError(child.returncode, args)
    return peak


with tempfile.TemporaryDirectory() as tmp:
    source = Path(tmp) / 'erased_runs.rt'
    with source.open('wb') as out:
        subprocess.run(['node', '--max-old-space-size=144', 'bin/universal-translator.js',
                        'translate', 'rattle', 'rattle', original, '--all-or-nothing'],
                       stdout=out, check=True)
    for mode, flags in [
        ('baseline', ['--baseline']),
        ('crate', ['-O3', '--no-fallback']),
        ('whole', ['-O3', '--whole-program', '--no-fallback']),
    ]:
        output = Path(tmp) / mode
        peak = run(compiler, 'build', '--unproved', '--threads', '1', '--crate-name',
                   'erased_runs', '--output', output, *flags, f'erased_runs={source}')
        run(output)
        print(mode, 'returned 0, compiler sampled peak RSS (KiB)', peak, flush=True)
