# Check if a text reads the same in both directions

# Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length(text)
    text.length
end

# Universal Translator Unicode scalar operation: ut_scalar_at
def ut_scalar_at(text, index)
    index < 0 ? "" : (text[index] || "")
end

# Universal Translator Unicode scalar operation: ut_scalar_compare
def ut_scalar_compare(left, right)
    left <=> right
end

def palindrome(input)
    size = ut_scalar_length(input)
    for index in 0...size
        first = ut_scalar_at(input, index)
        last = ut_scalar_at(input, size - index - 1)
        if ut_scalar_compare(first, last) != 0
            return "no"
        end
    end
    return "yes"
end

print(palindrome("😀a😀"), "\n")
print(palindrome("😀ab"), "\n")
print(palindrome(""), "\n")
