def apply_to_each(callback):
    values = [1, 2, 3]
    for value in values:
        print(callback(value))

apply_to_each(lambda value: value * 3)
