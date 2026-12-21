"""Recompute generator observations with finite sets and an independent sieve."""

import json
from math import isqrt
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "examples" / "rosetta"


def check(page, lines):
    runs = json.loads((ROOT / f"{page}.json").read_text(encoding="utf-8"))["runs"]
    expected = [{"stdout": "".join(f"{line}\n" for line in lines)}]
    if runs != expected:
        raise ValueError(f"{page}: {runs} != {expected}")
    print(f"{page} matched {len(lines)} output lines")


def display(values):
    return " ".join(map(str, values))


def prime_observations():
    limit = 104730
    sieve = bytearray([1]) * limit
    sieve[:2] = bytes(2)
    for p in range(2, isqrt(limit - 1) + 1):
        if sieve[p]:
            multiples = range(p * p, limit, p)
            sieve[p * p :: p] = bytes(len(multiples))
    primes = [p for p, flag in enumerate(sieve) if flag]
    lines = []
    for size, low, high, start, end, rank in [
        (20, 100, 150, 7700, 8000, 10000),
        (4, 2, 7, 10, 20, 10),
        (1, 8, 10, 4, 4, 5),
    ]:
        lines.extend([
            display(primes[:size]),
            display(p for p in primes if low <= p <= high),
            sum(sieve[start : end + 1]),
            primes[rank - 1],
        ])
    return lines


def differences():
    powers = {n: {i**n for i in range(500)} for n in (2, 3, 4)}
    lines = []
    for m, n, skip, count in [(2, 3, 20, 10), (2, 3, 0, 10), (3, 2, 0, 8), (4, 3, 0, 7)]:
        values = sorted(powers[m] - powers[n])[skip : skip + count]
        if len(values) != count or values[-1] >= 500**n:
            raise ValueError("Insufficient bases for set difference")
        lines.append(display(values))
    return lines


if __name__ == "__main__":
    check(10062, prime_observations())
    check(6296, differences())
