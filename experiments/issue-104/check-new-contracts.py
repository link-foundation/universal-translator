"""Exercise native Python references and compare rendered rows to the tasks."""

import json
import sqlite3
import subprocess
import sys
from fractions import Fraction
from itertools import product
from pathlib import Path
from tempfile import TemporaryDirectory


def run(program):
    return subprocess.check_output([sys.executable, "-c", program], text=True)


def display(output):
    return subprocess.check_output(
        ["bun", "examples/rosetta/display-text.mjs"], input=output, text=True
    )


def check(page):
    fixture = json.loads(Path(f"examples/rosetta/{page}.json").read_text())
    program = fixture["sources"]["python"]
    output = run(program)
    assert output == fixture["runs"][0]["stdout"]
    with sqlite3.connect(":memory:") as connection:
        result = connection.execute(fixture["sources"]["sql"])
        assert "".join(f"{value}\n" for (value,) in result) == output
    if page == 7978:
        triples = []
        for count in range(1, 30):
            total = int("012345679" * count) * 81 + 1
            exponent = 72 - 9 * count
            places = 0
            while total % 10 == 0:
                places += 1
                total //= 10
            triples.extend([total, exponent + places, places])
        assert list(map(int, output.split())) == triples
        assert run(program.replace("digit * 81", "digit * 80")) != output
    if page == 21760:
        card = display(output).splitlines()
        assert len(card) == 12 and all(len(row) == 80 for row in card)
        decode = {"": " ", "12,5,8": "(", "11,5,8": ")", "7,8": '"', "12,3,8": "."}
        for zones, letters in [
            ("12", "ABCDEFGHI"), ("11", "JKLMNOPQR"), ("0", "STUVWXYZ"),
            ("12,0", "abcdefghi"), ("12,11", "jklmnopqr"), ("11,0", "stuvwxyz"),
        ]:
            for digit, ch in enumerate(letters, 10 - len(letters)):
                decode[f"{zones},{digit}"] = ch
        decoded = ""
        for column in zip(*card):
            key = ",".join(str(n) for n, ch in zip([12, 11, *range(10)], column) if ch == "#")
            decoded += decode[key]
        assert decoded == 'console.log("Hello World")'.ljust(80)
    if page == 12109:
        ruler = b"Line 1...1" + b"".join(b"." * 9 + bytes([digit]) for digit in b"2345678")
        short = [f"Line {i}".encode().ljust(80) if i != 5 else b" " * 80 for i in range(2, 8)]
        records = [
            ruler, *short, b"     Indented line 8".ljust(80, b"."),
            b"Line 9" + b"RT MARGIN".rjust(74), bytes([0, 10, 255]).ljust(79) + bytes([128]),
        ]
        result = bytes(map(int, output.split()))
        assert len(result) == 800
        for i, record in enumerate(records):
            assert result[i * 80:(i + 1) * 80][::-1] == record
    if page == 11308:
        words = "now he is gone she said he is gone for good".split()
        lines = display(output).splitlines()
        assert lines[1] == "gone she said he is gone she said"
        for seed in (2, 17):
            modified = program.replace("width <= 5", "width <= 10").replace("seed = 2", f"seed = {seed}")
            generated = display(run(modified)).splitlines()
            assert len(generated) == 10
            for width, line in enumerate(generated, 1):
                transitions = {}
                for i in range(len(words) - width):
                    prefix = tuple(words[i:i + width])
                    transitions.setdefault(prefix, []).append(words[i + width])
                state = seed * 48271 % 32749
                start = state % (len(words) - width)
                result = words[start:start + width]
                while len(result) < (8 if width == 2 else 14):
                    options = transitions.get(tuple(result[-width:]))
                    if not options:
                        break
                    state = state * 48271 % 32749
                    result.append(options[state % len(options)])
                assert line.split() == result
    if page == 8217:
        positions = []
        for base, width in ((42, 32), (1302, 64)):
            word = 1
            while word.bit_length() <= width:
                positions.extend([(word & -word).bit_length() - 1, word.bit_length() - 1])
                word *= base
        assert list(map(int, output.splitlines())) == positions
    if page == 10218:
        assert subprocess.check_output(
            [sys.executable, "examples/rosetta/integerness.py"], text=True
        ) == output
    if page == 7687:
        assert subprocess.check_output(
            [sys.executable, "examples/rosetta/trit.py"], text=True
        ) == output
        sys.path.insert(0, "examples/rosetta")
        from trit import Trit, all_conditions
        assert all_conditions([lambda: Trit.TRUE, lambda: Trit.MAYBE]) is Trit.MAYBE
        assert all_conditions([lambda: Trit.MAYBE, lambda: Trit.FALSE, lambda: 1 / 0]) is Trit.FALSE
        assert all_conditions([lambda: Trit.TRUE]) is Trit.TRUE
        try:
            bool(Trit.MAYBE)
        except ValueError:
            pass
        else:
            raise AssertionError("an uncertain check became definitive")
    if page in (18580, 18638, 13648, 8217, 10218, 7687):
        with TemporaryDirectory() as work:
            binary = str(Path(work) / "search")
            subprocess.run(
                ["cc", "-std=c99", "-ftrapv", "-x", "c", "-", "-o", binary],
                input=fixture["sources"]["c"], text=True, check=True,
            )
            assert subprocess.check_output([binary], text=True) == output
        print(f"Page {page} passed native C with signed overflow trapping")
    if page in (18580, 18638, 13648):
        # A sieve supplies every possible prime divisor for positive i32.
        sieve = bytearray([1]) * 46341
        for divisor in range(2, 216):
            if sieve[divisor]:
                for multiple in range(divisor**2, len(sieve), divisor):
                    sieve[multiple] = 0
        primes = [p for p in range(2, len(sieve)) if sieve[p]]

        def is_prime(n):
            assert 0 <= n < 2**31
            return n > 1 and all(n == p or n % p for p in primes)

        if page == 13648:
            # Inspect every residue, including all non-solutions.
            residues = {p: pow(2, p - 1, p * p) for p in primes if p < 5000}
            instrumented = program.split("        if high == 0:")[0] + (
                "        print(candidate, high * candidate + low)\n"
                "    candidate = candidate + 1\n"
            )
            pairs = [tuple(map(int, line.split())) for line in run(instrumented).splitlines()]
            assert pairs == list(residues.items())
            assert list(map(int, output.split())) == [p for p, r in residues.items() if r == 1]
            print(f"Page {page} checked all {len(pairs)} prime residues")
        if page == 18580:
            expected = []
            a, b = 0, 1
            while len(expected) < 10:
                n = int(str(b)[::-1])
                if is_prime(n):
                    expected.append(n)
                a, b = b, a + b
            reduced = program.replace("count < 10", "count < 8")
        if page == 18638:
            expected = []
            for width in range(1, 11):
                # Lexicographic order equals numeric order at fixed width.
                for digits in product("12", repeat=width):
                    n = int("".join(digits))
                    if is_prime(n):
                        expected.append(n)
                        break
            reduced = program.replace("width <= 10", "width <= 8")
        if page in (18580, 18638):
            assert len(expected) == 10
            assert list(map(int, output.split())) == expected
            assert list(map(int, run(reduced).split())) == expected[:8]
    if page == 8178:
        # Published number of 17-node quartic trees.
        assert output == "24894\n"
    if page == 13784:
        values = [None if n == "-1000000" else Fraction(int(n), 1000) for n in output.split()]
        assert values == [0, Fraction(-1, 1000), None, Fraction(3, 2), Fraction(-1, 2), 35, 13, 13]
    if page == 961:
        # Cayley-Hamilton gives a scalar recurrence for each matrix entry.
        expected = []
        for matrix, n in [([2, 1, 1, 1], k) for k in (0, 1, 5)] + [([1, 2, 3, 1], 3)]:
            a, b, c, d = matrix
            trace = a + d
            det = a * d - b * c
            last, current = [1, 0, 0, 1], matrix
            for _ in range(n):
                last, current = current, [
                    trace * x - det * y for x, y in zip(current, last)
                ]
            expected.extend(last)
        assert list(map(int, output.split())) == expected
    if page == 9983:
        # The two nonzero weights multiply gradients x and zero.
        x = Fraction(7, 50)
        fade = 6 * x**5 - 15 * x**4 + 10 * x**3
        measured = Fraction(display(output).strip())
        assert measured == x * (1 - fade)
        assert abs(float(measured) - 0.13691995878400012) < 1e-15
    if page == 20200:
        # Published canonical dump of the BOM-prefixed UTF-16LE sample.
        published = """\
00000000  ff fe 52 00 6f 00 73 00  65 00 74 00 74 00 61 00  |..R.o.s.e.t.t.a.|
00000010  20 00 43 00 6f 00 64 00  65 00 20 00 69 00 73 00  | .C.o.d.e. .i.s.|
00000020  20 00 61 00 20 00 70 00  72 00 6f 00 67 00 72 00  | .a. .p.r.o.g.r.|
00000030  61 00 6d 00 6d 00 69 00  6e 00 67 00 20 00 63 00  |a.m.m.i.n.g. .c.|
00000040  68 00 72 00 65 00 73 00  74 00 6f 00 6d 00 61 00  |h.r.e.s.t.o.m.a.|
00000050  74 00 68 00 79 00 20 00  73 00 69 00 74 00 65 00  |t.h.y. .s.i.t.e.|
00000060  20 00 3d d8 00 de 2e 00                           | .=.....|
00000068
"""
        full = display(output)
        assert full.startswith(published)
        partial = full[len(published):].splitlines()
        assert partial == [
            "00000003  00 6f 00 73 00 65 00 74  00 74                    |.o.s.e.t.t|",
            "0000000d",
        ]
    if page == 9886:
        assert run(program.replace("limit = 12", "limit = 2")) == "8\n60\n450\n"
        values = list(map(int, output.split()))
        for i, value in enumerate(values):
            next_value = next(
                (value * a // b for a, b in [(15, 2), (7, 5)] if value * a % b == 0),
                None,
            )
            assert next_value == (values + [None])[i + 1]
    if page == 2006:
        for n, result in zip(
            [3, 17, 25, 97, 341, 561, 1105, 1729, 2047, 8191],
            output.split(),
            strict=True,
        ):
            assert int(result) == all(n % k for k in range(2, n))
    if page == 10011:
        numbers = [*range(26), *range(250, 266), *range(1000, 1026)]
        for number, word in zip(numbers, display(output).splitlines(), strict=True):
            last = number % 100
            suffix = "th" if 10 <= last < 20 else {1: "st", 2: "nd", 3: "rd"}.get(last % 10, "th")
            assert word == f"{number}'{suffix}"
    if page == 18902:
        colors = [196, 208, 226, 46, 21, 54, 93]
        expected = "".join(f"\x1b[38;5;{c}m{s}" for c, s in zip(colors, "RAINBOW"))
        assert display(output) == expected + "\x1b[0m\n"
    print(f"Page {page} passed native Python, SQLite and output checks")


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        check(int(arg))
