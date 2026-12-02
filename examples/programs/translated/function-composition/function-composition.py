def square(value):
    return value * value

def add_one(value):
    return value + 1

def compose(outer, inner):
    return lambda value: outer(inner(value))

square_after_add = compose(square, add_one)
add_after_square = compose(add_one, square)
print(square_after_add(4))
print(add_after_square(4))
print(compose(square_after_add, add_after_square)(2))
