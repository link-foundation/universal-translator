# Count the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length(text):
    return len(text)

input = "a😀é"
print(ut_scalar_length(input))
print(ut_scalar_length(""))
