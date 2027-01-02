"""Greedy Egyptian fractions and extremal proper fractions (page 10075)."""

from math import gcd


def expand(n, d):
    whole, n = divmod(n, d)
    terms = []
    while n:
        q = (d + n - 1) // n
        terms.append(q)
        n, d = n * q - d, d * q
        common = gcd(n, d)
        n, d = n // common, d // common
    return whole, terms


def show(n, d):
    whole, terms = expand(n, d)
    pieces = [f"[{whole}]"] if whole else []
    pieces.extend(f"1/{q}" for q in terms)
    print(f"{n}/{d} =", " + ".join(pieces))


def records(limit):
    longest = largest = 0
    for d in range(2, limit + 1):
        for n in range(1, d):
            # A reduced duplicate has already appeared at a smaller d.
            if gcd(n, d) != 1:
                continue
            _, terms = expand(n, d)
            if len(terms) > longest:
                longest = len(terms)
                most = n, d
            if terms[-1] > largest:
                largest = terms[-1]
                biggest = n, d
    show(*most)
    show(*biggest)


if __name__ == "__main__":
    show(43, 48)
    show(5, 121)
    show(2014, 59)
    records(99)
    records(999)
