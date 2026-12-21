# Check if a text reads the same in both directions

# Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text)
    return length(text)
end

# Universal Translator Unicode scalar operation: ut_scalar_at
function ut_scalar_at(text, index)
    position = 0
    for scalar in text
        if position == index
            return string(scalar)
        end
        position += 1
    end
    return ""
end

# Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare(left, right)
    return left < right ? -1 : left > right ? 1 : 0
end

function palindrome(input)
    size = ut_scalar_length(input)
    for index in 0:size - 1
        first = ut_scalar_at(input, index)
        last = ut_scalar_at(input, size - index - 1)
        if ut_scalar_compare(first, last) != 0
            return "no"
        end
    end
    return "yes"
end

function main()
    println(palindrome("😀a😀"))
    println(palindrome("😀ab"))
    println(palindrome(""))
end

main()
