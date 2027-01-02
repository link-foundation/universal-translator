"""Integer exponents for integer and floating bases, with the same operator."""


def power(base, exponent):
    if not isinstance(exponent, int):
        raise TypeError("integer exponent required")
    if exponent < 0:
        return 1 / power(base, -exponent)
    result = 1.0 if isinstance(base, float) else 1
    while exponent:
        if exponent % 2:
            result *= base
        exponent //= 2
        if exponent:
            base *= base
    return result


class Base:
    def __init__(self, value):
        self.value = value

    def __pow__(self, exponent):
        return power(self.value, exponent)


if __name__ == "__main__":
    for x in (0, -2, 7, -0.5, 1.5):
        for n in range(-3 if x else 0, 6):
            assert power(x, n) == Base(x) ** n == x ** n
    print(power(7, 0))
    print(Base(5) ** 3)
    print(*(Base(1.5) ** 5).as_integer_ratio(), sep="\n")
