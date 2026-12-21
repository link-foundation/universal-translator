# Extract a range by scalar position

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

function main()
    input = "a😀éz"
    println(ut_scalar_slice(input, 1, 4))
    println(ut_scalar_slice(input, -2, 2))
    println(ut_scalar_slice(input, 4, 2))
end

main()
