"""Expand the rational approximations on Rosetta Code page 14393 exactly."""

from fractions import Fraction

APPROXIMATIONS = (
    "3.14159265358979",
    "2.71828182845904",
    "1.414213562373095",
    "3.1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679821480865132823066470938446095505822317253594081284811174502841027019385211",
    "2.71828182845904523536028747135266249775724709369995957496696762772407663035354759457138217852516642743",
    "1.4142135623730950488016887242096980785696718753769480731766797379907324784621070388503875343276415727350138462309122970249248360558507372126441214970999358314132226659275055927558",
)


def expand(value):
    """Choose the smallest positive digit whose reciprocal fits."""
    value = Fraction(value)
    if value <= 0:
        raise ValueError("expected a positive rational")
    while value:
        digit = -(-value.denominator // value.numerator)
        yield digit
        value = digit * value - 1


def recover(digits):
    """Invert the recurrence, starting with the final zero remainder."""
    result = Fraction()
    for digit in reversed(digits):
        if not isinstance(digit, int) or digit < 1:
            raise ValueError("expected a positive integer digit")
        result = (1 + result) / digit
    return result


if __name__ == "__main__":
    for decimal in APPROXIMATIONS:
        digits = list(expand(decimal))
        original = recover(digits)
        assert original == Fraction(decimal)
        assert digits == sorted(digits)
        print(decimal, "=", original)
        print(len(digits), "digits", digits[:30])
