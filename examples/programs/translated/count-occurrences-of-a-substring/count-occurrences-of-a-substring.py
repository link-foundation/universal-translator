# Count non-overlapping occurrences of a substring

# Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length(text):
    return len(text)

# Universal Translator Unicode scalar operation: ut_scalar_slice
def ut_scalar_slice(text, start, end):
    return text[max(0, start):max(0, end)]

# Universal Translator Unicode scalar operation: ut_scalar_compare
def ut_scalar_compare(left, right):
    return (left > right) - (left < right)

def occurrences(haystack, needle):
    width = ut_scalar_length(needle)
    if width == 0:
        return 0
    count = 0
    index = 0
    size = ut_scalar_length(haystack)
    while index + width <= size:
        if ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0:
            count += 1
            index += width
        else:
            index += 1
    return count

print(occurrences("😀a😀a😀", "😀a"))
print(occurrences("aaaaa", "aa"))
print(occurrences("😀", ""))
