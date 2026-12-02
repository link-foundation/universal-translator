# Extract a range by scalar position

# Universal Translator Unicode scalar operation: ut_scalar_slice
def ut_scalar_slice(text, start, finish)
    text[([start, 0].max)...([finish, 0].max)] || ""
end

input = "a😀éz"
puts ut_scalar_slice(input, 1, 4)
puts ut_scalar_slice(input, -2, 2)
puts ut_scalar_slice(input, 4, 2)
