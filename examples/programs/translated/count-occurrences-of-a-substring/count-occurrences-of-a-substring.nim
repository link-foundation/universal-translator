# Count non-overlapping occurrences of a substring

# Universal Translator Unicode scalar operation: ut_scalar_length
import std/unicode
proc ut_scalar_length(text: string): int =
    return unicode.runeLen(text)

# Universal Translator Unicode scalar operation: ut_scalar_slice
import std/unicode as ut_scalar_slice_unicode
proc ut_scalar_slice(text: string, first, last: int): string =
    var position = 0
    for scalar in ut_scalar_slice_unicode.runes(text):
        if position >= last: break
        if position >= first: result.add(ut_scalar_slice_unicode.toUTF8(scalar))
        inc position

# Universal Translator Unicode scalar operation: ut_scalar_compare
proc ut_scalar_compare(left, right: string): int =
    if left < right: return -1
    if left > right: return 1
    return 0

proc occurrences(haystack: string, needle: string): int =
    let width = ut_scalar_length(needle)
    if width == 0:
        return 0
    var count = 0
    var index = 0
    let size = ut_scalar_length(haystack)
    while index + width <= size:
        if ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0:
            count += 1
            index += width
        else:
            index += 1
    return count

echo occurrences("😀a😀a😀", "😀a")
echo occurrences("aaaaa", "aa")
echo occurrences("😀", "")
