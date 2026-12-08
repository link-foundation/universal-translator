machineRangeCursor2 = 42
print(machineRangeCursor2)
for term in range(7, -1, -2):
    term = term + 10
    print(term)
for start in range(-4, 2, 3):
    for offset in range(0, 2, 1):
        print(start + offset)
for empty in range(0, 3, -1):
    print(empty)
for upper in range(9007199254740990, 9007199254740991, 9007199254740991):
    print(upper)
for lower in range(-9007199254740990, -9007199254740991, -9007199254740991):
    print(lower)
