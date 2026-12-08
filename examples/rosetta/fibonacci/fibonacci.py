def advance(remaining, first, second):
    if remaining == 0:
        return first
    return advance(remaining - 1, second, first + second)


def fibonacci(index):
    return advance(index, 0, 1)


print(fibonacci(0))
print(fibonacci(1))
print(fibonacci(2))
print(fibonacci(7))
print(fibonacci(12))
print(fibonacci(20))
print(fibonacci(40))
