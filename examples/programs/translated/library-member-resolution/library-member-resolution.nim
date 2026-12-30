# Universal Translator UTF-16 operation: ut_utf16_length
import std/unicode
proc ut_utf16_length(text: string): int =
    for point in text.runes:
        inc result
        if int(point) > 65535:
            inc result

# Find an absolute value and count the elements of an array and a string.
let signedValue = -4
let items = @[1, 2, 3]
let text = "a😀"
echo abs(signedValue)
echo items.len
echo ut_utf16_length(text)
