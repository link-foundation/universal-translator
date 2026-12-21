def sum_base_digits(number, radix):
    total = 0
    while number != 0:
        total += number % radix
        number = number // radix
    return total

print(sum_base_digits(1, 10))
print(sum_base_digits(1234, 10))
print(sum_base_digits(254, 16))
print(sum_base_digits(3854, 16))
print(sum_base_digits(0, 7))
print(sum_base_digits(2147483647, 2))
print(sum_base_digits(46655, 36))
