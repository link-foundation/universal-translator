# Reverse the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_characters
def ut_scalar_characters(text)
    text.chars
end

input = "a😀é"
reversed = ""
characters = ut_scalar_characters(input)
for scalar in characters
    reversed = "#{scalar}#{reversed}"
end
print(reversed, "\n")
