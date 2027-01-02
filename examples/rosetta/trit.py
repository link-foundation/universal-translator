"""Three-valued operators and a short-circuiting check of pending conditions."""

from enum import Enum


class Trit(Enum):
    FALSE = 0
    MAYBE = 1
    TRUE = 2

    def __bool__(self):
        if self is Trit.MAYBE:
            raise ValueError("indeterminate condition")
        return self is Trit.TRUE

    def __invert__(self):
        return Trit(2 - self.value)

    def __and__(self, other):
        return Trit(min(self.value, other.value))

    def __or__(self, other):
        return Trit(max(self.value, other.value))

    def __rshift__(self, other):
        return ~self | other

    def equivalent(self, other):
        return (self >> other) & (other >> self)

    def __xor__(self, other):
        return ~self.equivalent(other)


def all_conditions(checks):
    """Stop at the first failure. Pending checks prevent a definitive success."""
    verdict = Trit.TRUE
    for check in checks:
        verdict &= check()
        if verdict is Trit.FALSE:
            break
    return verdict


if __name__ == "__main__":
    for a in Trit:
        for b in Trit:
            for result in (~a, a & b, a | b, a >> b, a.equivalent(b), a ^ b):
                print(result.value)
