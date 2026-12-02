# Reverse the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_characters
def ut_scalar_characters(text)
    text.chars
end

input = "a😀é"
reversed = ""
for scalar in ut_scalar_characters(input)
    reversed = "#{scalar}#{reversed}"
end
puts reversed
