# Repeat a text a given number of times
function repeat(text, count)
    result = ""
    for index in 0:count - 1
        result = "$(result)$(text)"
    end
    return result
end

function main()
    println(repeat("ha", 5))
    println(repeat("*", 3))
end

main()
