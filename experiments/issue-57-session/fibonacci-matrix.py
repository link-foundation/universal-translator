"""Bound leading digits using interval arithmetic, check the tail by doubling."""

from json import loads
from pathlib import Path


def product(left, right, ceiling):
    # All coefficients are nonnegative, so entrywise rounding is monotone.
    a, e = left
    b, f = right
    values = [sum(a[i + k] * b[j + 2*k] for k in range(2))
              for i in (0, 2) for j in (0, 1)]
    shift = max(len(str(max(values))) - 80, 0)
    unit = 10**shift
    bias = unit - 1 if ceiling else 0
    return [(v + bias) // unit for v in values], e + f + shift


def bound(n, ceiling):
    result = [1, 0, 0, 1], 0
    power = [1, 1, 1, 0], 0
    while n:
        if n % 2:
            result = product(result, power, ceiling)
        power = product(power, power, ceiling)
        n //= 2
    digits = str(result[0][1])
    return len(digits) + result[1], digits[:20]


def pair(n):
    if not n:
        return 0, 1
    a, b = pair(n // 2)
    c = a * (2*b - a)
    d = a*a + b*b
    x, y = (d, c + d) if n % 2 else (c, d)
    return x % 10**20, y % 10**20


def display(n):
    size, head = bound(n, False)
    assert (size, head) == bound(n, True)
    tail = pair(n)[0]
    if size <= 20:
        assert head == str(tail)
        return head
    return f"{head} {tail:020d}"


indices = [10**k for k in range(1, 8)] + [2**k for k in (16, 32, 64)]
answers = [display(n) for n in indices]
for index, text in zip(indices, answers):
    print(index, text)
path = Path(__file__).resolve().parents[2] / "examples/rosetta/12717.json"
if path.exists():
    assert loads(path.read_text())["runs"] == [{"stdout": "\n".join(answers) + "\n"}]
