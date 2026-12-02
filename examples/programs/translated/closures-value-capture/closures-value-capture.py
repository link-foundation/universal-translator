def make_adder(offset):
    scale = 2
    add = lambda value: value + offset * scale
    return add

add_six = make_adder(3)
add_ten = make_adder(5)
print(add_six(10))
print(add_ten(10))
print(add_six(20))
