"""Exercise native Python references and compare rendered rows to the tasks."""

import json
import subprocess
import sys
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
    print(f"Page {page} passed native Python and output checks")


if __name__ == "__main__":
    for arg in sys.argv[1:]:
        check(int(arg))
