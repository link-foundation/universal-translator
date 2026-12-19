# Count the scalar values in a text

# Universal Translator Unicode scalar operation: ut_scalar_length
import std/unicode
proc ut_scalar_length(text: string): int =
    return unicode.runeLen(text)

let input = "a😀é"
echo ut_scalar_length(input)
echo ut_scalar_length("")
