# Neighborhoods, records, primes and random numbers

[Previous section](README.md)

## Neighborhoods and price intervals

Page 1560 applies two 3 × 3 filters to a 3 × 3 grayscale image,
with zero padding at the edges. Each kernel coefficient occupies a
decimal digit biased by 1, for integer weights from −1 through 8.
The first nine outputs are the raw sums from an all-ones filter.
The next nine apply the four-neighbor Laplacian with center weight 4.
The second program uses squared distance to classify neighbors.

Page 4140 represents the input in thousandths to keep decimal
boundaries exact. It prints the scaled price in cents for every
whole cent from 0 to 100 and then for 0.059 and 0.061.
The reference calculates the segment slopes and the independent
program uses the pinned price table directly.

## Records and callbacks

Page 132 applies a named cube function to 3, 1, 4, 0, 2 and 5.
The independent program sums consecutive odd numbers. Page 527 sorts
five records, each a base-6 key and payload, with adjacent swaps or
a scan by key. Each record prints on two lines, key first.

Page 12697 merges two maps without changing the inputs. Keys 1 through
4 name the product, price, color and year. Values use cents for prices,
literal years and tokens 1, 2 and 3 for Rocket Skates, yellow and red.
The merged key and value occupy successive rows. The reference writes
a fresh table indexed by key and the independent program searches the
update map before consulting the base.

## Random reorderings

Page 1201 sorts 4, 1, 3 with bogosort. The reference repeatedly
applies a Fisher–Yates shuffle until the order check passes.
The second program samples a rotation and a possible swap of the
last two elements. It also checks the ordering after each shuffle.

Page 10590 deals two copies of ranks 1 through 5, in order.
The first ten rows follow three riffles. Each choice takes the top
card from one half in proportion to its remaining size. The next
ten follow three overhand shuffles of the original deck, moving
one or two cards per group. The samples use the same seeded generator
as the earlier shuffles. The independent program preserves each
input deck, advancing read cursors and writing to output positions.

## Numerical and graph algorithms

See [numerical and graph algorithms](algorithms.md) for stability,
filtering, matrix sums, circuit traversal, graph optimization, numerical
integration and related examples.

## Rice coding

Page 20078 interleaves signed integers from −10 through 10 in the
order 0, −1, 1, −2, 2 and so on. Each group of four lines gives a
remainder width (0 to 3 bits), the signed input, its encoded word as a
decimal integer and the decoded value. Discard the first 1 of the
integer's binary representation to recover the exact word, including
leading zeroes. The quotient is a run of ones followed by a zero.
JavaScript counts the quotient directly. Python subtracts groups and
then reads the word from the most significant end. An independent
string encoder checks all 84 words.

## Pythagorean triples

Page 7335 counts 17 right triangles with perimeter at most 100, seven of
them primitive. An exhaustive search by side length checks these two
outputs. JavaScript uses coprime parameters of opposite parity and counts
all multiples of each primitive perimeter. Python searches for odd factors
of half the perimeter. The second factor must be smaller than the odd
factor and more than half of it.

Run `node examples/rosetta/count-right-triangles.mjs` to compare both
programs on the larger bounds. Each line gives the perimeter limit, total
and primitive count.

```text
100 17 7
1000000 808950 70229
10000000 9706567 702309
100000000 113236940 7023027
```

## Gaussian primes

[Page 14374](../14374.json) uses the eight symmetries of the square.
Each program writes pairs of coordinates with 0 ≤ imaginary ≤ real and
norm at most 2,500. The renderer reflects the interior points and rotates
every representative through four positions. Axis and diagonal points
contribute four distinct points each.

For norm below 100 the representatives are (1, 1), (2, 1), (3, 0), (3, 2),
(4, 1), (5, 2), (5, 4), (6, 1), (6, 5), (7, 0), (7, 2), (8, 3), (8, 5)
and (9, 4). The SVG lists all 100 expanded coordinates in its description
and marks them in orange. The [full plot](../../../docs/case-studies/issue-57/rosetta-gaussian.png)
shows 1,476 Gaussian primes within radius 50.

```sh
jq -r '.source' examples/rosetta/14374.json | node | node examples/rosetta/integer-search/render-plot.mjs 14374 > gaussian.svg
```

## Random numbers

[Page 473](https://rosettacode.org/wiki/Special:PermanentLink/420050)
asks for a collection of 1,000 normal variates. Run
`bun scripts/check-rosetta.mjs probe 473 javascript,python,go,rust`.
Each line in the [expected collection](../473.json) is a signed numerator.
Divide by 512 to recover the sample. This keeps the same fixed-point
precision on integer machines. The target mean is 1 and the target
standard deviation is 0.5.

The [sampler](normal-variates.mjs) proposes points within five standard
deviations of the mean. It accepts a proposal at standardized offset
`z` with probability approximately `exp(-z²/2)` by counting decreasing
runs of uniform draws. The seed 12345, 16-bit draws, finite grid and
truncation of the tails make the approximation reproducible. The test
compares all 1,000 points with the integrated normal density as well as
checking both moments.

## Cycle detection

[Page 10941](../10941.json) prints 40 iterates beginning with 3, then the
period and zero-based cycle start. The [programs](cycle-detection.mjs)
use Brent's algorithm. One moves the anchor when the distance doubles.
The other moves it at indices 1, 3, 7 and so on, displaying values during
the search. Advance one cursor by the measured period and move them
together until they meet. An independent table of first occurrences
checks all 42 rows, including the period 6 and starting index 2.

## Casting out nines

[Page 8787](../8787.json) first prints the decimal checksums of 318682
and its square. The [checksum procedure](casting-out.mjs) adds digits
repeatedly. For 32-bit targets the examples add the three-digit groups
of the product or process its two six-digit halves separately. Adding
groups preserves the residue because every power of ten is 1 modulo 9.

The next two blocks each start with a base and end with the number of
surviving candidates among 1 through 100. Each triple between those rows
gives the candidate, its least positive residue modulo base minus one
and a Kaprekar indicator. Decimal retains 23 candidates and hexadecimal
retains 27. The separate string-based split checks every number in the
range, so dropping even one Kaprekar number fails the check.

## Brilliant numbers

[Page 14181](../14181.json) prints the first 100 products of two primes
of the same decimal width, including squares. The next eight triples give
a power of ten, the first qualifying product at or above it and its
one-based rank. The [programs](brilliant.mjs) scan the two primes in
opposite directions. One counts pairs above a threshold and subtracts
from the group size. The other counts pairs below the threshold directly.
For a power of one hundred the next group starts at a prime square.
An independent sorted enumeration checks every rank through 100 million.
