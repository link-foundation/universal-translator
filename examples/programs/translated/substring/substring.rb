# Extract a range by scalar position

# Universal Translator Unicode scalar operation: ut_scalar_slice
def ut_scalar_slice(text, start, finish)
    text[([start, 0].max)...([finish, 0].max)] || ""
end

input = "a😀éz"
print(ut_scalar_slice(input, 1, 4), "\n")
print(ut_scalar_slice(input, -2, 2), "\n")
print(ut_scalar_slice(input, 4, 2), "\n")
