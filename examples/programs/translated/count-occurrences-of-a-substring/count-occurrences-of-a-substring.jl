# Count non-overlapping occurrences of a substring

# Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text)
    return length(text)
end

# Universal Translator Unicode scalar operation: ut_scalar_slice
function ut_scalar_slice(text, first, last)
    position = 0
    part = IOBuffer()
    for scalar in text
        if position >= last
            break
        end
        if position >= first
            print(part, scalar)
        end
        position += 1
    end
    return String(take!(part))
end

# Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare(left, right)
    return left < right ? -1 : left > right ? 1 : 0
end

function occurrences(haystack, needle)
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

function main()
    println(occurrences("😀a😀a😀", "😀a"))
    println(occurrences("aaaaa", "aa"))
    println(occurrences("😀", ""))
end

main()
