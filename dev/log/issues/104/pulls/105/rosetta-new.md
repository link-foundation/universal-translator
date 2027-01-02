# Additional Rosetta contracts

The divisibility job now includes two tasks with independent JavaScript and
Python programs. The fixture builder produced 123 textual profiles and two
binary formats per task.

* [Page 1579](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Factors-of-a-Mersenne-number/00-TASK.txt) asks for a factor of M929.
  JavaScript consumes low bits of the exponent first. Python filters
  candidates modulo eight and squares from the highest bit down. Both
  found 13007. The test divides the exact 929-bit integer by that factor
  and checks its primality.
* [Page 18599](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Wolstenholme-numbers/00-TASK.txt)
  allows fewer terms at the arithmetic limit. Term 13 is 40,799,043,101,
  beyond signed 32-bit integers. Each of the first 12 reduced numerators
  is followed by a primality flag. The primes are 5 and 266681. JavaScript
  reduces the fraction after each addition. Python accumulates over the
  square of the least common multiple of 1 through 12. All the numerators
  are odd because the denominator with the largest power of two occurs
  once in each prefix. Python can therefore skip even trial divisors.

Native Python matched both fixtures. The focused integer-search suite
passed both page checks and both scheduling checks, including readbacks
from JavaScript, Python, Go, Rust, JVM, LLVM, Rocq and SQL. Two independent
BigInt checks passed in `js/tests/rosetta-prime-tests.test.js`.

## Hash join

[Page 9802](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Hash-join/00-TASK.txt)
uses the supplied five-row tables. The collections job compares seven
joined rows, each serialized as age, name ID, character ID and nemesis ID.
The name IDs for Jonah, Alan, Glory and Popeye are 5, 2, 7 and 4. The
nemesis IDs for Whales, Spiders, Ghosts, Zombies and Buffy are 1 through 5.
The name ID modulo four maps the four distinct names to separate buckets.
JavaScript stores two row IDs per bucket. Python stores a head per bucket
and a next link per row. Both scan A in input order and preserve the order
of B within each key. Both Alan rows have two matches and Popeye has none.

The focused page and scheduling tests passed. Native Python also matched
the published table after decoding the integer IDs.

## Modular arithmetic

* [Page 770](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Multiplicative-order/00-TASK.txt)
  gives the example of 37 modulo 1000. JavaScript factors 1000 into
  prime powers, reduces their totients by trial factors and combines
  the resulting orders by least common multiple. Python tries consecutive
  powers. The first exponent yielding one is 100.
* [Page 13398](https://github.com/acmeism/RosettaCodeData/blob/main/Task/P-Adic-square-roots/00-TASK.txt)
  leaves the rational and precision open. For 2/9 the smaller root modulo
  seven lifts to 1, 36, 36 and 722 modulo successive powers through 2401.
  Squaring gives 267 modulo 2401. JavaScript searches for each next digit
  and recovers 2/9 by Lagrange reduction. Python uses the inverse derivative
  for each lift and extended Euclid for reconstruction, stopping at the
  numerator bound of 34, the integer part of the square root of 2401/2.

Both native Python runs, both focused translation checks, both scheduling
checks and both assertions of the mathematical properties in
`js/tests/rosetta-order-and-roots.test.js` passed.

## Binomial primality criterion

[Page 9910](https://github.com/acmeism/RosettaCodeData/blob/main/Task/AKS-test-for-primes/00-TASK.txt) requests
the elementary binomial criterion used to introduce AKS. Rows of lengths
one through eight give coefficients of (x − 1) raised to powers zero
through seven, highest degree first. The remaining eleven rows list
all primes below 35. Both programs test the interior coefficients through
the midpoint by symmetry. JavaScript recomputes individual coefficients
with quotient and remainder. Python advances through a row and cancels
common factors before multiplying. Early rejection at the first
nondivisible coefficient keeps row 34 within signed 32-bit arithmetic.

Native Python, the page check and both scheduling checks passed.
The independent test evaluates each polynomial of degree d at d + 1
distinct integers and compares the prime list against trial division.

## Text rendered from Unicode scalars

* [Page 10011](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Nth/00-TASK.txt)
  prints 68 English ordinals with apostrophes in the ranges 0–25, 250–265
  and 1000–1025. JavaScript inspects the tens digit and emits digits from
  the left. Python handles 11 through 13 modulo 100 and reverses decimal
  digits. The reference uses English ordinal plural rules.
* [Page 18902](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Rainbow/00-TASK.txt)
  prints RAINBOW in seven distinct xterm foreground colors. JavaScript
  computes palette indices from RGB coordinates in the six-level cube.
  Python formats indexed colors. Both reset the terminal before the newline.

Both native Python outputs passed through `examples/rosetta/display-text.mjs`
and the focused tests passed for both page readbacks, both scheduling checks
and the two rendered text checks in `js/tests/rosetta-text-output.test.js`.
The rainbow requires a terminal that supports 256-color SGR sequences.

## Fraction interpreter and probabilistic primality

* [Page 9886](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Fractran/00-TASK.txt)
  starts at 8 with the text `15/2 7/5` and a limit of 12 steps.
  JavaScript reads the fractions each step. Python parses them once into
  base-100 cells. Both fractions apply to 60, so choosing the first matters.
  The program halts at 9261 after six steps. The native test reduces the
  limit to two and checks that the run ends at 450 instead.
* [Page 2006](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Miller-Rabin-primality-test/00-TASK.txt)
  draws up to five bases per sample. The two programs use different fixed
  seeds, different multipliers and opposite bit orders in modular powering.
  The ten odd samples range from 3 to 8191. The flags matched trial division
  for every sample. A positive flag means probably prime.

The four focused translation and scheduling tests passed. Run
`python experiments/issue-104/check-new-contracts.py 10011 18902 9886 2006`
to repeat the native Python and displayed output checks.

## Canonical hex dump

[Page 20200](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Hex-dump/00-TASK.txt)
uses the published BOM-prefixed UTF-16LE input, including the surrogate pair
for the emoji. The second run starts at offset three and stops after ten
bytes. JavaScript reads the byte array in groups of three. Python stores
the ASCII code units four per integer and keeps each wider unit intact.
The first representation in Python took 161 SQL transitions, exceeding
the limit of 128. The compact representation and a top-level declaration
for the count shared across branches took 127 and passed the same reader.

Native SQLite and Python emitted the expected 636 scalars, including
the row markers. The focused translation test and both scheduling checks
passed. Run `python experiments/issue-104/check-new-contracts.py 20200`
to compare the rendered output with the published dump and the partial row.

## Perlin noise

[Page 9983](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Perlin-noise/00-TASK.txt)
specifies (3.14, 42, 7). This lies on a lattice edge, so the other six
corner weights vanish. The programs include the six permutation entries
accessed for the two contributing corners in the
[Java implementation](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Perlin-noise/Java/perlin-noise.java).
This specialization supports the specified edge. JavaScript interpolates
with the quintic fade polynomial. Python weights each gradient by the
fade of its complementary distance. Both treat 3.14 as the exact rational
157/50 and produce 0.136919958784. The published binary floating-point
value differs by less than 10⁻¹⁵.

The focused translation and scheduling tests passed. Run
`python experiments/issue-104/check-new-contracts.py 9983` to verify
both exact rational equality and agreement with the published value.

## Matrix exponentiation

[Page 961](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Matrix-exponentiation-operator/00-TASK.txt)
demonstrates an infix operator in a small expression evaluator. Both
programs read the three ASCII tokens in each of `A^0`, `A^1`, `A^5`
and `B^3`. A has rows (2, 1) and (1, 1). B has rows (1, 2) and (3, 1).
Each result is printed in row-major order. JavaScript uses squaring and
base-100 cells, so the chosen powers keep each entry below 100. Python
multiplies by the original matrix at each step. The caret belongs to the
expression grammar, independent of host operator overloading.

The focused page test and both scheduling checks passed. Run
`python experiments/issue-104/check-new-contracts.py 961` to verify the
entries independently using the Cayley–Hamilton recurrence.

## Max-plus algebra and tree counting

* [Page 13784](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Tropical-algebra-overloading/00-TASK.txt)
  uses integer thousandths for the finite values and reserves −1000000
  for negative infinity. The five products and sums in the question are
  followed by the seventh tropical power of five and both sides of the
  distributive example. Decoded, those last three values are 35, 13 and 13.
  JavaScript multiplies repeatedly for the power. Python uses the closed
  rule and implements the two operations by case analysis.
* [Page 8178](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Paraffins/00-TASK.txt)
  asks how many paraffins have 17 carbons. The unique centroid of an
  odd-order tree has no branch larger than eight here. Both programs
  first count rooted branches with three available bonds, then count
  ways to fill the four bonds at the centroid. Size zero represents a
  hydrogen. JavaScript groups assignments by cycle type using Burnside's
  lemma. Python enumerates nondecreasing size partitions and counts
  multisets of branch shapes for each repeated size. Both recover the
  published count of 24,894.

## Combined verification

The [combined log](evidence/rosetta-new.log.gz) covers all 15 pages. Native
Python and SQLite matched the stored output for every page. Rebuild
checks compare the 123 textual inputs and both binary formats per page.
The focused suite also checks translations into JavaScript from eight
sources. These checks do not exercise every target runtime.

```sh
ids='770 961 1579 2006 8178 9802 9886 9910 9983 10011 13398 13784 18599 18902 20200'
python experiments/issue-104/check-new-contracts.py $ids
bun --smol experiments/issue-57-session/build-integer-search.mjs --check $ids
bun --smol test js/tests/rosetta-integer-search.test.js -t 'room for slow|schedules every|page (770|961|1579|2006|8178|9802|9886|9910|9983|10011|13398|13784|18599|18902|20200)$'
bun --smol test js/tests/rosetta-{prime-tests,order-and-roots,text-output}.test.js
```
