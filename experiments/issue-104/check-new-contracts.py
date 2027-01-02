"""Exercise native Python references and compare rendered rows to the tasks."""

import json
import sqlite3
import subprocess
import sys
from fractions import Fraction
from pathlib import Path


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
