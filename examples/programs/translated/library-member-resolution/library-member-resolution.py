# Universal Translator UTF-16 operation: ut_utf16_length
def ut_utf16_length(text):
    return text.encode("utf-16-le", "surrogatepass").__len__() // 2

# Find an absolute value and count the elements of an array and a string.
signed_value = -4
items = [1, 2, 3]
text = "a😀"
print(abs(signed_value))
print(len(items))
print(ut_utf16_length(text))
