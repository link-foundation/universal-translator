// Universal Translator UTF-16 operation: ut_utf16_length
func ut_utf16_length(_ text: String) -> Int {
    return text.utf16.count
}

// Find an absolute value and count the elements of an array and a string.
let signedValue = -4
let items = [1, 2, 3]
let text = "a😀"
print(abs(signedValue))
print(items.count)
print(ut_utf16_length(text))
