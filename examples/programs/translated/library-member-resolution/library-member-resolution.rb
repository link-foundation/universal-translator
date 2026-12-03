# Universal Translator UTF-16 operation: ut_utf16_length
def ut_utf16_length(text)
    text.encode("UTF-16LE").bytesize / 2
end

# Find an absolute value and count the elements of an array and a string.
signed_value = -4
items = [1, 2, 3]
text = "a😀"
puts signed_value.abs()
puts items.length
puts ut_utf16_length(text)
