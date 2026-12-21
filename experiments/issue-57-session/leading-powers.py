"""Independently rank powers of two by two sums of integer floors."""

from decimal import Decimal, getcontext
from json import loads
from pathlib import Path

getcontext().prec = 70
scale = 10**50
step = Decimal(2).log10()


def floor_sum(count, modulus, slope, offset):
    """Sum floor((slope*i + offset)/modulus) for 0 <= i < count."""
    total = 0
    while True:
        units, slope = divmod(slope, modulus)
        total += units * count * (count - 1) // 2
        units, offset = divmod(offset, modulus)
        total += units * count
        count, offset = divmod(count * slope + offset, modulus)
        if count == 0:
            return total
        slope, modulus = modulus, slope


def rank(prefix, end):
    # The difference counts exactly the j in [0,end] with the fractional
    # part of j*log10(2) between these two bounds. Bracket every logarithm
    # by its neighbouring integer grid points and require identical sums.
    slope = int(step * scale)
    sums = []
    for value in (prefix, prefix + 1):
        bound = int(Decimal(value).log10() % 1 * scale)
        minimum = floor_sum(end + 1, scale, slope, -bound - 1)
        maximum = floor_sum(end + 1, scale, slope + 1, -bound)
        assert maximum == minimum
        sums.append(minimum)
    return sums[0] - sums[1]


def find(prefix, target):
    lo, hi = 0, 1
    while rank(prefix, hi) < target:
        lo, hi = hi, 2 * hi
    while hi - lo > 1:
        mid = (hi + lo) // 2
        if rank(prefix, mid) < target:
            lo = mid
        else:
            hi = mid
    assert rank(prefix, lo) == target - 1
    assert rank(prefix, hi) == target
    return hi


def check_gaps(prefix, bound):
    left, right = (Decimal(k).log10() % 1 for k in (prefix, prefix + 1))
    unit = 10**15
    print(prefix, "bounds", round(left * unit), round(right * unit))
    shifts = []
    for i in range(1, bound + 1):
        shift = step * i - round(step * i)
        # Skip shifts that only revisit a subset of a previous overlap.
        if any(shift * d > 0 and abs(shift) >= abs(d) for _, d in shifts):
            continue
        if abs(shift) < right - left:
            shifts.append((i, shift))
    assert len(shifts) == 3
    # The first two shifts return the outer parts of the interval.
    # Their sum returns the middle. Neither interval can meet an earlier
    # shift outside those subsets because all other shifts exceed its width.
    (_, a), (_, b), (_, c) = shifts
    assert 0 < a < right - left and left - right < b < 0
    assert a - b > right - left
    assert abs(c - (a + b)) < Decimal("1e-60")
    print("first overlapping shifts", [(i, round(d * unit)) for i, d in shifts])


check_gaps(12, 83)
check_gaps(123, 485)
targets = [(12, 1), (12, 2), (12, 3), (12, 4), (12, 5),
           (123, 1), (123, 2), (123, 3), (123, 45), (123, 12345), (123, 678910)]
answers = []
for digits, index in targets:
    result = find(digits, index)
    print(digits, index, result)
    answers.append(str(result))
path = Path(__file__).resolve().parents[2] / "examples/rosetta/12699.json"
if path.exists():
    case = loads(path.read_text())
    assert case["runs"] == [{"stdout": "\n".join(answers) + "\n"}]

