# Repeat a text a given number of times
def repeat(text, count):
    result = ""
    for index in range(count):
        result = f"{result}{text}"
    return result

print(repeat("ha", 5))
print(repeat("*", 3))
