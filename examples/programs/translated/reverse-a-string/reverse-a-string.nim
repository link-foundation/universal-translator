# Reverse the scalar values in a text

import std/strformat

# Universal Translator Unicode scalar operation: ut_scalar_characters
import std/unicode as ut_scalar_characters_unicode
proc ut_scalar_characters(text: string): seq[string] =
    for scalar in ut_scalar_characters_unicode.runes(text):
        result.add(ut_scalar_characters_unicode.toUTF8(scalar))

let input = "a😀é"
var reversed = ""
let characters = ut_scalar_characters(input)
for scalar in characters:
    reversed = fmt"{scalar}{reversed}"
echo reversed
