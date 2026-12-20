# Text operations on Unicode scalar values

The portable programs read a sequence of Unicode scalar values. The generator
stores the original input in an indexed table of integers, one per scalar.
Each program computes the output during execution. This keeps characters
above U+FFFF intact on machines whose only shared primitives are integer
arithmetic, branches and loops.

Each output integer occupies a line. The marker 1114112 (U+10FFFF plus one)
ends a result, so even an empty string, a NUL or a literal LF survives the
round trip. Pipe the result through `node examples/rosetta/display-text.mjs`
to render each result followed by a newline.

| Page                                                      | Input (JavaScript notation) | Results in order                |
| --------------------------------------------------------- | --------------------------- | ------------------------------- |
| [1182](https://rosettacode.org/w/index.php?oldid=420276)  | `'asdf'`                    | `'fdsa'`                        |
| [7245](https://rosettacode.org/w/index.php?oldid=418259)  | `'🌍a界🌿'`                 | `'a界🌿'`, `'🌍a界'`, `'a界'`   |
| [7239](https://rosettacode.org/w/index.php?oldid=419909)  | `'\0 🌍A\x7f~\x1f'`         | `' 🌍A~'`, `' A~'`              |
| [7235](https://rosettacode.org/w/index.php?oldid=416073)  | `'\t a b \n'`               | `'a b \n'`, `'\t a b'`, `'a b'` |
| [13736](https://rosettacode.org/w/index.php?oldid=420671) | `'bA aAb'`                  | `' AAabb'`                      |

Reversal operates on individual scalars. It omits the optional grouping of
combining marks. Trimming uses ASCII whitespace (9 through 13 and 32).
Control removal uses the task's ASCII definition (0 through 31 and 127).
Lexicographic order compares scalar values numerically and preserves spaces,
case and duplicates.

## Percent encoding and decoding

[7297](https://rosettacode.org/w/index.php?oldid=419986) converts UTF-8 bytes
to ASCII. It preserves only A–Z, a–z and 0–9 as required by the task.
The example `http://foo bar/` becomes `http%3A%2F%2Ffoo%20bar%2F`.

[7298](https://rosettacode.org/w/index.php?oldid=420146) accepts well-formed
encoded strings and decodes each escape once. Each output integer represents
one UTF-8 byte or a row marker. Render with
`node examples/rosetta/display-text.mjs --utf8`. The three test cases produce

```text
http://foo bar/
google.com/search?q=`Abdu'l-Bahá
%25
```

The input stores up to three bytes per integer. Neither program needs to
precompute the output or convert through a platform string encoding.

## Classification and editing

The vowel examples classify A, E, I, O and U in either ASCII case. Other
ASCII letters count as consonants. [13743](https://rosettacode.org/w/index.php?oldid=420651)
prints two counts directly for `A quick Fox!`, first 4 vowels and then
5 consonants. [12981](https://rosettacode.org/w/index.php?oldid=420668)
removes vowels from `Blue OAK!` to yield `Bl K!`.

[11547](https://rosettacode.org/w/index.php?oldid=417644) separates runs
of equal characters with a comma and space. Its example produces
`g, HHH, 5, YY, ++, ///, \`. Spaces and commas in the input are ordinary
data. [14285](https://rosettacode.org/w/index.php?oldid=419777) counts
occurrences of a, b and r separately to change `abracadabra` to `AErBcadCbFD`.
