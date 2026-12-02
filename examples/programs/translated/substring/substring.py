# Extract a range by scalar position

# Universal Translator Unicode scalar operation: ut_scalar_slice
def ut_scalar_slice(text, start, end):
    return text[max(0, start):max(0, end)]

input = "a😀éz"
print(ut_scalar_slice(input, 1, 4))
print(ut_scalar_slice(input, -2, 2))
print(ut_scalar_slice(input, 4, 2))
