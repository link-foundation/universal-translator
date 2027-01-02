# More Rosetta contracts

## Paired optics tasks

The [simulator](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Simulated-optics-experiment-Simulator/00-TASK.txt)
on page 18692 records 1,000 pulse pairs. Run the output through
`examples/rosetta/display-text.mjs` to recover the count and seven
space-separated fields per record. Seed 42 gives repeatable draws in
(0, 1]. JavaScript compares against integer thresholds. Python compares
the squared centered draw against the irrational threshold squared.
The reference uses the sine and cosine of the specified angles.

The [analysis](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Simulated-optics-experiment-Data-analysis/00-TASK.txt)
on page 18691 takes these records as frequencies, retaining all seven
bits and multiplicities. Order is immaterial. JavaScript scans all 128
patterns. Python omits impossible combinations at left angle zero.
Both swap the two detector channels on each side when the source bit
is one. The four coefficients were −0.715, 0.686, 0.768 and 0.664.
They are followed by the pulse count, the contrast 2.833, reference
2.828 and differences 0.005 and 0.833. Except for the count, the
contract reports thousandths. These are the task's estimates from
detector marginals. They make no claim about physical Bell tests.

The programs use integer square roots and rounded coefficients.
The test in `js/tests/rosetta-optics.test.js` computes the reference
formulas from the full record stream and rounds after calculating
the contrast. All reported values agreed at the displayed precision.

## Generalised floating point addition

[Page 7978](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Generalised-floating-point-addition/00-TASK.txt)
uses the equal-exponent test series from −7 through 21. Each input has
81 copies of the repeated mantissa and a final unit at the same scale.
JavaScript uses a radix parameter for column addition. Python groups
three decimal digits per cell. The contract streams up to 261 places
without fitting an entire mantissa into a machine integer. This covers
aligned positive operands in the specified series. It provides no
general parser or exponent alignment for unrelated operands.

Each triple gives the normalized mantissa, its decimal exponent and the
number of low zero places removed. All 29 values are 1 × 10⁷². Any
nonzero lower cell would appear ahead of its triple and fail comparison.
The native checker independently constructs each full integer, removes
decimal zeros and tests that changing the multiplier changes the output.

## Punched cards

[Page 21760](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Punched-cards/00-TASK.txt)
punches `console.log("Hello World")` on one 80-column card using the
[mirror's Hollerith codes](https://github.com/acmeism/RosettaCodeData/tree/main/Task/Punched-cards/Java).
The decoded text rows show holes as # and intact cells as dots in row
order 12, 11, 0 through 9. JavaScript compares row numbers to each
letter's zones and digit. Python uses bit masks. Both support the
letters and punctuation used by this program. Other punctuation and
the full IBM character repertoire are outside the sample. The native
checker decodes all 80 columns, including the unpunched right margin.

## Fixed length records

[Page 12109](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Fixed-length-records/00-TASK.txt)
uses the nine published records with space padding, followed by a
binary record including NUL, LF, 255 and 128. The input is a single
embedded stream of forward runs. JavaScript reads individual offsets.
Python clips runs to record boundaries while reading backward.
Each output integer represents a byte. The decoded 800 bytes have
no extra line endings. The checker reverses each 80-byte record to
recover the original input. The contract excludes optional Forth
block conversion and filesystem access.

## Markov chain text generator

[Page 11308](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Markov-chain-text-generator/00-TASK.txt)
uses the eleven-word training corpus from the example and seed 2.
For width two it produces the published eight-word sample. Widths
one, three, four and five request fourteen words each, stopping at
a prefix without a suffix. JavaScript compares tokens by offset.
Python uses rolling base-eight keys and a bitset of matching offsets.
Each occurrence is eligible, so a repeated prefix with two identical
suffixes contributes twice. The corpus and dictionary are embedded.
There is no file parser. The native checker builds a separate multimap
and compares Python output for seeds 2 and 17 and every prefix width
from one through ten that admits a continuation in this corpus.

## Evidence

[Focused checks](evidence/rosetta-more.log) cover all six contracts.
The generator reproduced the fixtures. The native Python and SQLite
runs agreed with each other and with expected output. The optics test
and eight selected integer suite checks passed, including the job
budget and scheduling assertions. ESLint and Prettier passed on the
edited JavaScript. These checks do not execute all target toolchains.

Run with Bun, Python, javac and wat2wasm available on PATH.

```sh
ids="18691 18692 7978 21760 12109 11308"
bun --smol experiments/issue-57-session/build-integer-search.mjs --check $ids
python experiments/issue-104/check-new-contracts.py $ids
bun --smol test js/tests/rosetta-optics.test.js
bun --smol test js/tests/rosetta-integer-search.test.js -t 'room for slow|schedules every|page (18691|18692|7978|21760|12109|11308)$'
```
