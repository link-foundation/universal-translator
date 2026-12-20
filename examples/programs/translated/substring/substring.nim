# Extract a range by scalar position

# Universal Translator Unicode scalar operation: ut_scalar_slice
import std/unicode as ut_scalar_slice_unicode
proc ut_scalar_slice(text: string, first, last: int): string =
    var position = 0
    for scalar in ut_scalar_slice_unicode.runes(text):
        if position >= last: break
        if position >= first: result.add(ut_scalar_slice_unicode.toUTF8(scalar))
        inc position

let input = "a😀éz"
echo ut_scalar_slice(input, 1, 4)
echo ut_scalar_slice(input, -2, 2)
echo ut_scalar_slice(input, 4, 2)
