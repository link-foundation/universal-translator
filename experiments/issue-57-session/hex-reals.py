"""Check both Go hex literal readers against Python float.fromhex."""

from pathlib import Path
from random import Random
from struct import pack
from subprocess import run
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[2]
JS = """
import { goHexReal } from './js/src/formal/lexer/hex-real.js';
import { readFileSync } from 'node:fs';
for (const line of readFileSync(0,'utf8').trim().split('\\n')) {
    try {
        const {length, decimal} = goHexReal(line,1);
        if (length !== line.length) throw Error(line);
        const buf=Buffer.alloc(8);
        buf.writeDoubleBE(Number(decimal));
        console.log(buf.toString('hex'));
    } catch {
        console.log('overflow');
    }
}
"""
RUST = r"""
#[path = "rust/src/formal/lexer/hex_real.rs"]
mod hex_real;
fn main() {
    for line in std::io::stdin().lines() {
        let line = line.unwrap();
        let data = line[2..].chars().collect::<Vec<_>>();
        if let Some((length, number)) = hex_real::go_hex_real(&data) {
            assert_eq!(length, data.len());
            println!("{:016x}", number.to_bits());
        } else {
            println!("overflow");
        }
    }
}
"""


def corpus():
    random = Random(6131)
    for p in [-2000, -1076, -1075, -1074, -1023, -1022, -10, 0, 100, 1023, 1024]:
        for digits in [
            "0", "1", "1.00000000000008", "1.00000000000008000001",
            "1.00000000000018", "1.fffffffffffff", "1.fffffffffffff8",
            "1.fffffffffffffffff", "0000.0000f", ".8",
        ]:
            yield f"0x{digits}p{p}"
    for _ in range(512):
        digits = f"{random.getrandbits(random.randrange(1, 200)):x}"
        index = random.randint(0, len(digits))
        yield f"0x{digits[:index]}.{digits[index:]}p{random.randint(-1220, 1060)}"


def expected(line):
    try:
        return pack(">d", float.fromhex(line)).hex()
    except OverflowError:
        return "overflow"


def check(command):
    lines = list(corpus())
    output = run(command, input="\n".join(lines) + "\n", text=True,
                 capture_output=True, check=True, cwd=ROOT)
    for line, actual in zip(lines, output.stdout.splitlines(), strict=True):
        if actual != expected(line):
            raise ValueError(f"{line}: {actual} instead of {expected(line)}")
    print(f"{Path(command[0]).name} matched {len(lines)} binary64 encodings or overflow results")


if __name__ == "__main__":
    check(["node", "--input-type=module", "-e", JS])
    with TemporaryDirectory() as work:
        decoder = Path(work) / "rust-hex-real"
        run(["rustc", "--edition=2024", "-Cdebuginfo=0", "-Ccodegen-units=1",
             "-o", decoder, "-"], text=True, input=RUST, check=True, cwd=ROOT)
        check([decoder])
