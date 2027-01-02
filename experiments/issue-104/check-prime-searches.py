"""Cross-check both searches and prefixes with Python's exact integers."""

import json
import subprocess
import sys
from math import factorial, isqrt
from pathlib import Path
from tempfile import TemporaryDirectory


def prime(n):
    return n > 1 and all(n % d for d in range(2, isqrt(n) + 1))


def factorial_primes():
    n = 1
    while True:
        for sign in (-1, 1):
            candidate = factorial(n) + sign
            if prime(candidate):
                yield f"{n}!{sign:+d}={candidate}"
        n += 1


def super_poulet():
    n = 4
    while True:
        if pow(2, n - 1, n) == 1 and not prime(n):
            if all(pow(2, d, d) == 2 % d for d in range(1, n + 1) if n % d == 0):
                yield str(n)
        n += 1


def check(page, answers, counter, count):
    fixture = json.loads(Path(f"examples/rosetta/{page}.json").read_text())
    source = fixture["sources"]
    output = fixture["runs"][0]["stdout"]
    expected = [next(answers) for _ in range(count)]
    with TemporaryDirectory() as directory:
        binary = Path(directory) / "example"
        subprocess.run(
            ["cc", "-ftrapv", "-x", "c", "-", "-o", binary],
            input=source["c"], text=True, check=True,
        )
        assert subprocess.check_output([binary], text=True) == output
    if page == 14391:
        original = subprocess.check_output([
            "bun", "--smol", "-e",
            "import {searchByCandidate} from './examples/rosetta/integer-search/pseudoprimes.mjs';"
            "console.log(searchByCandidate)",
        ], text=True)
    for limit in [count, count - 3]:
        for language, command, condition in [
            ("python", [sys.executable, "-c"], f"{counter} < {count}"),
            ("javascript", ["bun", "--smol", "-e"], f"{'k' if page == 14391 else 'found'} < {count}"),
        ]:
            code = fixture["source"] if language == "javascript" else source[language]
            assert code.count(condition) == 1
            program = code.replace(condition, condition.replace(str(count), str(limit)))
            result = subprocess.check_output([*command, program], text=True)
            if limit == count:
                assert result == output
            if page == 14387:
                result = subprocess.check_output(
                    ["bun", "--smol", "examples/rosetta/display-text.mjs"],
                    input=result, text=True,
                )
            assert result.splitlines() == expected[:limit]
        if page == 14391:
            slow = original.replace(f"found < {count}", f"found < {limit}")
            assert subprocess.check_output(
                ["bun", "--smol", "-e", slow], text=True,
            ).splitlines() == expected[:limit]
    print(f"{page} passed C -ftrapv and Python/JS exact checks at {count} and {count-3}")


check(14387, factorial_primes(), "count", 10)
check(14391, super_poulet(), "found", 20)
