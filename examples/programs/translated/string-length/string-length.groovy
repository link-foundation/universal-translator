// Count the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_length
long ut_scalar_length(String text) {
    return text.codePointCount(0, text.length())
}

String input = "a😀é"
println(ut_scalar_length(input))
println(ut_scalar_length(""))
