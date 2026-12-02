# Check if a text reads the same in both directions

# Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length(text):
    return len(text)

# Universal Translator Unicode scalar operation: ut_scalar_at
def ut_scalar_at(text, index):
    return text[index:index + 1] if index >= 0 else ""

# Universal Translator Unicode scalar operation: ut_scalar_compare
def ut_scalar_compare(left, right):
    return (left > right) - (left < right)

def palindrome(input):
    size = ut_scalar_length(input)
    for index in range(size):
        first = ut_scalar_at(input, index)
        last = ut_scalar_at(input, size - index - 1)
        if ut_scalar_compare(first, last) != 0:
            return "no"
    return "yes"

print(palindrome("😀a😀"))
print(palindrome("😀ab"))
print(palindrome(""))
