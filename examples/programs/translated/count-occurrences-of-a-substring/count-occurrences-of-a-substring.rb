# Count non-overlapping occurrences of a substring

# Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length(text)
    text.length
end

# Universal Translator Unicode scalar operation: ut_scalar_slice
def ut_scalar_slice(text, start, finish)
    text[([start, 0].max)...([finish, 0].max)] || ""
end

# Universal Translator Unicode scalar operation: ut_scalar_compare
def ut_scalar_compare(left, right)
    left <=> right
end

def occurrences(haystack, needle)
    width = ut_scalar_length(needle)
    if width == 0
        return 0
    end
    count = 0
    index = 0
    size = ut_scalar_length(haystack)
    while index + width <= size
        if ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0
            count += 1
            index += width
        else
            index += 1
        end
    end
    return count
end

puts occurrences("😀a😀a😀", "😀a")
puts occurrences("aaaaa", "aa")
puts occurrences("😀", "")
