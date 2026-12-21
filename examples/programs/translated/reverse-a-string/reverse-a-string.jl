# Reverse the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_characters
function ut_scalar_characters(text)
    return [string(scalar) for scalar in text]
end

function main()
    input = "a😀é"
    reversed = ""
    characters = ut_scalar_characters(input)
    for scalar in characters
        reversed = "$(scalar)$(reversed)"
    end
    println(reversed)
end

main()
