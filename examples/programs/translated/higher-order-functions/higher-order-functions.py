def double(value):
    return value * 2

def apply_twice(callback, value):
    return callback(callback(value))

operation = double
print(apply_twice(operation, 7))
print(apply_twice(lambda value: value + 3, 7))
