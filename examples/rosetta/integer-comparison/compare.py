from common_library import read_line


def decimal(line: str) -> int:
    digits = "0123456789"
    value = 0
    for index in range(len(line)):
        character = line[index]
        for digit in range(10):
            if character == digits[digit]:
                value = 10 * value + digit
    if line[0] == "-":
        return -value
    return value


left = decimal(read_line())
right = decimal(read_line())
if left == right:
    print("equal")
if left > right:
    print("greater")
if left < right:
    print("less")
