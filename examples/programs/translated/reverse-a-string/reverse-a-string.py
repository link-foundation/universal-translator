# Reverse the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_characters
def ut_scalar_characters(text):
    return list(text)

input = "a😀é"
reversed = ""
characters = ut_scalar_characters(input)
for scalar in characters:
    reversed = f"{scalar}{reversed}"
print(reversed)
