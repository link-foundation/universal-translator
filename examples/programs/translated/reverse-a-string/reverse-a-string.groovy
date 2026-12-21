// Reverse the scalar values in a text

// Universal Translator Unicode scalar operation: ut_scalar_characters
List<String> ut_scalar_characters(String text) {
    List<String> result = []
    int offset = 0
    while (offset < text.length()) {
        int next = text.offsetByCodePoints(offset, 1)
        result.add(text.substring(offset, next))
        offset = next
    }
    return result
}

String input = "a😀é"
String reversed = ""
List<String> characters = ut_scalar_characters(input)
for (scalar in characters) {
    reversed = "${scalar}${reversed}"
}
println(reversed)
