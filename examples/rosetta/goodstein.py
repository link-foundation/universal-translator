"""Goodstein numbers with both index conventions from Rosetta Code page 20290."""

from itertools import islice


def bump(number, base):
    """Rewrite the hereditary base representation, including every exponent."""
    if number < base:
        return number
    total = 0
    exponent = 0
    while number:
        number, digit = divmod(number, base)
        if digit:
            total += digit * (base + 1) ** bump(exponent, base)
        exponent += 1
    return total


def goodstein(start):
    """Begin at the base-two input, as in OEIS A266201. Stop changing at zero."""
    if not isinstance(start, int) or start < 0:
        raise ValueError("expected a nonnegative integer")
    base = 2
    while True:
        yield start
        if start:
            start = bump(start, base) - 1
        base += 1


def with_initial_zero(start):
    """The task text also places an extra zero before the input."""
    yield 0
    yield from goodstein(start)


if __name__ == "__main__":
    for terms in [goodstein, with_initial_zero]:
        for n in range(8):
            print(*islice(terms(n), 10))
        for n in range(17):
            print(next(islice(terms(n), n, n + 1)))
