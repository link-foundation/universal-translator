from random import randrange


def multiply(squares, a, b):
    if b > a:
        return squares[b + a] - squares[b - a]
    return squares[a + b] - squares[a - b]


values = [0] * 511
increment = 0
for position in range(1, 511):
    if position % 2 == 0:
        increment += 1
    values[position] = values[position - 1] + increment

for sample in range(10):
    x = randrange(256)
    y = randrange(256)
    result = multiply(values, x, y)
    expected = x * y
    print(f"{x} {y} {result} {expected}")
