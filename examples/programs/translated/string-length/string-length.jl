# Count the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_length
function ut_scalar_length(text)
    return length(text)
end

function main()
    input = "a😀é"
    println(ut_scalar_length(input))
    println(ut_scalar_length(""))
end

main()
