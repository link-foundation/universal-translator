# Count the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length(text)
    text.length
end

input = "a😀é"
puts ut_scalar_length(input)
puts ut_scalar_length("")
