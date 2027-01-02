# Integer searches

See [Geometry and graphics](graphics.md) for bitmap formats, contour
coordinates, vector operations and drawing commands.

The [task registry](tasks.mjs) assigns each page to one native CI job.
Each job runs the same integer targets. When adding a page, choose a
related group with fewer than 50 members. The algebra job timed out
after 102 of 117 cases in [run 50607785611](https://github.com/link-foundation/universal-translator/actions/runs/50607785611/job/156163312703).
Allowing 18 seconds per page leaves room before the 966-second warning.
Check the assignment and coverage with
`bun test js/tests/rosetta-integer-search.test.js -t 'room for slow|schedules every'`.

## Modular arithmetic

[Modular inverse](../9114.json) solves the [specified example](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Modular-inverse/00-TASK.txt)
by checking multiples of 42 in JavaScript and numbers one greater than
a multiple of 2017 in Python. Both yield 1969.

[Chinese remainder theorem](../9892.json) prints the least solution for
the [specified system](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Chinese-remainder-theorem/00-TASK.txt)
and two systems with shared factors. The moduli 4, 6 and 8 with residues
2, 3 and 2 have no solution (reported as `-1`). Changing the middle
residue to 4 yields 10. The JavaScript solver merges one congruence at
a time. The Python solver searches a single residue class.

[Jacobi symbol](../12690.json) prints one symbol per line for each odd
modulus from 1 to 15 and each residue from zero to one less than that
modulus. The [task](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Jacobi-symbol/00-TASK.txt)
includes composite moduli. The [reference values](congruences.mjs)
use sets of squares for the prime factors, including both factors of 9.
The two programs use Euler's criterion and quadratic reciprocity respectively.

Run `bun experiments/issue-57-session/build-integer-search.mjs --check 9114 9892 12690`
with `javac` and `wat2wasm` available to reproduce the inputs.

## Numeric separator syntax

[Page 12515](../12515.json) illustrates the [grouping task](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Numeric-separator-syntax/00-TASK.txt)
with two decimal integers. The first line prints the value of `1_234_567`.
The second adds `1_000` to it and prints `1235567`. Separators change the
spelling only. The groups can have different lengths.

| Decimal integer examples                                                                                                                                                                                                                                                                                                                                                                           | Separator rule                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| [JavaScript](https://tc39.es/ecma262/multipage/ecmascript-language-lexical-grammar.html#sec-literals-numeric-literals), [TypeScript](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-7.html), [Python 3.6+](https://peps.python.org/pep-0515/), [Go 1.13+](https://go.dev/ref/spec#Integer_literals), [PHP 7.4+](https://www.php.net/manual/en/language.types.integer.php) | One underscore between adjacent digits, as in `12_34`. The decimal spelling cannot start or end with it.                        |
| [Java 7+](https://docs.oracle.com/javase/specs/jls/se21/html/jls-3.html#jls-3.10.1), [Kotlin](https://kotlinlang.org/spec/syntax-and-grammar.html), [C# 7+](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/language-specification/lexical-structure#6453-integer-literals)                                                                                                     | One or more underscores between digits. In `1__234L` the last digit precedes the type suffix directly.                          |
| [C++14+](https://eel.is/c++draft/lex.icon)                                                                                                                                                                                                                                                                                                                                                         | One apostrophe between digits, as in `1'234'567`. A second apostrophe cannot follow the first.                                  |
| [Rust](https://doc.rust-lang.org/reference/tokens.html#integer-literals)                                                                                                                                                                                                                                                                                                                           | After the first digit, underscores may repeat or trail the digits, including before a suffix as in `1__234_i64`.                |
| [Crystal](https://crystal-lang.org/reference/latest/syntax_and_semantics/literals/integers.html)                                                                                                                                                                                                                                                                                                   | The example uses a single underscore between digit groups. A separate optional underscore introduces the suffix in `1_234_i64`. |

Other grouped sources use just one underscore between digits, including
[Ada](https://www.adaic.org/resources/add_content/standards/12rm/html/RM-2-4-1.html),
[Elixir](https://hexdocs.pm/elixir/syntax-reference.html#integers),
[Julia](https://docs.julialang.org/en/v1/manual/integers-and-floating-point-numbers/),
[Nim](https://nim-lang.org/docs/manual.html#lexical-analysis-numerical-constants)
and [Ruby](https://docs.ruby-lang.org/en/master/syntax/literals_rdoc.html).
The independent fixtures for Python 2 and 3.5, ES5, Java 1.4, PHP 5 and
C# 5 use plain decimal digits. Profiles without a demonstrated grouping
syntax use the same plain values as controls. A successful value comparison
alone does not establish support for grouping. The [reader tests](../../../js/tests/integer-literals.test.js)
also check invalid placements and suffixes. Other bases, fractions and
exponents have separate lexical rules.

## Searches and simulations

[Countdown](../18219.json) solves the [published draw](https://github.com/acmeism/RosettaCodeData/blob/main/Task/Countdown/00-TASK.txt)
of 3, 6, 25, 50, 75 and 100 for a target of 952. The [two searches](countdown.mjs)
try card assignments in the family `((a + b) * (c * d) - e) / f`. JavaScript
deletes one digit at a time from a deck of positions. Python rejects repeated
cards and works backwards from the goal. The six lines give the sum of the
unused pair, both multipliers, the subtrahend, divisor and result. For this
draw, `((100 + 6) * (3 * 75) - 50) / 25 = 952`. This example covers one
expression shape. Other draws may require different operations or groupings.

[Long stairs](../13995.json) models one step followed by five insertions
per second. A uniform draw chooses a gap between adjacent steps for each
insertion. The seeded [sampler](sampling.mjs) rejects any remainder left
over after dividing 65,536 into equal buckets. JavaScript tracks the steps
climbed and Python tracks the steps ahead. The output gives these two counts
on consecutive lines for each second from 600 through 609. The climber has
1,040 steps left after 609 seconds, so this run never enters the task's
conditional escape experiment. A separate test physically inserts steps
into a list and tracks the occupied step by identity.

[Page 273](../273.json) documents how unconditional and conditional jumps
relate to structured flow control. The [two sources](flow-control.mjs) print
the label of each visited block. Python uses an explicit instruction pointer
to model `goto`. Block 1 increments the counter and transfers to block 2.
Block 2 jumps to exit 0 at five, returns to block 1 for odd counters and
otherwise visits block 3 before returning to block 1. In JavaScript the
same transfers are `break`, `continue` and fallthrough to the loop tail.
The label sequence distinguishes skipping block 3 from leaving the loop.

Page 13667 enumerates the 69 values below 100,000 whose decimal and
hexadecimal digits form the same set. Both searches include zero.

Page 11548 prints each four-square solution as the seven digits abcdefg,
ordered by b, c, d and f. Eight rows use digits 1–7 and four use 3–9.
The last line counts all 2,860 solutions allowing repeated digits 0–9.

Pages 774 and 6224 list combinations in lexicographic order, one index
per line, then their count. The doughnut indices denote iced, jam and
plain in order from zero. The ten-type case prints only the count, 220.
Page 321 uses selection and insertion sorts because the portable integer
subset lacks a sorting primitive. Page 11446 prints the length of each
result and its zero-based indices, including two distinct equal values
and two empty results where a single element cannot be reused.

Page 13343 treats identical coins at different indices as distinct. Each
wallet prints the size of one valid selection, its zero-based index and
value pairs, then the ordered and unordered counts. The first matching
subset in ascending mask order breaks ties. A binary counter and a split
search agree with a dynamic program that inserts each new coin into every
position. Only the 100-value coin exceeds the largest goal on its own.

Page 9691 prints the length followed by each element of a longest strictly
increasing subsequence for both specified lists. Ties use the earliest
index sequence. A depth-first traversal and a descending subset search
with prefix pruning agree with a suffix-length dynamic program.
The longest stack has six entries and fits in a signed 32-bit integer.

Page 10466 counts deficient, perfect and abundant integers through 20,000.
The divisor sieve checks sums computed from prime powers of odd parts.

Page 10462 prints each number from 1 to 10, its proper divisor count
and those divisors. The last two rows identify the first maximum through
20,000 and its proper divisor count. An exhaustive sieve checks the search
and supplies the first hundred values of the tau function for page 13315.
Page 10798 builds 64 Thue–Morse terms by parity and by descending through
complemented halves. Page 12024 traverses decimal prefixes up to 13 and 105.
Page 11653 checks the Damm state in both directions for nine inputs,
including all adjacent swaps of 5724.

The array scans encode short integer arrays as digits in different bases.
Page 148 keeps the first copy of each repeated value. Page 748 reads the
same array in opposite directions and checks both reductions. Page 612
compares inclusive and half-open binary searches on eleven keys, including
both endpoints and misses. A hit prints 1 followed by its zero-based index,
and a miss prints 0. Page 515 compares a running maximum with exhaustive
interval sums and prints the winning length and elements. An all-negative
input must yield length zero.

The eighteen sorting examples use one to seven values from 0 through 7.
Each list fits in a signed 32-bit integer. JavaScript addresses octal digits
from the low end and Python addresses decimal digits from the high end.
The length is independent of the stored value so zeros survive at either end.
Quicksort, circle sort and stooge sort keep pending intervals on explicit
stacks. Cycle sort counts ranks, and strand sort merges nondecreasing runs.
Permutation sort uses a four-value example to bound the factorial search
across runtimes. JavaScript uses Heap’s algorithm and Python walks through
lexicographic predecessors.
The tests compare both implementations against a numeric sort for six more
inputs, including all-equal values, duplicates, zeros and reverse order.

For 13974 the output starts with constants for orders 3 through 22 and
order 1003, the order explicitly named in the task. The next 20 rows give
the smallest order exceeding each threshold from 10¹ through 10²⁰.
For positive order n and threshold T, n(n²+1) > 2T exactly when
n² ≥ floor(2T/n). Both programs reuse the last failing order for the next
search. The JavaScript program bisects up to 6,000,000 and streams the
digits through two divisions by n. The Python program tries descending
powers of two and compares the quotient and the square in base 1,000,000.
This keeps intermediates within signed 32-bit range. The expected rows use
arbitrary precision to check both neighbors of each threshold.

For 13996, both programs count primes until they reach index 10,001.
The reference visits integers congruent to 1 or 5 modulo 6. The second
program starts after the eleven primes through 31 and rotates the eight
gaps between residues coprime to 30. It screens small divisors before
entering the trial division loop. In the independent SQL fixture, a
temporary can be substituted only if the next assignment consumes it
exactly once. The measurement below counts actual SQLite rows and
control transfers for this finite query.

```sh
node experiments/issue-57-session/measure-integer-rows.mjs 13996
```

Page 13431 compares repeated scans with a set of bits for the positive
integers. A bias preserves zero and negative input values. Pages 13446
and 13447 count how many distinct lists contain each value, once by
scanning the integer range and once by selecting successive minima.
Page 13485 compares a three-element block rotation with three single
rotations. Page 13948 reads three rows or five columns and collects the
minima in two blocks before displaying them. Each input fits in signed
32-bit locals, including packed duplicates and the sign bias.

The coprime triplets on page 13603 stop when no unused integer below
50 is coprime to both predecessors. The two programs use different bit
sets and compare a Euclidean GCD with separate divisor tests. Page
13729 visits the given matrix by rows and by columns. The inputs for
14056 and 14125 are packed into groups of three or four integers. The
reference counts occurrences of successive squares or primes. The
independent search extracts each successive minimum before testing it,
preserving both copies of 36 on page 14056.

Page 14097 takes the middle six digits of a twelve-digit square, padded
on the left with zeroes. Splitting the seed into two three-digit parts
keeps all arithmetic within 32 signed bits on every target. A string
slice of the full square checks the five values from seed 675248.

The matrix programs emit one integer per cell in row order. The display
helper accepts that stream from any target, checks the shape and aligns
the rows without supplying any cell values. Pages 1305 and 1311 generate
the 5-by-5 zig-zag and spiral examples. Pages 10032 and 11027 produce
magic squares of orders five and eight. The tests check the full set of
entries and every row, column and long diagonal. Page 13765 measures
the distance from the closest side in a 10-by-10 grid. The two diagonals,
border and mosaic on pages 14166, 14170 and 14172 use 9-by-9 text grids
so the central cell is shared by the diagonals.

```sh
jq -r '.source' examples/rosetta/1311.json | node | node examples/rosetta/display-matrix.mjs 1311
jq -r '.sources.python' examples/rosetta/10032.json | python3 | node examples/rosetta/display-matrix.mjs 10032
```

Page 13787 minimizes the number of coins for 988. Greedy change and a
bounded enumeration both give 11. A shortest-path calculation checks the
answer for the specified denominations. Page 13952 computes each column
maximum and prints the least prime at or above it, including 43 itself.

For page 13854, digit sums rule out 8 and 9 as the largest digit with
or without zero. Searching down from the largest remaining permutations
gives 7652413 and 76540231. The second answer covers the optional variant.
One program counts digits in decimal. The other sums powers of two and
requires as many set bits as digits, so duplicate digits cannot carry.
A descending permutation search with sieved divisors checks both.

For page 14140, a composite n divides the repunit of length n − 1
exactly when 10 raised to n − 1 is 1 modulo 9n. The reference uses
squaring and the independent program concatenates blocks of ones modulo n.
Compare the first ten hits with exact BigInt repunits up to n = 4141.
The largest squared residue is below 2³¹.

Pages 13722, 13734 and 13748 include both the requested lists and the
counts below one million. The searches enumerate decimal patterns before
trial division. A separate sieve tests every integer below one million and
filters decimal strings to check ordering, uniqueness and the final counts.

Page 14026 asks for every gap among sums of distinct positive squares.
Suppose the first n squares generate all values in [a, b], where n ≥ 3
and the interval contains at least (n + 1)² integers. Using the next
square gives a second interval shifted by (n + 1)². These intervals
overlap or touch. Their union has length at least 2(n + 1)² ≥ (n + 2)².
By induction it eventually covers every integer from a onward.

Both searches start with three squares. When a sum k is missing, they
include another square and retry k unless the next square exceeds k.
In that case all larger squares are also too large and k is a genuine
gap. Previous successes remain valid when a square is added. A long
enough run proves termination without an assumed last gap. JavaScript
updates a subset sum by flipping bits. Python tests higher squares
against the eight sums of 1, 4 and 9. An independent set union finds
the same 31 gaps, ending at 128.

For 13806, a permutation of decimal digits preserves the residue modulo
nine. Comparing n and 2n restricts the search to multiples of nine.
The width of 6n gives the upper bound for each digit count. Digit
removal and base-seven frequency counts agree on 142857. For 13965,
seven digits cannot work because 7 × 9⁵ < 10⁶, and the bound on powers
grows more slowly thereafter. Both searches enumerate six-digit
multisets with leading zeros and exclude one. The six matches sum to 443839. For 18177, the searches subtract or add a number made of ones
and exclude zero digits. They find 1, 36, 3136, 24336 and 118336.

Run the following checks from the repository root.

```sh
node experiments/issue-57-session/build-integer-search.mjs --check
bun test js/tests/rosetta-integer-search.test.js
bash scripts/check-cross-language.sh rosetta-integer-search
bash scripts/check-cross-language.sh rosetta-prime-sequences
bash scripts/check-cross-language.sh rosetta-number-theory
bash scripts/check-cross-language.sh rosetta-digit-searches
bash scripts/check-cross-language.sh rosetta-divisibility
bash scripts/check-cross-language.sh rosetta-prime-pairs
bash scripts/check-cross-language.sh rosetta-recursive-sorts
bash scripts/check-cross-language.sh rosetta-sorting
bash scripts/check-cross-language.sh rosetta-collections
bash scripts/check-cross-language.sh rosetta-matrices
bash scripts/check-cross-language.sh rosetta-modular
bash scripts/check-cross-language.sh rosetta-decimal
bash scripts/check-cross-language.sh rosetta-prime-patterns
bash scripts/check-cross-language.sh rosetta-numeric-puzzles
bash scripts/check-cross-language.sh rosetta-recurrences
bash scripts/check-cross-language.sh rosetta-constrained
bash scripts/check-cross-language.sh rosetta-representations
bash scripts/check-cross-language.sh rosetta-prime-digits
bash scripts/check-cross-language.sh rosetta-divisor-counts
```

Page 1341 tests perfection on 1 through 40, 496 and 8128 using paired
factors and proper divisors. Page 2407 defines named halving, doubling,
evenness and product functions. The independent multiplication exchanges
the operands and compares a doubled half with the starting value.

Page 11638 prints 25 Leonardo numbers with initial values 1, 1 and
increment 1, then 25 with 0, 1 and increment 0. Page 11641 prints all
14 assignments of police, sanitation and fire numbers as successive triples.
Page 12659 checks the four ISBN-13 examples in order, splitting them into
four and nine digits or six and seven digits for 32-bit arithmetic.

Page 13424 prints the 87 strange numbers strictly between 100 and 500,
then counts ten-digit ones beginning with 1. Reflecting each digit `d`
to `9 - d` preserves adjacency, so five counters suffice. One program
counts possible suffixes and the other counts prefixes. An independent
ten-counter recurrence checks the result without reflecting digits.

Page 13963 finds the largest prime factor of 600851475143 by long
division in two blocks. The two programs use different radices and
trial divisors. Page 13972 prints x and y after solving the simultaneous
equations by eliminating y or x respectively.

Page 1357 prints the first 22 non-squares, then the number of verified
indices below a million. Rounding the square root gives `k` for exactly
`k² - k + 1 ≤ n ≤ k² + k`. Adding `k` maps this interval onto the gap
between consecutive squares. Both programs check the endpoints of every
interval, clipping the last at 999,999. One works forward from indices,
the other backward from the gaps.

Page 2034 finds the first eight happy numbers by recognizing the cycle
through 4 or reducing to a single digit. Pages 6685 and 9502 each print
15 Catalan numbers. The former compares the recurrence to direct binomial
coefficients. The latter subtracts adjacent entries in even rows of
Pascal's triangle. Its independent program uses addition for each new
row, storing only columns 1 through 14. A convolution checks both outputs.

Page 6828 prints least common multiples in row-major order for all ordered
pairs of multiples of three from −18 through 18. The two programs use
Euclid's algorithm and a search over multiples. An exhaustive search from
one checks each nonzero pair.

Page 8848 prints persistence and digital root in the example order. The
12-digit example uses two six-digit blocks, retaining every digit while
keeping intermediate values in the signed 32-bit range. Page 10091 prints
persistence and multiplicative digital root for the four examples, then
the first five integers for each root, preceded by that root. The
independent search for root 1 steps through repunits. The reference and
expected-value calculation both search all intervening numbers.

Pages 14197 and 14210 visit the 511 nonempty subsets of digits 1 to 9
in binary mask order. Strict order forces any zero to an endpoint, which
either gives a leading zero or a multiple of ten. Both searches use
trial division. A separate oracle extends strings and checks prime factors.

Page 13559 prints the 14 tested numbers, each followed by 1 for prime or
0 for composite. A one-digit substring must be 2, 3, 5 or 7. A longer
prime can end only in 3 or 7 among those four digits. Equal adjacent
digits create multiples of eleven. This leaves six pairs to test. Only
23, 37, 53 and 73 are prime. Their four overlapping triples are 237, 373,
537 and 737. Only 373 survives and its suffix 73 cannot be its prefix 37. That rules out any four-digit or longer solution. The zero flags
identify the five rejected candidates 27, 57, 237, 537 and 737.

Page 14189 prints six triples in order of increasing sum. Each consists
of the prime count, composite count and equal sum. The two programs
advance different streams. A sieve and a map of prefix sums give the
expected intersections. The binary regression EqualSums.class is the
decoded Java fixture with an inner loop ending directly at the outer header.

Page 18188 checks each half-area below 500 by bounding the two shortest
edges. The independent program factors the half-area plus the shortest
edge squared. Exhaustive cuboid enumeration checks the 16 missing areas.
Page 18579 prints the first 50 forbidden numbers and the inclusive counts
through 500, 5,000, 50,000 and 500,000. It uses the three-square theorem
and verifies the initial list against sums of three actual squares.

Pages 12167, 12307, 12315 and 13316 compare prime exponents with counts
of complementary divisor pairs. A sieve supplies an independent check.
An odd divisor count requires a square, so the two minimum searches
can skip non-squares on alternate terms. Only 12307 requires increasing
terms. Page 12308 counts prime factors with multiplicity through 120.

Pages 12380, 13057 and 13280 enumerate the same digits by two methods.
The JavaScript program decodes indices in bijective base four. The
independent program carries across runs of sevens in decimal. The oracle
extends prefixes, sieves primes and sums digit strings. A sum of 13
allows at most six digits. Page 13594 prints consecutive triples of
length, last prime and sum. Page 18503 prints four members per pair of
twins, and 20695 prints both members of each qualifying pair. Their
even square sum `4k²` requires a center of `2k²`. A value of k coprime
to three makes the upper member a multiple of three. The independent
program only has to test trial factors of the form `6m ± 1`.

Page 11427 uses `0^0 = 1`. Page 13499 checks the first square in each
decimal prefix interval, including one-digit squares. The cutoff on
13689 is decimal 500. The three-base palindromes on 13695 include zero,
and the independent program mirrors hexadecimal digits before checking
the other two bases.

The Bash commands require the tested Rust executable and native toolchains.
Pass one or more page IDs after `--check` to rebuild only those contracts.
For page 12044 the requested sequence starts at the first positive square
that is not a cube. Page 14085 includes zero, whose square ends in zero.
For 13490 the Python solution skips positive even roots because their cube
plus two is an even number greater than two. The reference checks every
positive root below 200. The expected rows use a sieve. The fixture for the
JVM branch regression is the decoded class from that task.

For the prime sequences the oracle uses a sieve and the programs use trial
division. Cousin primes appear as pairs on consecutive lines. Page 13839
prints the one-based position, prime and cumulative sum in that order.
For page 13720, an integer with a prime number of divisors greater than two
must be a prime power whose exponent plus one is prime. The expected rows
use that identity for the requested range below 1,000. Page 13833 checks
the product of the unique triple with perimeter 1,000 using Euclid’s formula.

The divisibility cases use string operations, a sieve and divisor sets to
derive expected rows. Page 13504 prints the optional total after the primes.
Page 13596 reports coprimality as 1 or 0 in the five pairs' original order.
The Python solution tries every possible common divisor while JavaScript
uses Euclid's algorithm. For 13567 the two programs use direct remainders
and a sum of quotients respectively. The oracle sums the digits of the
binary and ternary strings.

The prime pair cases include palindromes among the reversible primes on
page 13502 and zero in the digit sum search on 13591. On 13586 only the
first prime must be less than 500. The next prime after 499 is 503. On
13780 both primes must be below 100. Each result occupies three lines
with the two primes followed by their sum minus one. For 13751 each ordered
pair and its concatenation also occupy three lines. This preserves different
ways to split the same prime. Page 13587 prints the three members of each
triple while 13622 prints the number that generates it.

The reference searches stop checking a triple as soon as one member is
composite. The Python searches skip candidates with a middle term divisible
by three. Both versions must stay within the SQLite transition limit. Run
`ROSETTA_VERBOSE=1 bun experiments/issue-57-session/trace-sqlite-flow.mjs 13587 13622 13751`
to inspect both the JavaScript control flow and the independent SQLite input.

## Digit divisibility and prime sums

Page 11740 searches for the largest decimal Lynch-Bell number. A number
with seven or more distinct nonzero digits contains an even digit, so it
cannot contain 5. The remaining eight digits sum to 40, ruling out all
eight together since 9 must divide the number. The largest possible
seven-digit permutation is at most 9,876,543. Both searches find a
solution beginning with 98. Such a solution must be divisible by 72.
Omitting one more digit from the eight requires a digit sum divisible
by nine, so the omitted digit must be 4. That leaves 7 as a required
divisor too, justifying the second search's stride of 504. The oracle
checks every integer from the upper bound through 9,867,312.

Page 13512 lists the 17 primes below 5,000 with digit sum 25. One search
starts at 799, the least possible number with that digit sum. The other
tests only numbers congruent to 7 modulo 9. Page 18563 prints the first
30 prime prefix sums of consecutive primes beginning at 2. A sieve checks
both lists independently. The hexadecimal and large-range stretch goals
are outside these three fixtures.

## Puzzle searches

- On page 1122 the bottom row is X, 11, Y, 4, Z. The third row starts
  with X + 22 + Y = 40. Substitute Y = X + Z into the apex to obtain
  60 + 7Y = 151. Both programs print X, Y and Z in that order.
- Page 10602 tests every night and the morning division for five sailors,
  then six. For n sailors the first pile must leave one after division by
  n. To satisfy the second night its quotient must be congruent to n − 1
  modulo n. This gives a stride of n². The reverse search starts at the
  morning pile, a multiple of both n and n − 1. Each reverse step increases
  strictly with the pile, so the first solution minimizes the initial pile.
- On page 11125 start at two. Odd roots have odd squares. Square each
  even root in turn and keep its last six digits by taking the remainder
  after division by a million. Stop at 269696. The second program checks
  only roots ending in 14, 36, 64 or 86, the four endings whose squares
  end in 96. Both find 25264 before Babbage's proposed 99736.
- Page 12120 scans 0 through 100 for the largest total that cannot be
  packed in boxes of 6, 9 and 20. The reverse search tests a different
  pair of box sizes and stops at the first unpackable total.
- Page 13964 finds the largest palindrome product of two three-digit
  numbers. One search reverses products. The other mirrors three-digit
  prefixes. A six-digit palindrome is divisible by 11, so one factor
  must be a multiple of 11. The search succeeds before reaching any
  shorter product. Larger factor widths are optional extensions.

## Native verification groups

The [group registry](tasks.mjs) drives generation, per-page tests and the
native checks for both engines. Add a task to one family in that registry.
The workflow test checks that each page runs once and every family has a
CI job. Run a group with a built Rust translator and the CI toolchains.

```sh
bun scripts/check-rosetta.mjs probe-integers rosetta-matrices target/debug/universal-translator
```

Each group checks the original and emitted programs in twelve textual
profiles plus JVM and WebAssembly inputs. The summary states the group
and the actual number of profiles checked. The complete catalog and
all-profile checks remain separate requirements for release.

Page 900 prints a transposed rectangle. Page 11611 prints both Kronecker
products as consecutive cells. The display helper separates the products
with a blank line. Page 9224 uses one integer per result, with −1 for an
invalid input. Its display helper renders all three places, so both 10001
and −10001 yield `000`.

```sh
jq -r '.source' examples/rosetta/900.json | node | node examples/rosetta/display-matrix.mjs 900
jq -r '.sources.python' examples/rosetta/11611.json | python3 | node examples/rosetta/display-matrix.mjs 11611
jq -r '.source' examples/rosetta/9224.json | node | node examples/rosetta/display-middle-digits.mjs
```

Page 4575 prints all binomial coefficients for rows zero through twelve,
including 5 choose 3. The exact product recurrence, a quotient of factorials
and Pascal's addition rule agree. The factorials fit signed 32-bit integers.
Page 9083 emits the five degrees of multifactorials in degree order, ten
terms per row. The reference multiplies downwards, the independent program
starts at the least positive factor and the oracle filters by residue.

Page 13560 computes each square from zero to seven leading ones before a
final three. The first solution splits the operand at 10,000. The second
multiplies one digit at a time. Two words in base 100,000,000 hold each
result so every intermediate stays within signed 32-bit range. The display
helper joins the two computed words into one decimal number.

```sh
jq -r '.source' examples/rosetta/9083.json | node | node examples/rosetta/display-matrix.mjs 9083
jq -r '.sources.python' examples/rosetta/13560.json | python3 | node examples/rosetta/display-squares.mjs
```

## Gregorian calendar

The calendar examples use Sunday = 0 through Saturday = 6. Page 1581 lists
Christmas Sundays between 2008 and 2121, inclusive. Page 14030 checks
Christmas 2021 and New Year's Day 2022 separately. Page 12692 prints the
71 ISO years with 53 weeks in a 400-year cycle. One program tests for a
Thursday on January 1 or December 31. The second counts weeks between
the Mondays of consecutive January 4 weeks. The oracle locates each
year's 53rd Thursday in the UTC Gregorian calendar.

The fixed year at the top of each last-weekday example is the input.
Pages 8020 and 9457 return the last Fridays in 2012 and the last Sundays
in 2013. Page 22193 returns Canadian and American Thanksgiving in order
for each year from 2020 through 2029, followed by zero for the missing
fifth Sunday in February 2030. The portable encoding is YYYYMMDD.
Page 6046 prints all 201 qualifying YYYYMM months, their total and the
number of years without a qualifying month. The portable solutions use
March-based day counts and weekday recurrences. The oracle uses UTC to
avoid daylight saving transitions.

```sh
jq -r '.source' examples/rosetta/8020.json | node | node examples/rosetta/display-calendar.mjs 8020
jq -r '.sources.python' examples/rosetta/22193.json | python3 | node examples/rosetta/display-calendar.mjs 22193
```

Page 12720 reports the next fifteen YYYYMMDD palindromes after 2020-02-02.
For the years considered, days end in 2. They can only be 2, 12 or 22,
so even the shortest February is long enough. Page 21609 uses day zero
for January 1 of year 0000, a leap year in the proleptic Gregorian
calendar. Compare subtracting month lengths with counting from March
in 400-year cycles. The eleven inputs include both ends of the cycle,
leap day and the century exception in year 0100. The calendar display
prints these results in DD/MM/YYYY order.

Page 9045 gives the full zero-based removal order, with the survivor
last, for both (5, 2) and (41, 3). The reference answers each turn by
undoing the rotations in reverse. The second program walks the shrinking
circle using two bit sets. A queue simulation checks both sequences.
For page 8788 the programs increment a counter and compute triangular
offsets. The display helper assigns each column the width of its final
number for both the five-row and fourteen-row triangles.

Page 12963 uses the requested integer square-root recurrence, starting at
the largest usable power of four. The second program tests one bit at a
time using integer division to avoid overflowing a trial square. Check
0 through 65 and the odd powers of seven through 7¹¹. The task allows
shorter ranges for bounded integers. The next requested power, 7¹³,
exceeds the signed 32-bit range of the portable targets.

```sh
jq -r '.source' examples/rosetta/21609.json | node | node examples/rosetta/display-calendar.mjs 21609
jq -r '.sources.python' examples/rosetta/8788.json | python3 | node examples/rosetta/display-rows.mjs 8788
jq -r '.source' examples/rosetta/12963.json | node | node examples/rosetta/display-rows.mjs 12963
```

Page 13654 computes weekdays for the seven specified dates using Conway's
Doomsday rule. The reference calculates the year anchor with the three
moduli from the task. The independent program uses century anchors and
groups of twelve years. Both agree with UTC calendar queries.

## Triangles and factors

Page 1058 emits a 16-by-31 grid of ASCII codes for the order-four
Sierpiński triangle. A binary addition without carries corresponds to
an odd binomial coefficient. The two programs check these properties
separately. A third, recursive construction checks all 496 pixels.
Page 2957 prints only the upper triangle of a 12-by-12 multiplication
table. Each row begins at its square. One program multiplies row and
column, the other increments each product by the row number.

Page 13240 tests the triangle with vertices (−1, 0), (3, 1) and (1, 4)
at 121 grid points, including edges, vertices and exterior points.
Use a common fixed-point scale of two to represent half units exactly.
Subtracting the first vertex from the other points preserves orientation.
For each directed edge, the cross product gives the signed double area
with the point. In a nondegenerate triangle a point belongs to all three
inward half-planes exactly when the three signs agree, allowing zero.
The independent program compares the sum of absolute double areas to
the whole triangle. Three explicit linear inequalities supply the oracle.

Page 6475 counts from 1 to 100 and also factors the requested example
2,144. The stream uses zero between factorizations and after the last.
One program removes each divisor up to the square root of the remaining
number, the other searches anew after each division. The oracle counts
powers of primes from the sieve.

```sh
jq -r '.source' examples/rosetta/13654.json | node | node examples/rosetta/display-calendar.mjs 13654
for page in 1058 2957 6475; do
  jq -r '.sources.python' "examples/rosetta/$page.json" | python3 | node examples/rosetta/display-rows.mjs "$page"
done
```

Page 10001 counts set bits for powers of three from 3⁰ through 3²⁹.
The JavaScript reference splits a number into two 23-bit words. Its
two lists use the opposite parity of the population counts for `2n`
and `2n + 1`. The independent program splits at bit 24, counts pairs
of bits and scans the even and odd populations separately. The oracle
counts ones in the base-two representation of a BigInt.

Page 13882 emits a whole part, the digits after the decimal point,
the separator 10 and the period length. The reference starts counting
the period when the remainder is divisible by every factor of two
and five in the denominator. The independent program detects the cycle
with two moving remainders. Both stream the digits without a precision
cutoff. The oracle keeps a map of previously seen remainders and
their first positions. The demonstration uses small positive integers
so the intermediate products fit even in 32-bit profiles. Very large
numerators and denominators would need arbitrary-precision integers.
The five examples cover the 148-digit cycle of 1/149, a nonrepeating
prefix, a finite fraction, an integer and an improper fraction.

Pipe each translated program's numeric output to the same renderer.
For example, the following commands use the independent Python sources.

```sh
for page in 10001 13882; do
  jq -r '.sources.python' "examples/rosetta/$page.json" | python3 | node examples/rosetta/display-rows.mjs "$page"
done
```

## Short lists, matrices and the eight queens

Page 6686 sorts the disjoint sublist at indices {6, 1, 7}. A decimal
mask makes the order of the indices immaterial. The two programs use
pair exchanges and counting sort. Page 11624 sorts the required integer
triple and a triple containing a duplicate. The independent program uses
the sum and extrema, so the intermediate sums must fit signed 32 bits.

Page 2243 prints a count followed by all modes in increasing order for
each of [3, 1, 3, 2, 3], [4, 1, 4, 1, 2] and [2, 7, 3]. Decimal packing
allows nine positive single-digit entries. A scan per value and a
histogram agree for a single mode, a tie and a sample with no repeats.

Page 777 multiplies a 2×3 matrix by a 3×2 matrix. Page 7260 uses
[[2, 4], [6, 8]] as the left operand, first with [[1, 2], [3, 4]],
then with the scalar 2. Each group gives the sum, difference, product,
exact quotient and power in that order. Both pages stream row-major
cells. Pipe the output through `node examples/rosetta/display-matrix.mjs 7260`
or supply 777 to display the corresponding grids.

Page 2646 prints all 92 eight-queen boards in lexicographic order. Each
line gives one column per row, numbered from one. The two searches use
a stack and a decimal counter with carry. A separate recursive solver
tracks occupied columns and diagonals to generate the expected boards.

## Integer classifications

Page 950 runs Lucas–Lehmer through exponent 31, the signed 32-bit
limit for Mersenne numbers. Both searches avoid overflowing a square
by modular doubling, scanning the multiplier from opposite ends.

Page 10002 selects numbers whose binary population count is prime.
The two scans remove bits from opposite ends. To print the first 25
and the inclusive high interval on separate lines, use

```sh
jq -r '.sources.python' examples/rosetta/10002.json | python3 | node examples/rosetta/display-rows.mjs 10002
```

Page 18436 generates upside-down numbers by complementing nonzero
decimal prefixes. The other program indexes blocks of equal length in
base nine. After the first 50 results come ranks 500 and 5,000.

Page 21318 computes the first 50 Kempner numbers by factorial residues
and by cancelling common factors, with S(1) = 1. BigInt factorials check
both algorithms. Page 21324 lists the first 25 Vile and first 25 Dopey
numbers, then their paired counts through each power from 2 to 1,024
inclusive. Doubling a Vile number gives a Dopey number, so each Dopey
count equals the preceding Vile count. Page 21332 checks the first 50
Dividuus numbers. It excludes zero digit products and zero multiplicative
roots before division and uses the remainder modulo nine as an independent
check of the additive root.

## Short vectors and polynomials

The vector generator in `samples.mjs` stores the same input in opposite
orders for the two programs. A length field preserves zeros at either end.
The encoder rejects digits outside the selected base and packed values
above the signed 32-bit limit.

- Page 781 prints twice the arithmetic mean to preserve half units and
  uses −1 as the empty-vector sentinel for these nonnegative examples.
- Page 11873 gives Tukey's five-number summary in ascending order for
  four samples, including one element and an even-length sample. For
  odd lengths both halves include the median. All hinges here are integral.
- Page 14046 checks the five supplied lists followed by [3,3,3,3],
  [3,1,3,3,3] and [3,3,3]. To print the booleans use
  `node examples/rosetta/display-rows.mjs 14046` on the numeric output.
- Page 13978 differentiates each prescribed polynomial in ascending degree.
  The output lengths are 1, 1, 2, 3 and 4, with a single zero for the
  derivative of a constant.
- Page 11714 computes the polygon's area as 30 square units. Page 3854
  calculates the signed dot product directly and by polarization.
- Page 13989 rotates eleven players around player twelve. Every twelve
  output values form six pairs. Pipe the stream through
  `node examples/rosetta/display-rows.mjs 13989` for one round per line.
- Page 4363 evaluates the example polynomial at 3 with Horner's rule.
  Page 2259 divides the supplied cubic by x − 3. It prints the quotient
  coefficients in descending degree and then the remainder. The explicit
  long division and synthetic division use different coefficient encodings.
- Page 789 takes forward differences of [0,1,4,9,16,25]. Orders zero
  through three occupy six, five, four and three lines respectively.
  The binomial formula checks repeated array differencing.

## Combinatorial matrices and digit operations

Page 1239 displays the first six rows of Pascal's triangle. A nonpositive
row count would produce no rows. The independent computation multiplies
by 17 in base 16 to add neighboring coefficients without carries through
row five. Page 10579 prints three 5×5 Pascal matrices in upper, lower and
symmetric order. Page 19624 generates naturally ordered Walsh matrices
of sizes 2, 4 and 8. The tests check all pairwise row dot products.

Page 13726 stores the supplied list in tenths, including −2.3 and 5.5.
Every maximum and both endpoints happen to be integers. Each matching
pair is followed by its absolute difference in original units. The
independent search tracks tied indices in a bit mask.

Page 14356 outputs the eight-bit two's complement of each byte from 0
through 255 as an unsigned value. Page 14341 adds or subtracts one from
three packed decimal inputs. It compares conversion via decimal arithmetic
with explicit nibble carry and borrow. The printer displays the resulting
bytes in hexadecimal. To inspect these layouts, run

```sh
for page in 1239 14341; do
  jq -r '.sources.python' "examples/rosetta/$page.json" | python3 | node examples/rosetta/display-rows.mjs "$page"
done
for page in 10579 19624; do
  jq -r '.sources.python' "examples/rosetta/$page.json" | python3 | node examples/rosetta/display-matrix.mjs "$page"
done
```

## Array operations, permutations and sets

Pages 2641, 8161 and 11650 share nine pairs of arrays of positive
single-digit values. Zero terminates an array and a packed zero
represents an empty array. Concatenation and Cartesian product print
the result length before the elements or pairs. Lexicographic comparison
prints 1 for strict precedence, including a proper prefix, and 0 otherwise.
The Cartesian product starts with all four required examples, including
an empty operand on either side.

Page 149 selects even elements in input order and prints each output
length before the values. Page 10539 sorts a copy and compares it with
the original, reporting 1 for equality. Both include an empty list and
lists with duplicates. The tests run both the JavaScript reference and
the separately generated sources through the translator.

Pages 5877 and 12458 compare lexicographic successor generation with a
radix counter and occurrence counts. Each permutation occupies one line.
Four distinct digits give 24 permutations and multiplicities [2,3,1]
give 60. Page 8857 prints a permutation of three digits followed by its
sign. The two searches use adjacent swaps and cyclic rotations. Inversion
parity supplies the expected signs independently.

Page 1228 lists the sixteen subsets of {1,2,3,4}. A zero denotes the
empty set and all other lines give concatenated member digits. Page
7813 uses the same universe. For A = {1,2,3} and B successively empty,
equal to A, {2,4} and the full universe, it prints the membership vectors
of A, B, union, intersection and A minus B, each in increasing element
order. The last two flags test A ⊆ B and A = B.

## Bit streams, coordinates and integer sequences

Page 14083 prints each input bit followed by its output bit. Both
programs scan left to right with constant working space, carrying the
remaining distance or the last covered index across 22-bit blocks.
This keeps the width independent of integer size. The fixtures use the
four nibbles and four 66-bit examples. Run `display-rows.mjs 14083` on
the stream to align each input above its result, preserving leading zeros.

Page 18894 prints centroid coordinates in thousandths, using exact
integer sums for all five point sets. Run `display-rows.mjs 18894` to
recover the decimal tuples. Page 8600 prints row-major identity matrices
of orders 1, 3 and 5 for `display-matrix.mjs 8600`.

Page 12074 traverses the seven ranges of the PL/I loop and prints the
absolute-value sum and the bounded product. Page 12679 uses Wilson's
theorem to classify every integer from −4 through 50, with 1 for primes
and 0 otherwise.

Page 2820 prints the first twenty Hamming numbers followed by the
1,691st. The JavaScript program counts products up to a candidate bound
to select each rank. The Python program strips factors for the first
twenty terms and enumerates all representable products to confirm the
last rank. The millionth term requires arbitrary precision, outside
the shared signed 32-bit profile.

Page 9736 selects the ten ranks of the required vector in descending
order. Each rank starts from the original values. The first implementation
takes the leading pivot and builds two partitions. The second takes the
trailing pivot and packs the lower and upper partitions at opposite ends of
a single buffer. The pivot leaves at most nine digits to pack. Explicit
partition lengths preserve the zero. A descending numeric sort supplies
the expected ten lines.

## Decimal sequences

Page 1967 groups runs from opposite ends of each number. It prints
the first eight terms from 1 through 1113213211. The next term
exceeds the signed 32-bit range of the smallest target. A text pattern
over the previous term provides an independent check.

Page 8982 prints decimal and Zeckendorf values on alternating lines
from 0 through 20. Both programs subtract the greatest usable Fibonacci
number. One walks the sequence backwards and the other recomputes
the weights. The expected rows enumerate strings of bits that contain
no adjacent ones.

## Count the coins

[Page 7977](../7977.json) counts 242 ways to make a dollar with
pennies, nickels, dimes and quarters. The second and third output lines
give the optional six-coin count for $1,000 in base one billion. Join
the high word and nine low digits to get 13,398,445,413,854,501. This
exceeds the range of consecutive integers in a JavaScript number.

The [fixture builder](change.mjs) verifies the answer using a table of
arbitrary-precision integers. Both portable solutions use the fact that
each coin divides a dollar. Remove full dollars of each denomination.
The remaining coins of each type are worth less than a dollar. Convolving
their possible values gives 1, 287, 985, 325 and 2 choices that total
0, 1, 2, 3 and 4 dollars respectively. Taking a cumulative sum for each
of the six denominations restores the full-dollar groups. At whole
dollars the result is a polynomial of degree five. Each remainder
of value j contributes the binomial coefficient C(n − j + 5, 5),
which vanishes for 0 ≤ n < j ≤ 4. The other solution computes the
first six small counts and advances the difference table to n = 1,000.
Both solutions propagate carries after each addition.

## Consolidation, lists and bit operations

Page 8696 consolidates sets by growing connected components and,
independently, by merging labels. Output masks use the letters A, B,
C, D, F, G, H, I, K in order from the low bit. Page 12227 reports
normalized intervals in tenths using all five input groups. One
implementation extends each interval to a fixed point and the other
sweeps the endpoints. Both keep touching ranges together.

Page 1130 packs each non-continuous subsequence of [1,2,3,4] into
one decimal number. Page 13945 prints every intermediate list from
length nine down to one in insertion order. The two implementations
use a queue and a mask of active indices. Page 11912 draws five
levels of the Cantor set using 81 ASCII codes per level.

Run `display-rows.mjs` with page ID 8696, 12227, 13945 or 11912 and
pipe the corresponding output into it to see the sets, intervals,
lists or drawing.

Page 5099 prints binary sums for (0,0), (1,1), (9,5), (5,10), (13,7),
(15,1), (15,15) and (8,8), omitting leading zeroes. The carry from
each full adder feeds the next. Page 11513 prints each encoded value
followed by its decimal reconstruction, starting with 10 in base −2,
146 in base −3 and 15 in base −10. Additional cases exercise zero,
one and internal zero digits.

## Combinatorial counts and searches

Page 21574 prints two independent region counts per circle, in order
from 1 through 20 points. The reference uses the quartic formula and
counts chords and intersections. The second program uses Pascal's
recurrence and finite differences.

Page 14271 counts legal lantern removals for column heights [1,2,3],
[1], [2,2], [4,1,1], [2,2,2], [1,1,1,1] and [3,1,2,2]. Each input
starts with the column count. The programs use binomial insertion and
multinomial counts respectively.

Page 11028 builds a singly even magic square of order six. The reference
indexes the odd subsquare directly, while the independent program walks
the Siamese path. Run `display-matrix.mjs 11028` on the output to view
the rows. Each row, column and main diagonal sums to 111.

Page 1528 prints the counts of panacea, ichor and gold, then the total
value. Among the four maximizing solutions it selects the lightest.
Page 7321 prints the floors of Baker, Cooper, Fletcher, Miller and Smith.
The Python permutation search permits changes to any of the clues by
editing the final predicates for five tenants on five different floors.
The JavaScript version also encodes clues in the loop bounds.

## Traversals and representations

Page 2326 emits the nine nodes in preorder, inorder, postorder and level
order. It compares an explicit stack and queue with traversal by heap
indices. Page 3026 uses A = 1 through D = 4 for the missing permutation.
It compares arithmetic on four-digit codes with parity in each column.

Page 6710 examines every string of up to three bracket pairs with equal
numbers of opening and closing brackets. It prints the pair count, a
mask with the first symbol at the low bit (1 for an opening bracket),
and a flag with 1 for balanced. The empty string is balanced.

Page 13975 emits the numerator and denominator for all 36 ordered
Jaccard indices, in row order from A through F. Each ratio retains the
intersection and union sizes. The empty pair uses the convention
J(∅,∅) = 1, encoded as 1/1.

Page 14318 prints the arithmetic derivatives of −99 through 100.
Each repeated prime contributes a separate term. The expected rows
come from a table built with the product rule.

## Puzzle and probability calculations

Page 10337 emits one peg number per hole, A through H. Consecutive
pegs form a path using only unconnected pairs. D and E each have only
one available neighbor, so they must be endpoints. The JavaScript
search starts at D. The second program fixes both endpoints and their
neighbors, then searches the remaining assignments.

Page 10496 emits four integers per dice game. The first pair represents
the number of strict wins for player one and the second pair represents
the total possible outcomes, including ties. Recover each count with
`10000 * high + low` to obtain the exact probability as a fraction.
The expected rows come from convolving individual die distributions.
For the first game, nine four-sided dice can never total more than 36.
The point distribution skips these impossible scores before multiplying
binomial coefficients. Otherwise an intermediate product exceeds signed
32-bit range even though the terms would cancel. Run
`bun experiments/issue-57-session/check-c-arithmetic.mjs 10496` to check
both C implementations with undefined behavior sanitization.

Page 9237 emits the continued fraction terms of 37/22, 51/14 and 11/14
in blocks of 4, 5 and 5, followed by ten terms each for 1/√2 and
(1 + 1/√2)/2. The reference transforms one input term at a time.
The independent program transforms adjacent convergents and checks
that both endpoints agree on every reported term.

## Shortest paths, resources and collections

Page 8223 uses vertex numbers 1 through 6 for a through f. Each
two-digit row records a directed edge of the shortest-path tree, in
the order Dijkstra's algorithm settles vertices. The last two rows
give the paths to e and f as sequences of vertex digits. The six
distance labels use base 32, reserving 31 for unreachable vertices.
All shortest paths in this example cost at most 26.

Page 9301 tests the original resource allocation followed by three
independent requests for one unit of B, one per process. A 1 means
that a safe completion order exists. A greedy release simulation
and a search over all six possible orders agree.

Page 428 supports nine decimal digits on a stack. The stream contains
pop results and empty flags, with 1 for empty. Tests include a zero
element, repeated values and a full stack. The reference keeps a
sentinel below the elements. The second program tracks the next free
position separately.

Page 2822 uses 1 through 5 for John, Bob, Mary, Serena and Jim. Zero
ends each symmetric difference. Both supplied examples produce
Serena and Jim, even when names repeat. Two additional cases test
equal sets in different orders and a list paired with an empty set.

## Exact algebra

Page 19840 emits the four polynomial coefficients in ascending order,
each multiplied by six to preserve the exact fraction. Evaluating at
1, 2, 3 and 4 and dividing by six gives 1, 4, 1 and 5.

Page 13049 compares two seven-product formulas on four pairs of 2×2
matrices. The expected products use ordinary row-by-column multiplication.
Page 11886 inverts the 3×3 matrix with rows (1, 2, 1), (1, 3, 2) and
(0, 1, 2). The successive pivots are one, so elimination is exact without
division. Each augmented row uses six base-20 digits biased by ten.
Both matrix tasks print in row-major order.

Page 20279 emits numerator-denominator pairs for all convergents of
415/93 and 649/200, then seven apiece for √2, √5 and the golden ratio.
The seven-term bound keeps the squared coefficients in the independent
surd comparison within signed 32-bit arithmetic.

## Weighted graphs and colouring

Page 10831 prints source, target and signed distance for all twelve
nontrivial pairs in the supplied graph. The reference visits pivot
vertices in ascending order and updates rows. The independent solver
visits them in reverse and rebuilds columns.

Page 12781 prints vertex, edge and colour counts for each of the four
examples. Each edge follows as its lower endpoint, higher endpoint and
their respective colours, ordered by higher then lower endpoint. Input
order and edge direction have no effect on adjacency. Vertex 3 in the
first example is counted even though it belongs to no edge.

Page 21131 uses the complete undirected graph on four vertices. Costs
1 through 6 identify edges 12, 34, 14, 23, 13 and 24, respectively.
The first round selects 12 and 34. The next connects them using 14.
The output lists each selected cost once and then their sum.

Page 21137 uses a four-city directed cost matrix. The two subset
recurrences solve the tour in opposite directions and print its cost
and five vertices including the return to zero. A separate enumeration
checks the optimal tour.

## Cellular automata, sieving and synthetic division

Page 1412 prints ten generations beginning with the 20 cells
`01110110101010100100`. Page 1415 prints the initial 3×3 blinker and
three updates, then a 5×5 glider and four updates. Both programs
encode each row as an integer, with the leftmost cell in bit zero.
Off-grid cells are dead.

Page 580 stores a bit for every integer through 29. One sieve clears
multiples from the square of each prime and the other marks composites
from twice each prime. Neither skips even candidates.

Page 10663 divides x³ − 12x² − 42 by x − r for r from 3 down to −1.
For each divisor the three quotient coefficients in descending order
are followed by the remainder. The second program checks each prefix
of the dividend independently.

## Row reduction, statistics and discrete examples

Page 1645 reduces the supplied 3×4 matrix with pivots 1, −1 and −1.
The second program performs forward elimination and then clears
the entries above the pivots. Each row uses four base-64 digits,
biased by 32. The result is printed in row-major order.

Page 3839 returns the root mean square of 1 through 10 in thousandths,
rounded to the nearest integer after scaling. Integer bisection and
Newton iteration agree on 6205.

Page 12578 prints twenty numbers for each supplied wheel group.
A direct rotation maintains shared wheel state. The independent
calculation derives each wheel's position from its prior visit count.

Page 11514 prints x followed by ten times y for each surviving point.
Points 2 and 6 tie in the first split, so both implementations keep
the earlier point. The depth-first version uses a stack of pending
right endpoints. The other refines the retained segments in passes.

Page 8460 checks six complex 2×2 matrices, including unitary,
Hermitian and non-normal examples. Each result starts with the
adjoint in row-major order, with the real part before the imaginary
part. Three flags follow for Hermitian, normal and unitary input.
The reference compares the two Gram matrices. The independent
calculation uses their difference and the fact that unit-length
vectors over the Gaussian integers have a single nonzero entry.

## Finite decimal inputs and real roots

Page 7275 treats the three example decimals as finite. It also checks
zero, 0.125, 7.2 and 1. Each pair is a reduced numerator and denominator.
The reference uses Euclid's algorithm and the independent program
removes factors of two and five from both components.

Page 9255 converts 21, 0, 273.15, 373.15 and 310.15 kelvin. Each group
gives Kelvin, Celsius, Fahrenheit and Rankine in hundredths. Page 11520
uses the eight required pairs of bearings, with the angular differences
in ten-thousandths of a degree. Both input bearings have the same shift
of 180 degrees, which cancels on subtraction.

Page 975 searches from −3 to 4, pairing each root with 1 for exact.
The three distinct zeros found account for the full degree of the cubic.
Page 13071 emits the integer digit then seven decimal digits of the
square root, without rounding, for 2, 3, 7, 9 and 0. One digit search
starts at nine and the other subtracts successive differences of squares.

## Scaling, averages and rational terms

Page 6328 maps half-unit steps from [0, 10] to [−1, 0] in hundredths.
Page 12786 measures major arc lengths in units of π/180. Its examples
include the given radius and angles, swapped endpoints, a crossing of
zero degrees, a semicircle and a full turn at coincident endpoints.

Page 8486 reports the arithmetic–geometric mean of 1 and 1/√2 to the
nearest thousandth. The two programs use scales of 40,000 and 20,000
to keep products and square-root iterations within signed integers.
Page 2242 tests seven nonempty vectors of half-integers and integers.
Each median is reported in quarter units, including the average of
distinct central values in even-length vectors.

Page 9231 expands the eighteen specified fractions in order. A −1
separates expansions. The first coefficient for −151/77 is −2.
The caller keeps the current numerator and denominator and asks
for one coefficient per call.

Page 1484 solves x² − Bx + C with (B, C) equal to (10⁹, 1), (5, 6),
(2, 1), (0, 9) and (4, 13). Each root is a triple giving the real
numerator, imaginary numerator and positive denominator. The first
case rounds the large root to 10⁹ and computes the small one from
their product to avoid cancellation. The other cases are exact.

## Convergence and triangles

Page 11917 evaluates e in millionths by a nested series and by reciprocal
factorials. Page 18720 gives the numerator and denominator of the first
golden ratio approximation meeting the specified tolerance, the iteration
count, and the signed error in ten-millionths. A digit extraction of √5
and a later Fibonacci ratio provide separate error checks.

Page 2446 computes the square and cube roots of 2, the fourth root of 81,
the fifth root of 32, the cube root of 15.625 and the fourth root of 2.
Each pair gives a truncated numerator and its decimal scale. The
reference uses Newton iteration and the other program uses bisection.

Page 12086 prints each angle in degrees, the triangles in order and
their count. Each triple lists adjacent sides in ascending order and
then the opposite side. All sides are between 1 and 13 inclusive.
The oracle checks each unordered multiset of three lengths once.

## Complex transforms

Page 788 prints the roots of orders 1, 2, 4 and 8 in increasing
counterclockwise angle. Each triple (x, y, d) means (x + iy)/√d.
Rotating by one eighth of a turn and constructing each point
independently from its quadrant give the same exact values.

Page 6674 performs a four-point radix-two FFT on two complex
sequences and an impulse. Page 13601 transforms 2, 3, 5 and 7,
then applies the inverse to recover those samples. Both pages
report real and imaginary parts in pairs. The four-point phases
are quarter turns, so all components are exact integers.

## Means and cooling

Page 3835 computes the arithmetic, geometric and harmonic means of
1 through 10 in hundredths and prints 1 if they are ordered. Its
two numerical searches for the geometric mean are checked against
exact tenth powers at the adjacent rounding boundaries.

Page 6758 applies Euler's method to the supplied cooling problem.
Each record gives the step size, elapsed seconds, Euler temperature
and analytical temperature. Temperatures use tenths of a degree
Celsius. The step sizes are 2, 5 and 10 seconds, with every step
from zero through 100 seconds included. One analytical calculation
uses a series and repeated squaring, and the other applies a fixed
exponential factor at each step. The oracle uses the closed forms
of the Euler recurrence and the differential equation.

## Linked records

Addresses are one-based decimal digits with zero reserved for null.
Pages 458 and 491 print each version of a mutable record as a payload,
an optional previous address and the next address. The two programs
store payload and addresses at opposite ends of the record.

Pages 589, 2691 and 18521 use six addressable records with payloads
7, 0, 9, 4, 2 and 4. Their links run through addresses 4, 6, 2, 1, 5
and 3. The first page prints payloads from head to tail. The second
also walks back from the tail. The last reverses the links and prints
the resulting traversal. The reference rewrites links in place and the
other program builds a fresh column of next addresses.

Pages 460 and 518 insert C between A and B. Pages 11475 and 13052
remove C from that position. Addresses 1, 2 and 3 stand for A, B and C.
All three records print in address order, including detached records.
Each prints its previous address if doubly linked, then its next
address. The reference patches affected fields and the other program
reconstructs the reverse map from the changed forward links.

Page 1605 inserts after addresses 0, 1, 3, 0, 1 and 2, using 0 to
prepend. Each request prints 1 on success and 0 if rejected. The third
request names a predecessor that does not yet exist. Assigning a fresh
address on every successful insertion prevents cycles. The final two
walks print addresses from head to tail and back again.

## Queues

Pages 594 and 1619 use FIFO queues of up to eight decimal digits.
Commands 0 and 1 test emptiness and pop respectively. A command d + 2
pushes d. Queries print 1 for empty and 0 otherwise. Pops print the
oldest digit, with −1 reserved for underflow. The two programs keep
the oldest digit at opposite ends and preserve zero entries.

Page 7564 prints pairs of priority and task ID, highest first. IDs
1 through 5 mean Clear drains, Feed cat, Make tea, Solve RC tasks
and Tax return. The reference reserves one decimal slot per priority.
The five distinct levels in the example fit in a signed 32-bit word
and bound the work per operation to five slots. Tied priorities are
outside this example. The other program stores priorities by task ID
and scans for the current maximum on each pop.

## Trees

Page 13380 includes all six example inputs in statement order. Zero
opens a list, −1 closes it and positive entries are leaf values. The
reference stores a sequence of ternary digits for open, leaf and close
events. Each leaf holds its own nesting depth implicitly. The largest
example needs 18 ternary digits. The other algorithm streams changes
in depth directly.

Page 12597 stores the tree as balanced parentheses plus a column of
node IDs. IDs 1 through 7 mean RosettaCode, rocks, code, comparison,
wiki, mocks and trolling. In the printed nest form an ID opens a node
and 0 closes it after all children. The indent form prints depth and ID
pairs with root depth 0. Output consists of the original nest form,
indent form, reconstructed nest form and 1 for equality. The programs
process opposite ends of their encoded words. The digit columns allow
arbitrary ordered shapes of up to nine nodes with single-digit IDs.

## Collections and dictionaries

Page 128 builds an ordered collection and prints its size and entries,
including repeated values and zero. Pages 130, 144 and 2457 use keys
0 through 7 and values 0 through 8. The reference uses the identity
hash for this finite key domain, with a decimal digit per bucket and
zero reserved for absence. The second program scans key-value pairs
newest first. Page 130 pairs two equal-length input arrays, page 144
updates a key, and page 2457 prints key-value pairs in key order,
then keys alone and values alone.

## Reproducible simulations

These simulations use seed 14 and the recurrence
(25173 × state + 13849) modulo 65536. For n outcomes, each accepted
bucket has width floor(65536 / n). Samples beyond the last complete
bucket are discarded. Every multiply-add fits signed 32-bit arithmetic.

Page 12014 rolls four dice per attribute, discards the lowest, and
retries until both requirements hold. It prints the total followed
by all six attributes in order. The first candidate fails the count
of scores at least 15. Page 2239 fills two rows of five cells and
stops both loops at the first 20, including it in the output.

Page 1316 reports the number of games and wins from staying and
switching on the same 1,000 games. Each draw selects among 18 equally
sized buckets for prize door, first choice and host tie-break.
Page 1391 samples the 4096 by 4096 grid inside a square centered on
the circle. Each triple gives sample size, numerator and denominator
of the estimate of π. The sample sizes are 10, 100 and 1,000.

## Variable-length integers and Euler's constant

Page 5978 encodes 2097152 and 2097151 as big-endian seven-bit groups.
Each result prints byte count, octets in transmission order, decoded
integer and 1 for equality. The first octet occupies the low byte of
storage. This keeps both encodings in range even with four octets.

Page 14019 prints the Euler–Mascheroni constant rounded to five
decimal places as numerator and scale. The reference corrects a
32-term harmonic sum and computes log(2) with the inverse hyperbolic
tangent series. The other program combines harmonic sums at 128 and
256 terms and computes log(2) with the series for −log(1 − 1/2).

## Exact matrix examples

Page 8493 solves 3x + 9y = 33, 2x + y = 7 and then 4x + 2y = 24,
x + 5y = 15. Scaled partial pivoting selects opposite rows for the
two systems. The programs use the maximum and sum of each positive
row's coefficients as scales, then eliminate and back substitute.
The divisions are exact.

Page 8801 prints determinants and permanents of two dense 3 × 3
matrices and two basis permutations. The final determinants are the
Levi-Civita symbols for an odd and an even permutation. The programs
use Sarrus' diagonals and first-column expansion.

Page 10908 solves the supplied system by Cramer's rule, printing
w, x, y and z. One program expands the five determinants by pairs of
columns. The other constructs all 24 permutations and their signs by
selecting each successive column from the unused columns.

## Selection and shuffles

Pages 7596, 2101 and 11397 reuse the 16-bit generator above. The first
prints ten zero-based indices and their selected elements from the list
5, 9, 0, 9, 3, 7. The two shuffles print length and contents for the
empty list, the first one, two and three multiples of ten, and 11
through 22. Knuth allows a self-swap and Sattolo excludes it. The
reference swaps positions directly. The second program records the
swap partners in mixed radix and traces each output position back to
its input. Even the largest swap code is below 12 factorial.

## Historical sequences and hourglasses

Page 7355 prints ten outputs each from the specified BSD and Microsoft
recurrences, both seeded with 1. One implementation splits the state
at bit 15 and the other uses three base-2048 digits. Both reduce the
products before reconstructing the 31-bit state. The oracle computes
the recurrences directly with arbitrary-precision integers.

Page 13332 starts both hourglasses and searches up to three further
turns at emptying events. Each pair is a minute and an action. A 1
flips the four-minute glass, a 2 flips the seven-minute glass and a 3
flips both. The last output is the measured time. The reference skips
between events and the second program simulates individual minutes.

## Truth assignments and circle centers

Page 8953 prints each consistent assignment as twelve bits in
statement order. The solvers choose different sets of five bits,
derive the remaining bits and retain only self-consistent choices.
The optional near misses are excluded.

Page 9455 uses the five supplied cases in order. A status of 0 means
no circle and −1 means infinitely many. Status 1 denotes a diameter
and −2 denotes collapse to a point. Both are followed by the center
coordinates scaled by 20,000. Status 2 is followed by six integers
x, y, a, b, p, q. Its two centers are exactly
((x, y) ± (a, b)√(p/q)) / 20,000. Their radii are the input radii.

## Cellular automata

Page 5285 prints a three-by-three forest interior at initialization
and after each of ten simultaneous updates. The boundary remains
empty. Values 0, 1 and 2 mean empty, tree and fire. The initial tree
probability is 1/2, growth is 1/4 and spontaneous ignition is 1/10.
Starting at seed 47, each cell uses the next value of (141s + 97)
modulo 1000 in row order. The programs use a ternary board with
squared distances or separate tree and fire masks with row and
column bounds. Both include diagonal neighbors.

Pages 9970 and 12507 prefix every displayed row with a 1 to preserve
leading zeros. Page 9970 runs two eight-cell rings for eight displayed
generations. Rule 30 starts at 10000000 and rule 110 starts at 10010010.
The rule lookup accepts all 256 rules. The two programs read opposite
ends of the binary state word and wrap both boundaries. Decimal row
output limits this representation to nine cells per row.

Page 12507 uses the three supplied five-by-five grids with center piles
of 4, 6 and 16. Each cell has five bits of storage, enough for all the
grains in the largest case. Grains leaving the grid are lost. One
program topples as many times as possible at a cell, scanning from
the top left. The other rotates rows and processes one collapse at a
time in reverse order. Both stop after a pass without a collapse.

## Sampled data

Pages 5737, 13821 and 13900 use the seeded 16-bit generator described
above. The first prints 100 pairs from the integer annulus with radii
10 through 15, using rejection sampling. The second keeps the first
occurrence of each number from 1 to 20. The third generates 1,000
digits, starting with a nonzero digit for this seed, and reports the
largest and smallest five-digit windows. Windows beginning with zero
do not represent five-digit numbers.

Page 10027 samples the initial live cell on a twelve-cell ring before
each rule 30 update. The 80 samples form ten bytes, most significant
bit first. The reference looks up rule bits and the second version
recognizes neighborhood codes 1 through 4 directly.

## Chess960 and digit positions

Page 13869 maps valid Chess960 back ranks to their Scharnagl numbers.
The four inputs are QNRBBNKR, RNBQKBNR, RQNBBKRN and RNQBBKRN.
The last two differ only by a queen and knight swap. The boards use
base 6 with B, Q, N, R and K encoded as 1 through 5, starting at
the least significant digit. One program counts preceding knight
pairs and the other enumerates all ten masks.

Page 6773 prints the first ten van der Corput terms in base 2 and
then in base 3. Each term occupies two rows, the reversed digits as
a numerator and the matching power of the base as a denominator.
The independent solution assigns decreasing weights to the digits.

Page 13001 reads the spellings `12.345`, `12.3450`, `0.0040`, `17`
and `0.0` so trailing zeros count toward the precision. The decimal
point is digit 10 in packed base 11. The forward scan uses a high
sentinel of 1. The reverse scan counts places before the point.

## Ordered partitions

Page 6670 generates all partitions for the requested sizes (2, 0, 2).
Each output digit names the block of the corresponding element.
For example, 1313 places 1 and 3 in the first block, leaves the second
empty and places 2 and 4 in the third. The reference iterator accepts
a packed list of sizes, first size in the units place, with a sentinel
1 above the last digit. It takes the previous result, starting at 0,
and returns 0 at exhaustion. Use one to eight blocks and one to nine
elements so labels and counters fit signed 32-bit integers.
The independent program chooses the two members of the first block
and assigns the remaining elements to the third.

[Continue with neighborhoods, records, primes and random numbers](more-searches.md)

## Empirical distributions and probabilities

[Page 9288](../9288.json) packs the decimal text `1223334444` in
one integer. Both programs extract the digits and compute Shannon
entropy by iterative squaring. One accumulates log₂(10/count) for
each position. The other computes −log₂(count/10) once per symbol
and multiplies by the count. There are 24 fractional bits, and the
output unit is 0.00001 bits per symbol. The check against floating-point
logarithms yields 184644, or 1.84644 bits per symbol.

[Page 9530](../9530.json) compares observed and theoretical frequencies
per thousand for leading digits 1 to 9. Each pair prints the count among
F₁ through F₁₀₀₀ (including both initial ones) followed by the rounded
prediction from Benford's law. The programs keep the leading digits
of adjacent terms together by re-scaling both terms on overflow.
One truncates and the other rounds. The [oracle](benford.mjs) computes
all 1,000 terms exactly using BigInt. Neither approximation is intended
for extrapolation beyond the checked range.

## Five-adic addition

[Page 13383](../13383.json) prints five base-5 digits each for 1/2,
1/3 and their sum, least significant digit first. The final two numbers
are the numerator and denominator reconstructed from the sum modulo 3125. For these inputs, the first positive multiple whose residue
is at most 39 gives the reduced answer 5/6. The bound is below
√(3125/2), and both the numerator and denominator fit within it.

## Estimating times

[Page 13801](../13801.json) prints the projected fourth race result as
pairs of horse numbers (A = 1 through J = 10) and finish times in tenths
of a second. The calculation accumulates gaps from the preceding horse
in each race. One pound, half a length and one tenth of a second are
equivalent. The correction for F's slow start is four pounds. I wins in
95.4 seconds. B and D tie at 96.5 seconds and print in alphabetical order.

[Page 14047](../14047.json) estimates the total time saved over five years
using 365 days, 52 full weeks and 12 months per year. Each of nine rows
covers 50 times daily, five times daily, daily, weekly, monthly and yearly,
with each cell printed in seconds on its own line. The savings per use
are 1, 5 and 30 seconds, 1, 5 and 30 minutes, 1 and 6 hours, then 1 day.
Zero marks a saving that exceeds the interval between uses.

## Bit positions and integerness

[Page 8217](../8217.json) prints the least and greatest set bit in each
power of 42 that fits in 32 bits and each power of 1302 that fits in 64
bits. Both start at exponent zero. [The JavaScript example](../set-bit-bounds.mjs)
uses an unrolled binary search for unsigned 32-bit words and a binary
search over the specified width for positive BigInts. The right indices
start at zero at the least significant bit. The left indices count from
the opposite end. Zero and out-of-range inputs have no valid answer.
`Math.clz32` is a built-in alternative for locating the highest bit of a
nonzero 32-bit value. The [portable inputs](set-bit-bounds.mjs) split words
into 16-bit parts for targets with only signed 32-bit arithmetic.

[Page 10218](../10218.json) prints an exact test and a test with tolerance
0.00001 for each sample. [The Python example](../integerness.py) accepts
integers, fractions, decimals, floats and complex values. It compares the
stored value with the nearest integer, so earlier rounding is irreversible.
NaN and infinity fail both tests. The [portable inputs](integerness.mjs)
use integer magnitudes, a denominator and a decimal exponent. The imaginary
component is integral. A zero denominator marks a nonfinite value. The
algorithms reduce the coefficient before multiplying by ten, so even
−2.1 × 10¹²⁰ needs no large integer conversion.

```sh
node examples/rosetta/set-bit-bounds.mjs
python3 examples/rosetta/integerness.py
bun experiments/issue-57-session/build-integer-search.mjs --check 8217 10218
```

[Page 7687](../7687.json) exercises all nine pairs of false, maybe and true.
[The Python type](../trit.py) overloads `~`, `&`, `|`, `>>` (implication)
and `^` and supplies `equivalent`. Python reserves `and`, `or` and `not`
for truth testing. Converting maybe to a boolean raises an error. A chain
of conditions can stop at the first failure and still distinguish pending
checks from a definitive pass. The [portable programs](logic.mjs) use
ordered trits and balanced trits respectively. They print the six columns
of the truth table as integers from 0 to 2, one per line.

```sh
python3 examples/rosetta/trit.py
python3 experiments/issue-104/check-new-contracts.py 7687
```

## Exponentiation

[Integer exponents](../exponentiation.py) multiply by successive squares
and overload `**` for the same integer and floating bases. The independent
programs for page 959 compute the numerator and denominator of 1.5 raised
to the fifth power separately. They print 243 and 32 for that case.
[Exponentiation order](../exponentiation-order.py) labels the default
and explicit groupings on page 10021. The [portable tests](exponentiation.mjs)
compare the three values with repeated multiplication.

```sh
python3 examples/rosetta/exponentiation.py
python3 examples/rosetta/exponentiation-order.py
bun --smol experiments/issue-104/probe-modular.mjs 959 10021
```

## Engel expansion

Run `python3 examples/rosetta/engel.py` to expand the three decimal
approximations of π, e and √2 and their high-precision counterparts.
[The native example](../engel.py) converts each decimal directly to
a fraction and recovers the exact input from every digit, displaying at
most thirty. The [portable programs](engel.mjs) print all the digits of
the three shorter inputs followed by a zero after each list. The second
algorithm keeps the high and low parts separate so doubling the remainder
fits signed 32-bit arithmetic.

## Goodstein sequence

[The task text](https://rosettacode.org/wiki/Goodstein_Sequence) places
a zero before the seed and would next require base one. The
[linked sequence](https://oeis.org/A266201) starts with the seed at
index zero and first changes base two to base three. The
[Python example](../goodstein.py) prints both conventions, applying
the same base changes after the seed and retaining zero once reached.
Each section has eight rows of ten values and the diagonal from 0 to 16.

The [portable examples](goodstein.mjs) use the OEIS offset. The initial
80 outputs contain the first ten terms for seeds 0 through 7, including
their diagonal entries. The remaining six integers give the quotient
and remainder of each diagonal entry for 8, 9 and 10 divided by one
million. This keeps both output fields within signed 32-bit range.
The native test independently checks both 16th entries using the 27
powers produced by the first base change.

```sh
python3 examples/rosetta/goodstein.py
bun --smol test js/tests/rosetta-integer-search.test.js -t 'Goodstein|20290'
```
