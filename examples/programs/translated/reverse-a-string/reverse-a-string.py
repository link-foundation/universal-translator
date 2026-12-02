# Reverse the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_characters
def ut_scalar_characters(text):
    return list(text)

input = "a😀é"
reversed = ""
for scalar in ut_scalar_characters(input):
    reversed = f"{scalar}{reversed}"
print(reversed)
