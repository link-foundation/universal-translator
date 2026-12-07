def parity(value: int) -> str:
    if value % 2:
        return "odd"
    return "even"


print(parity(-2147483648))
print(parity(-31))
print(parity(-30))
print(parity(-1))
print(parity(0))
print(parity(1))
print(parity(2))
print(parity(37))
print(parity(46))
print(parity(2147483647))
