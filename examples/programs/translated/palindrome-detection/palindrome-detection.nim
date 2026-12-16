# Check if a text reads the same in both directions

# Universal Translator Unicode scalar operation: ut_scalar_length
import std/unicode
proc ut_scalar_length(text: string): int =
    return unicode.runeLen(text)

# Universal Translator Unicode scalar operation: ut_scalar_at
import std/unicode as ut_scalar_at_unicode
proc ut_scalar_at(text: string, index: int): string =
    var position = 0
    for scalar in ut_scalar_at_unicode.runes(text):
        if position == index:
            return ut_scalar_at_unicode.toUTF8(scalar)
        inc position
    return ""

# Universal Translator Unicode scalar operation: ut_scalar_compare
proc ut_scalar_compare(left, right: string): int =
    if left < right: return -1
    if left > right: return 1
    return 0

proc palindrome(input: string): string =
    let size = ut_scalar_length(input)
    for index in 0 ..< size:
        let first = ut_scalar_at(input, index)
        let last = ut_scalar_at(input, size - index - 1)
        if ut_scalar_compare(first, last) != 0:
            return "no"
    return "yes"

echo palindrome("😀a😀")
echo palindrome("😀ab")
echo palindrome("")
