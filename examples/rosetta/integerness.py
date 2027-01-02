"""Test integerness without converting large values to machine integers."""

from decimal import Decimal
from fractions import Fraction
from math import isfinite


def integral(value, tolerance=0):
    """Compare the exact stored value with its nearest integer.

    For complex inputs the distance includes the imaginary component.
    Decimal and float represent their stored values, including rounding
    that may have occurred before the call.
    """
    threshold = Fraction(tolerance)
    if threshold < 0:
        raise ValueError("expected nonnegative tolerance")
    if isinstance(value, complex):
        if not (isfinite(value.real) and isfinite(value.imag)):
            return False
        imaginary = Fraction(value.imag)
        value = value.real
    else:
        imaginary = 0
    if isinstance(value, Decimal) and not value.is_finite():
        return False
    if isinstance(value, float) and not isfinite(value):
        return False
    real = Fraction(value)
    return (real - round(real)) ** 2 + imaginary**2 <= threshold**2


if __name__ == "__main__":
    for sample in (
        Decimal("25.000000"), Decimal("24.999999"), Decimal("25.000100"),
        -2.1e120, -5e-2, float("nan"), float("inf"), 5 + 0j, 5 - 5j,
        Fraction(8, 4), Fraction(3, 7), Fraction(100001, 100000), 0,
    ):
        print(int(integral(sample)))
        print(int(integral(sample, Decimal("0.00001"))))
