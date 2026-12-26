// Universal Translator UTF-16 operation: ut_utf16_length
long ut_utf16_length(String text) {
    return text.length()
}

// Find an absolute value and count the elements of an array and a string.
long signedValue = -4
List<Long> items = [1, 2, 3]
String text = "a😀"
println(Math.abs(signedValue))
println(items.size())
println(ut_utf16_length(text))
