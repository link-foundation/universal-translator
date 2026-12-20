# Numerical and graph algorithms

These examples use the [integer search framework](README.md).

## Stability and filtering

Page 21200 classifies the 117 quadratics 4z² + bz + c, with b from
−6 to 6 and c from −4 to 4, in that order. The programs use the
endpoint inequalities and the reduced Jury row respectively. The
oracle uses the quadratic formula. A 1 means both roots have modulus
strictly below one.

Page 21201 expands (s + p)(s² + qs + r) with p from 2 to 4, r from 1
to 4 and q from −2 to 3, in that order. The Routh first column
and the leading Hurwitz determinants classify all 72 cubics. The
factorization independently predicts stability exactly when q > 0.
A zero first-column entry fails strict stability for this family.
Neither stability example handles arbitrary polynomial orders.

Page 11521 filters all 20 specified samples, starting from rest.
The programs round inputs to ten-millionths and use the limiting
coefficients 1/6, 1/2, 1/2, 1/6 with second-lag feedback −1/3.
One updates three transposed delay states in units of 1/60000000.
The other stores the last three inputs and last two outputs directly.
The signed output is in hundred-thousandths and agrees at every
sample with the full supplied decimal coefficients and inputs.

## Matrix sums and rank queries

Page 21247 uses the pinned permutation definitions on the single
four-by-four matrix M(i,j) = 2j(i²+j²) for indices 0 through 3.
It is neither symmetric nor skew-symmetric, so both results are
nonzero. One program combines the two orientations of each edge
in each perfect matching. The other evaluates all 24 permutations
with the sign of the product of pairwise differences. Factoring
two out of each entry leaves a final divisor of two.

Page 21206 builds the two levels for [2,3,1,1,0,2,1,3]. For each
prefix length 0 through 8, the programs report the ranks of 0, 1, 2
and 3 in that prefix. One indexes the low-bit prefix sums after
stable partition, using three bits per sum because only five
symbols are odd. The other keeps the partition as two bit streams,
consuming the next symbol in the indicated stream as the prefix
advances. Direct occurrence counts supply the oracle.

## Awakening counts and Eulerian circuits

Page 13613 runs 1024 trials with the seeded 16-bit generator.
A high bit of one gives heads and one interview. Tails gives two.
The output is the number of heads interviews, total interviews and
their ratio in basis points rounded down. The programs count
interviews directly or derive them from the number of tails.

Page 20729 runs Hierholzer's algorithm on the two directed input
graphs named on the page, both connected and balanced. The programs
scan a marked edge list or pop destinations from adjacency queues
in the supplied order. Their circuits start at vertex zero and
contain four and eleven vertex labels including the returning zero.
The trail uses at most eleven base-seven digits, below 2³¹.

## Truth values and bytes

Page 653 uses integer bits as the logical type shared by all profiles.
For input pairs 00, 01, 10 and 11 it emits one packed value whose
bits, starting at weight eight, are AND, OR, NOT of the first bit and
XOR. The programs use arithmetic identities or conditional branches.

Page 654 takes the bytes 0, 1, 42, 85, 128, 172, 221 and 255 paired
with counts 0 through 7. Each yields AND, OR, XOR, NOT, left shift,
logical right shift, arithmetic right shift, left rotation and right
rotation, all as unsigned byte patterns. Native byte rotations are
unavailable in the common integer subset. The programs use powers
of two or repeated one-bit shifts with explicit sign extension.

## Shortest paths and traveling tours

Page 21132 uses the directed edges (0,1,3), (0,2,2), (1,2,−2),
(2,1,3) and (2,3,2). Emit the distance matrix in row order, using
99 for infinity. Johnson's initial sweep starts with a common bias
of eight in place of the extra source. The program uses packed
four-entry scans for Dijkstra's minimum and restores the original
distance scale. This fixed-size implementation makes no asymptotic
heap-performance claim. Independent Bellman-Ford sweeps and a
Floyd-Warshall oracle check every cell.

Page 21116 specializes Christofides' algorithm to four-vertex metrics
with a star as the unique minimum spanning tree. The three spokes
from vertex zero and the three opposite edges have weights
(3,4,5)/(8,6,6), (4,4,4)/(5,7,6) and (5,5,4)/(8,8,6). Each spoke
is the cheapest edge crossing its leaf cut. All four degrees are
odd. Pair zero with the leaf giving the cheapest total matching
and join the two remaining leaves. The Euler tour visits the paired
leaf and returns to zero before the remaining triangle. Shortcut the
repeated zero. Both programs emit the closed tour followed by its
weight, accumulated edge by edge or as two opposite-edge sums.

## Finite sums and cubic roots

Page 977 sums all 1000 reciprocal squares, rounding each term to
billionths and reporting the result in millionths. The programs use
opposite orders and either direct squaring or odd differences.
The largest total stays below 1.65 billion. A floating-point sum
with only final rounding verifies the reported digits.

Page 20222 uses the supplied triangular matrix and a second real
matrix with rows (0,1,0), (1,0,0), (0,0,2). Emit the four monic
characteristic coefficients in descending order, followed by each
eigenvalue and its residual with multiplicity. Both inputs have
integer roots between −3 and 3. Exact evaluation and factorization
establish zero error here, including at the repeated root. One
program uses derivatives to determine multiplicity and the other
uses repeated synthetic division.

Page 8329 specifies a circulant graph on vertices 0 through 16 by
the sixteen nonzero offsets from vertex zero. The final bit flags
any monochromatic four-set. Circular distances 1, 2, 4 and 8 give
the edges. Equivalently, d⁸ modulo 17 is one for those eight signed
offsets and sixteen for the others. Translation sends one vertex to
zero. Repeated doubling permutes each color class transitively, so
the second program need only check sets containing (0,1) or (0,3).
The regression independently checks all 2380 sets.

## Romberg integration

Page 21257 integrates exp(x) from −3 to 3. The programs read a
fixed grid of paired samples exp(x) + exp(−x) at positive multiples
of 3/16, with a single center sample. Each is scaled by 3000000
and rounded once. One program sums every trapezoid grid anew, the
other refines the previous estimate with new midpoints only. Both
perform Richardson extrapolation and output diagonal estimates in
hundred-thousandths for 2, 4, 8, 16 and 32 intervals. All five agree
at that precision with a table using unrounded samples.

## Hypercomplex arithmetic

Page 1043 uses 3 + 4i and 2 − i, represented as real and imaginary
component pairs. The output pairs give their sum and product, then
the first number's negative, reciprocal in hundredths and conjugate.
Rotating the arguments of a product component computes the imaginary
part. The other program uses three real multiplications for the pair.

Page 5397 uses the three given quaternions and the real scalar seven.
The norm of q is truncated to thousandths. Each subsequent group of
four gives −q, its original operand's conjugate, q + 7, q₁ + q₂, 7q,
q₁q₂ and q₂q₁ in order. One program combines component pairs and
two-dimensional determinants. The other computes the scalar and
vector parts separately, using the consecutive component spacing
to simplify each cross product coordinate.

## Polynomial calculations

Page 18680 converts p = 1 and q = 1 + 2x + 3x² to quadratic Bernstein
form, then p, q and q + 4x³ to cubic form. Each row emits coefficients
multiplied by three followed by de Casteljau evaluations at 0.25 and
7.5 multiplied by 192. Each interpolation step retains a factor of
four to avoid rounding even during extrapolation. The final two rows
give the degree-elevated quadratic forms, again in thirds. Direct
evaluation in the power basis checks all ten function values.

Page 2304 fits an intercept, x and x² to observations
[5, 1, 5, −3, −8, −16] at x = 1 through 6. The first solver centers
the normal equations and solves for both slopes by determinants.
The second projects onto orthogonal columns 1, u = 2x − 7 and
3u² − 35. The residual vector [1, −3, 3, −1, 0, 0] has zero dot
product with each predictor, so the exact coefficients are 2, 3, −1.

## Image filtering and units

Page 1562 scans every complete 3 × 3 neighborhood of a five-row,
five-column grayscale image with eight intensity levels and impulse
noise. Outputs are row-major with no padding. One program counts
threshold crossings, the second builds a histogram using decimal
digits. Sorting each neighborhood independently checks all nine medians.

Page 9180 converts 1 vershok, 2 arshins, 3 sazhens, 4 versts, 5 meters,
6 centimeters and 7 kilometers to all six other units in the same order,
skipping the source unit. Each result is a reduced numerator followed
by a positive denominator. One program uses a table in hundred-thousandths
of a meter and Euclidean reduction. The second starts from 889 units of
0.05 mm per vershok and applies factors of 16, 3 and 500. It cancels
all possible common prime factors of those unit scales (2, 3, 5, 7, 127).

## Differential equations and circular means

Page 8572 advances y′ = t√y by classical fourth-order Runge–Kutta
from 0 to 10 in steps of 0.1. Each output triple gives t, y and
the signed difference from (4 + t²)²/16, with both ordinates in
millionths. Intermediate square roots are rounded to thousandths
using Newton iteration or bisection. The oracle uses the host square
root and spells out the four stages. Quantization contributes to the
reported errors along with the numerical integration.

Page 8829 evaluates the three listed samples in order. Directions are
multiples of 10 degrees, and the two defined means fall on this grid.
Both programs maximize the dot product with the resultant vector over
the grid. One uses a quarter-turn table, the other applies successive
rotations. A zero resultant has no defined direction and emits −1.

Page 8831 uses the four supplied times as signed offsets in seconds
from midnight. One program approximates sine, cosine and arctangent
by small-angle series. The other starts with rounded unit vectors
and bisects half-second boundaries in the half hour before midnight.
The mean is 85663 seconds after midnight (23 h 47 m 43 s), checked
against full-precision trigonometry. These approximations are specific
to the given cluster near midnight.

## Finite searches over cells and symbols

Page 7905 counts 2 cuts of the 2 × 2 rectangle and 9 of the 4 × 3.
Exactly one cell of each pair related by a half turn belongs to a
given piece. Fixing the upper-left cell avoids double counting.
Connectivity of that piece suffices by symmetry. One program grows
a set from neighbors of unseen cells, the other explores the edges
of visited cells. A separate set traversal checks both counts.

Page 21477 checks all eighteen LZ76 phrase counts against the published
table, including the empty string and final partial phrases. Each phrase
extends the longest match starting earlier by one symbol if available.
Matches may overlap the current phrase. One search compares each suffix
separately, the other keeps a running source and match length until a
mismatch or the final symbol. Binary strings pack the length into the
low six bits. For the other inputs, position within a repeating block
identifies the letter after remapping duplicates to their first position.
The first two rows share a default length of 18.

## Nonlinear systems, quadrature and surface area

Page 11887 solves x² + y² = 25 and x − y = 1 from (6, 2) by
multidimensional Newton iteration. Both programs work in thousandths
and stop at convergence or 12 steps. One solves the linearized system
in x and y, the other in the sum and difference. The positive root
(4, 3) satisfies both equations exactly.

Page 12093 integrates sin(x) over [0, 1] by adaptive Simpson quadrature,
with a tolerance of 0.0000006 and samples rounded to ten-millionths at
multiples of 1/16. Both the error estimate and local tolerance scale
with the interval width, giving a constant threshold of 1080 on the
unscaled five-point difference. The right half needs one more split
than the left. One solver tracks intervals by alignment, the other
uses a stack of binary tree indices and the nonpositive sign of the
difference for this integrand. The rounded integral in millionths
is checked against 1 − cos(1).

Page 21119 specializes 3D Quickhull to a triangular base (0, 0, 0),
(4, 0, 0), (0, 4, 0) and points (1, 1, z) for z in [0, 1, −1, 2].
Their common projection is strictly inside the base. The upper extreme
completes the initial tetrahedron. The lower extreme sees only its
base, so the three base edges form the horizon. Both remaining points
are interior. Cross products and a separate calculation from squared
side lengths give the same total area in hundredths for the six faces.
This construction assumes points above and below the base with that
fixed projection.

Page 21230 builds upper and lower hulls for x = 0 through 7 with
heights [3, 0, 6, 3, 4, 0, 7, 3]. Each subproblem splits at its
median, finds a supporting bridge crossing the split and pushes any
remaining intervals onto a stack. On this small input the program
tests candidate bridges exhaustively, so it does not claim the
asymptotic bound of a linear-time bridge selector. It assumes
distinct x coordinates and unique support edges across each split.
A separate monotone chain solver checks both lists of (x, y) pairs
from left to right with the shared endpoints included.

## Membership and distributions

Page 2117 classifies 56 cell centers in an 8 × 7 grid around the
concave polygon (1, 1), (7, 1), (7, 3), (3, 3), (3, 6), (1, 6).
Coordinates are doubled so no ray passes through a vertex. Crossing
parity on rightward rays agrees with a reversed traversal counting
signed crossings on the left and with direct rectangle membership.

Page 2510 checks five sets of three counts using Pearson's statistic
at 5% significance. The upper critical value for two degrees of freedom
is −2 ln(0.05), rounded to 5.9915. The first solver uses the sum of
squares and an integer quotient that is one below the threshold and
zero above. The other sums squared deviations from the expected count.
The reference evaluates the exact upper-tail probability.

Page 7494 transforms 1000 uniform pseudorandom numbers using discrete
inverse normal probabilities. JavaScript has no built-in normal random
generator. A seeded 16-bit linear congruential generator makes the
sample repeatable. Values round to half a standard deviation with
tails collected at ±2.5. Output gives the mean and population standard
deviation in units of 1/2000, then eleven histogram counts in increasing
order. A half-normal lookup with sign restoration is checked against
a full cumulative table and direct variance calculation.

## Special functions and finite precision

Page 1922 computes Γ(x) for x = 0.5, 1, …, 5.5 in thousandths.
One program reduces each argument to 1 or 1/2 before multiplying
by Γ(1) or √π. The other maintains independent integer and half-integer
recurrences. A factorial formula checks the results. JavaScript has
no built-in gamma function.

Page 11920 evaluates the complex exponential series at 3.14159i,
then adds one. Its real part, imaginary part and absolute error are
0, 3 and 3 millionths. The two programs split the products differently
to keep them in signed 32-bit range. Sine and cosine of the same
rounded angle check the result.

Page 12519 compares all eight requested pairs with a relative tolerance
of 10⁻⁸ and no absolute tolerance. Since the nonzero inputs in each
pair have the same sign, the programs compare magnitudes using a
shared decimal exponent and nine significant digits. One forms an
integer quotient and the other checks both possible relative bounds.
The reference compares the original binary64 values, which give the
same eight decisions on these inputs.

Page 13244 uses a Stern–Brocot interval paired with a binary interval.
The second program instead strips left/right turns and applies their
inverse transformations in reverse order. Both stop on an exact
midpoint or after 16 turns. Outputs in ten-thousandths give the image
of φ (approximated by 28657/17711), the inverse image of −5/9, and
two round trips starting at 31/7 and 5/8 respectively. The exact
rational intermediates are passed on before rounding.

Page 21261 uses five tanh-sinh integration stages at h = 0.1. The
table contains symmetric exponential sample sums in thousandths and
transformed weights in hundred-thousandths, including the scale for
[−3, 3]. One program recomputes each sum and one reuses the interior
terms. The last estimate in thousandths agrees with exp(3) − exp(−3).

## Rooted, suffix and palindrome trees

Page 10615 emits the nine distinct five-bag trees. In each ten-digit
word, 1 opens a bag and 0 closes it. Nonincreasing sizes put siblings
in canonical order. At this size equal siblings have at most two nodes
each and therefore identical shapes. One implementation compares spans
directly and the other maintains a stack of sibling size limits. A
recursive enumeration of smaller forests checks all nine words.

Page 9548 emits the compressed suffix tree of banana$ as triples
(parent path, edge label, leaf number). Decimal digits 1, 2, 3 and 4
stand for a, b, n and $. Zero identifies the root in the parent field
and an internal node in the leaf field. The first solver finds branching
prefixes by comparing continuations, the other counts longest common
prefixes of pairs. Both emit each edge at the earliest suffix using it.

Page 11509 encodes e, r and t as 1, 2 and 3. Every new character in
eertree contributes exactly one new palindrome. The tree stores each
node by end position and length, together with the length of its longest
proper palindromic suffix. Traversal by length prints the palindrome,
its inner parent and its suffix link. A parent of −1 denotes the
imaginary root and 0 is the empty string. Independent substring checks
verify distinct labels and compute links from proper borders.

## Balanced search and matching

Page 9525 inserts keys 1, 2 and 3 in each of the six possible orders.
At this size, inserting a second key on an occupied side identifies
an imbalance. The programs handle both single rotations, both double
rotations and already balanced trees. Each row emits the root and its
two children, rotation count, and search depths for keys 1 through 4.
A depth of zero denotes absence.

Page 21052 uses adjacency lists [1, 2], [1] and [2, 3]. The layered
search finds two disjoint single-edge paths first. The next phase
has only one augmenting path and follows its predecessors back through
both old matches. This example needs no tie breaking between competing
longer paths. Output is the maximum size and the left partner of each
right vertex, checked by enumerating partial assignments.

## Clipping polygons

Page 4326 clips the given nine vertices to [100, 300]². The program
runs four Sutherland–Hodgman passes, rotating by 90 degrees between
passes so every cut uses the same left boundary. Vertices already
on that boundary are kept once. Output is the ordered sequence of
eleven (x, y) pairs in thirds. For this particular polygon all new
points lie on original edges, at multiples of 1/36 of their lengths.
The independent check therefore scans those positions in edge order.

Page 21208 intersects an upright U with [0, 8] × [4, 6]. The two
arms span [1, 3] and [5, 7] above y = 3. Each crossing edge runs
through the entire band, with distinct x coordinates. The program
links the upper and lower intersections in opposite directions and
switches boundaries at each crossing, marking processed edges. Each
group of four (x, y) pairs describes one component. A horizontal
scan at y = 5 independently recovers both rectangles.

## Numeric representations

Page 8526 evaluates all three listed continued fractions backwards.
One solver evaluates 50 levels with decimal long division. The other
uses 48 levels and two-digit chunks when the divisor permits. The
largest intermediate tail fits in 32 bits even at the last odd square.
Output gives √2, e and π in ten-thousandths.

Page 11586 converts all four 16-entry columns of the reference table,
then −13 + 9i. Each row emits the base-2i digit string with the radix
point one place from the right, followed by the decoded real and
imaginary integers. Leading zeros are implicit. Multiplication by
2i before conversion clears the fractional place. One solver divides
repeatedly by 2i and decodes by Horner's rule. The other interleaves
two base −4 strings and reconstructs the components by powers of −4.

Page 7867 checks the four set expressions in order, then the union of
two unbounded intervals x < 0 and x > 1. Each row tests −∞, 0, 0.5,
1, 1.5, 2, 3 and +∞. Sorted endpoint ranks are even, with adjacent odd
ranks for open cuts. Boolean combinations of the membership predicates
represent finite unions, intersections and differences. The second
solver tests the endpoint inequalities directly.

Page 22724 uses the pointwise convention from the task. For inputs
−4 through 4, output is the extended rational pair (0, 1) for zero or
(1, 0) for positive infinity. No division by zero is performed. This
convention concerns the specified point values only.

## Descent and polynomial roots

Page 12427 starts at (0.1, −1) and takes steps of size 0.2 with
ten-thousandths as the internal unit. Alternating Taylor terms and reciprocal
positive series give independent estimates of the exponentials. After 19
and 23 updates respectively, both programs report x, y and the objective
in hundredths. The fixture checks one local minimum.

Pages 22232 and 22248 use exact arithmetic on polynomials that split over
Gaussian integers with components in [−3, 3]. Coefficients in [−9, 9] are
packed in base 19 for degrees up to six. Each root gives four integers,
the real and imaginary parts of the root followed by those of its residual.
Repeated roots appear with multiplicity. Horner evaluation of successive
derivatives and direct binomial expansion agree on three quartics and
examples of degrees one, three and six. This bounded search would miss
irrational roots.

Page 22306 counts sign variations at integer endpoints using the exact
Sturm sequence for square-free depressed cubics x³ − px + q. For (p, q)
equal to (7, 6), (4, 0) and (1, −6), each real root is the right endpoint
of a distinct unit interval in (−4, 4]. Direct evaluation independently
checks the recovered real roots.

## Angles and quadrature

Page 814 computes sine, cosine and tangent for 0.7854 radians and 45 degrees,
then the three inverses at 0.5. Series approximations with bisection and
binary lifting use a scale of 20,000. Function values and radians are
reported in hundredths, degrees as whole numbers. Inverse searches cover
the first quadrant.

Page 7186 specializes the rule to five nodes. The two positive zeros of
the fifth Legendre polynomial come from the quadratic in x², using rounded
radicals and bisection or Newton iteration. Each node and weight on
[−1, 1] is printed in ten-thousandths, starting at zero then moving
outward in symmetric pairs. Pairing even series terms or evaluating both
exponentials separately gives the integral of exp(x) from −3 to 3 in
hundredths. The oracle uses floating-point roots and exponentials.

## Pattern matching and recognition

Page 21117 compiles the five specified patterns into a nine-state trie.
The scanner consumes abaaabaa once, following suffix links to emit all
matches, including overlaps. Each pair is a one-based dictionary number
and a zero-based starting position. A direct scan of the patterns checks
the matches in increasing end position, longest first on ties.

Page 21711 recognizes twelve phrases from the supplied grammar. Since
Nom only appears as a right child, only chart cells ending at the last
token can contribute. AP spans one or two tokens, so the specialized
CYK recurrence uses two previous cells. A forward parser independently
checks the answers, including orange as adjective and noun, muscular
with and without an adverb, and missing or extra words.

## Small portable pixmaps

Pages 1558 and 9614 read [tiles.ppm](tiles.ppm) when fixtures are
generated. The individual profiles receive packed bitmap samples.
Page 1558 counts the eight possible luminances in increasing order for
one-bit RGB channels, using an integer counter that can hold all 25
pixels. The other program finds the median by cumulative counts over the
rounded grayscale values. Both classify pixels below the median as black
and all others as white.

Page 9614 enlarges the 5 × 5 input by 60 percent in both dimensions.
Mapping endpoints to endpoints gives fractions in sevenths. The programs
interpolate horizontally then vertically or weight the four neighbors
directly. The output encodes each RGB triple as 2500R + 50G + B with
channels from 0 to 49. Page 1924 renders Wu's line from (0, 1) to (7, 5)
using coverage in fourteenths including half-weight endpoints.

For any of these three pages, pipe the output into the P3 writer with
the page number. For example, for the bilinear interpolation output use
`node examples/rosetta/integer-search/display-tiles.mjs 9614 > enlarged.ppm`.

## Posits, binary fractions and list indexing

Page 20026 decodes the specified 16-bit posit with three exponent bits.
One program masks fields by decreasing place values, the other normalizes
the leading regime by doubling. Output is the exact numerator and
denominator. Page 20084 encodes π in the positive [1, 16) regime of an
eight-bit posit with two exponent bits. Successive extraction and rounding
agree with the nearest value found by scanning all 32 codes in that regime.

Page 9907 converts the two given terminating examples. Insert the radix
point five digits from the right in each result to read 10111.01011 in
binary and 11.90625 in decimal. One program converts scaled integers by
place value, the other separates whole and fractional parts and decodes
with Horner's rule.

Page 10153 maps a list to a binary integer from the low end, representing n
by n − 1 zeros followed by a one. This is a bijection because each nonzero
integer ends in a one when read low bit first. Zero denotes the empty list.
A seeded generator picks the list length and values from 1 through 5.
Rows give the input list, rank, recovered list and the lists of ranks zero
through ten. The mapping extends to arbitrary lengths using more storage.
These integer profiles pack each element into one decimal digit and keep
the ranks within signed 32-bit range.

## Packed arrays, automata and directed vectors

Page 10486 models zero-based indices of extents 5 × 4 × 3 × 2. The
portable integer subset has no multidimensional array syntax, native
bounds checks or reshape operation. The JavaScript program maps the
indices to a row-major offset and packs 120 two-bit cells into eight
integer locals. Bits are consecutive within each block, with no assumption
of contiguous memory between locals. The Python program stores the
four writes as a sparse log with column-major keys. Both read after each
write and recheck the first and last cells after replacing (3, 1, 2, 0).

Page 10035 evolves all three supplied seeds with elementary rule 105.
The infinite exterior bits complement the nearest cell in the current
window. Each update expands the window at both ends. One program looks
up the rule in binary and the other scans triples for even parity.
For each of nine states the rows give the left exterior, window length,
bits packed leftmost first from the low end and right exterior. The
finite run uses up to 19 bits per displayed window.

Page 10563 defines u from (1, 5, 2) to (9, 1, 8) and v from (5, 4, 0)
to (3, 7, 7). The programs operate on components and directed endpoints,
respectively. Pipe output to
`node examples/rosetta/integer-search/display-values.mjs 10563` to print
each vector with its operation. The same command with page 9907 inserts
the radix points for the binary and decimal conversion example.

## Real arithmetic in the integer subset

Page 11915 estimates the Feigenbaum period-doubling constant using
superstable cycles of periods 16, 32 and 64. One program iterates
1 − ax² starting at zero. The other iterates ax(1 − x) starting
at one half. Bisection in the supplied parameter brackets finds a
return to each critical point after the specified period. The ratio
of successive parameter gaps is reported in hundredths. Products of
values scaled by 100 million are split into four-digit parts before
multiplication to keep intermediates in signed 32-bit range.

Page 1200 emulates real operations with fixed-point arithmetic because
the common integer subset has no real-valued math library. Results
in thousandths are e, π, √2, log₂(32), exp(2), then absolute value,
floor and ceiling of −2.75 and finally 1.5³. The programs use ascending
and descending exponential series, a truncated Machin formula and
355/113 for π, Newton iteration and bisection for the square root,
and exact integer powers of two for the logarithm.

## Combination successors, division and graph closure

Page 21222 applies Gosper's successor ten times for each of the four
specified seeds. Integer division locates the least set bit and the
contiguous run through the carry. A scan by population count checks
the result.

Page 11710 doubles the two columns of the Egyptian division table,
then visits rows in reverse order. Five base-32 places store the powers,
and two decimal blocks store three-digit multiples. Output pairs are
quotient and remainder for 580, 544, 34 and 12 divided by 34. An
independent program halves the doubled quantities during subtraction.

Page 11501 prints the true value and estimates for each of the two supplied
crowds. The next number is a common denominator n² for the three following
numerators, in order of average squared error, squared error of the crowd
and diversity. Second moments, direct deviations and pairwise squared
differences give independent checks.

Page 21135 compares sequential edge addition to simultaneous removal
in the complement, using 25-bit adjacency matrices. A five-cycle with a
chord, a five-cycle alone and a four-leaf star give the final edge count
and a confirmation flag. A one certifies a Hamiltonian cycle. Zero means
inconclusive, as shown by the contrasting cycle and star.

## Sentinel input, pool allocation, ranges and trees

Page 18107 reads three noninteractive streams. The first stops at 99999
before a trailing 17, the second is empty, and the third skips a malformed
value between −7 and 3. Output pairs encode exact sums and counts. Pipe
them to `node examples/rosetta/integer-search/display-values.mjs 18107`
for decimal means or an empty-input message.

Page 1946 implements an arena in four two-digit slots. The common integer
subset provides no custom heap hooks, so the caller chooses an explicit
pool. Each allocation prints its zero-based handle and stored value.
After saving the first allocation the program releases three subsequent
allocations as a group and reuses their space. Rewinding the allocation
index and restoring a packed snapshot give the same three live values.

Page 12077 runs the nine supplied range cases and a valid descending
example. The range helper is half-open and reports length before values.
A zero step gives −1. A step away from the stop or a nonzero step with
equal endpoints gives an empty range. Iteration and a ceiling quotient
independently determine the length.

Page 8914 visits a complete binary tree in preorder using a stack and
arithmetic parent links. Each pair gives depth and heap index. Pipe to
`node examples/rosetta/integer-search/display-values.mjs 8914` for the
tree with branch connectors.

## Reusing links and walking edges

Page 10068 starts from the doubly linked list 4, 2, 6, 3, 7, 5, 1.
The seven distinct keys also serve as node handles. The two integers
holding previous and next links use one base-eight digit per handle,
with zero for null. The programs consume the list from opposite ends,
reusing each node's links as left and right children. An in-order walk
with a packed stack restores the same links as predecessor and successor.
Output shows both ascending and descending order.

Page 12657 tests Q against R and U against V, accepting cyclic shifts and
reversal. Both pairs match, so the first two outputs are 1. Each edge
walk follows its first listed edge, then selects the other neighbor
of each vertex. One version excludes the previous node and the other
subtracts it from the sum of neighbors. The perimeters in order are

- E follows 1, 11, 7.
- F follows 11, 23, 17, 1.
- G follows 8, 14, 10, 12, 17, 19, 18.
- H gives 0 because vertex 11 has degree three and 9 has degree one.

The programs pack the endpoint lists in base 20 except for F, where
vertex 23 needs base 24. This keeps the seven-node paths below 20⁷.

## Small operational models

Page 9591 solves the supplied balanced transportation problem. Demand
is packed in base 100 and each row of unit costs in base 10. Only the
northern supplier's loads need storage because each southern load is
the corresponding demand minus the northern shipment. The southern
supply of 35 follows from total demand 60 and northern supply 25.

Starting at the northwest corner, take the southern row potential as
zero and the column potentials as the southern prices. Set the northern
potential to the largest north-minus-south price difference among
columns with a positive northern load. A negative reduced cost in a
column with southern stock identifies a four-cell improvement cycle.
Transfer until one donor runs out, then recompute. In this example five
units move and the total falls from 185 to 180. The other version
searches the feasible integral plans directly. Output gives the six
loads in row order and total cost. This two-supplier example does not
cover unbalanced demand.

Page 11728 steps through the vending machine from the statement. State
codes 1 to 5 mean ready, waiting, dispensing, refunding and exit. A
refund returns to ready without consuming the next input. The following
selection in ready is ignored. A second deposit, selection, removal
and quit complete the trace. One version interprets a transition table
and the other branches on each event.

Page 2036 accepts two to nine planar points with decimal digits for
coordinates. The result is the closest pair in input order followed
by squared Euclidean distance. One search tests unordered pairs from
the beginning. The other works backward and prunes a pair if the
horizontal distance alone rules it out. Ties use the lexicographically
first pair of input indices.

## Packed dictionaries and cycles

Page 1325 compresses ABABABABA with LZW, starting with A = 1 and B = 2.
The first five rows are dictionary codes 1, 2, 3, 5, 4. Both decoders
start from fresh dictionaries and expand the codes to nine original
letters. Code 5 needs the previous phrase followed by its own initial
letter because the decoder has yet to add ABA. One program stores
prefix and letter links. The other stores whole binary phrases with a
leading sentinel bit. The bounded dictionaries fit this short example
with no reset or variable-width bitstream framing.

Page 7445 copies three heterogeneous tagged nodes with a cycle in a
six-slot arena. Each output triple gives node address, type and payload.
Tags 1, 2 and 3 denote a small integer, a capital letter (A = 1) and a
Boolean (true = 1). The copy occupies addresses 4 through 6. One version
visits each node and relocates its pointer. The other copies the fields
in bulk, adding three to each address digit without a carry. Both set
the copied integer to 9 and clear the original Boolean. The two walks
return to different starting addresses with the opposite payloads
unchanged. This is a fixed three-node cycle with single-digit fields,
no null edges and no external object library.

## Drawing without replacement

Pages 1188 and 12061 use the same seeded sampler. Each draw scales
a 16-bit congruential value into the current population. Seed 123
fixes the examples. The finite generator has small rounding bias
when the population does not divide 65,536.

Page 1188 represents a card by 10 × rank + suit. Rank ranges from
1 (ace) to 13 (king) and suit from 1 to 4 (diamonds, hearts, clubs,
spades). The two 26-bit masks of the deck represent either remaining
or taken cards. Selecting by random rank among the remaining cards
implements a lazy shuffle. The first count and five cards give the
dealt hand. The next count and 47 cards print the remaining deck.

Page 12061 only observes colors. The simulation samples without
replacement from red and black counts, taking two cards at a time.
The first determines the pile and the second joins it. The exchange
draws a common size from one through the smaller pile size and then
samples that many cards from each pile. Selection indices depend
on pile sizes alone. The reference array implementation groups red
cards first when assigning ranks, matching the count-based sampler.
Output gives red and black pile sizes (14, 12), exchanged count (4),
then the red cards in the red pile and black cards in the black
pile (5 each).

## Persistent lists and distribution

Page 6628 prepends 3, 1, 4, 1, 5 and 9 into blocks of capacities
1, 2 and 4. Each packed decimal block stores one small value per
digit. One implementation follows successively smaller blocks and
the other indexes from the oldest element. Full older blocks contain
one fewer value in total than the head capacity. The outputs give
length and indexed contents for the original list and its tails
after one and three removals. The final length and first element
verify that retaining the original header preserved the original
list. This bounded example has room for seven values.

Page 21902 divides eight elements into 3, 4, 8 and 1 parts.
Each part starts with its length. Surplus items go to the earliest
parts. The final cases request 9 and 0 parts. The example treats
division of a nonempty list into zero parts as an error. The list
helper throws a RangeError and the portable programs report either
error as −1. The empty list can be divided into zero parts.

Page 12718 prints 25 turns for each group of 2, 3, 5 and 11 people,
numbered from zero. The first implementation computes a digit sum.
The second advances the recipient by one for the increment plus
one for each base-b carry, since losing a digit b − 1 adds one
modulo b.

## Cliques and matching

Page 20805 constructs a map of neighbor sets from both orientations
of the edges, then interns a through f as successive bits. Bron–Kerbosch
uses three packed stacks for the current clique R, candidates P and
excluded nodes X. In this regular example all vertices have the same
degree, so the first vertex in P ∪ X is a valid maximum-degree pivot.
Only a clique of more than two vertices with both P and X empty is
printed. An independent exhaustive search checks each subset against
the closed neighborhoods. The output masks 7 and 56 represent a, b, c
and d, e, f. Pipe them to
`node examples/rosetta/integer-search/display-values.mjs 20805`
to display the comma-separated lists.

Page 21136 demonstrates a single blossom on four vertices. Start with
edge 23 matched inside triangle 123 and an exposed vertex 4 connected
to vertex 2. Scanning the alternating tree rooted at 1 finds an edge
between even-level vertices. Contract the triangle, keep the endpoint
of the outgoing edge, then expand the augmenting path 1–3–2–4.
The result gives size 2 and edges 13 and 24. This covers the smallest
odd-cycle contraction with an external endpoint. It does not handle
nested blossoms. The second program checks every pair of edges, which
is sufficient because no matching on four vertices can exceed two.

## Ranked results and streaming samples

Page 10220 enumerates all 729 outcomes of the six matches in a
four-team group. A decimal digit per team holds its points, with at
most nine available. A five-comparator network and repeated maximum
selection independently rank the teams. Each of four consecutive
ten-bin histograms covers scores 0 through 9 for one position, best
to worst. Equal scores occupy consecutive places. Each histogram
contains 729 results, so three base-1000 counters fit in a signed word.

Page 7366 uses the same seeded 16-bit generator as the card examples.
Samples are hundredths from 0.00 to 0.99. Each triple prints sample
size, mean and population standard deviation, with the latter two
truncated to thousandths. At sizes 100, 1000 and 10000 the deviations
are 0.286, 0.289 and 0.290, near the uniform distribution's 0.289.
The last five rows are counts for the first 100 samples in intervals
of width 0.20 starting at zero.

For centered integer samples with sum S and sum of squares Q, an
integer candidate k is within the standard deviation in thousandths
when k² × (n / 100) ≤ Q − ceil(S² / n). Here n is divisible by 100.
The two versions use different centers and linear and binary searches.
Only running moments, counters and a generator state are needed for
streaming, though larger inputs would need wider accumulators.

### Numbered deals

Page 7827 takes the deal number at generation time, from 1 through 1000000. The fixture uses 617. Each output card is ten times the
rank (ace 1 through king 13) plus suit (clubs 1, diamonds 2, hearts
3, spades 4). Pipe the output through
`node examples/rosetta/integer-search/display-values.mjs 7827`
to see the eight columns.

The programs split the generator state at bit 16 so products fit
signed 32-bit words. One walks backward through the swap history for
each draw. The other replays earlier draws to find the last replacement
of each slot. This trades time for constant storage on a fixed deck.
The reference shuffles an actual array. Tests also compare both
published deals, 1 and 617, card by card.

### Four-digit expressions

Page 2735 uses a seeded generator in JavaScript. Python takes the same
two hands as input. Each solution prints the hand, the leaves in
evaluation order and an operator code. Zero in place of the four
leaves indicates no solution. Operator digits in base six, least
significant first, are add, multiply, subtract, divide, reverse
subtract and reverse divide. Adding 216 pairs the last two leaves
before the final operation. Otherwise evaluation folds from the left.
Reversing operands covers reflections of these two tree shapes.
The search rotates suffixes to enumerate all 24 permutations and
cross-multiplies fractions, discarding zero denominators.

The first solution (2559, 2559, 1) gives ((2 × 5) + 5) + 9 = 24.
The second (1736, 1736, 10) gives ((7 − 1) × 3) + 6 = 24.

### Three-node Fibonacci heap

Page 11676 exercises two initially empty heaps sharing three slots.
Distinct positive single-digit keys identify nodes. Commands insert
7 and 4 in one heap and 2 in the other, then unite the root lists.
The first four outputs show minima after those operations. Extracting
2 links two degree-zero roots, printing the extracted key, the child
7 and the parent 4. Decreasing 7 to 1 cuts the child. Deleting 4 via
a zero sentinel leaves the same minimum, 1. The final extraction
prints 1 and leaves an empty heap (0). With three slots, consolidation
after extraction can link at most one pair. This bounded example
does not exercise cascading cuts or multiple trees with children.

### Streaming tuples and subset sums

Page 9496 enumerates triples over 1, 2 and 3. It passes each tuple to
a sum predicate and stops after the first 7 (133). The programs use
nested carries and base-three decoding, retaining only the current
tuple. A test raises the threshold to 10 to exercise all 27 triples.

Page 13527 prints all 77 practical numbers through 333, then their
count and a Boolean for 666. To represent the set of subset sums,
maintain a contiguous interval from zero through S. Adding divisor d
unites that interval with its translate by d. If d exceeds S + 1,
no remaining divisor can fill the gap. Otherwise the union is
exactly zero through S + d. The reference uses explicit sets.

### Harmonic numbers

Page 13640 prints the first 20 harmonic numbers as reduced numerator
and denominator pairs. The versions respectively merge denominators
by least common multiple and use the fixed common denominator 232792560. For each of the five strict crossings, one accumulates
millionths and the other ten-millionths. Truncation loses less than
83 millionths in the first 83 terms. At each reported crossing the
lower bound exceeds the threshold, and the previous upper bound is
at most the threshold (using the exact first term at 1).

### Nimber arithmetic

Page 12904 interleaves nim-sums and nim-products in row order over
0 through 15. The last pair uses 65536 and 65537. Distributivity
reduces the table to products of 1, 2, 4 and 8. The nontrivial
products with 8 follow by writing 8 as 2 times 4 and substituting
the nim-squares of 2 and 4 (3 and 6). The Python program packs per-bit
counts in base 20 because at most 16 terms contribute to each bit.
The reference calculates minimum excluded values recursively from
already filled cells.

For the additional pair, F = 65536 is a Fermat power. Its nim-square
is 3F/2, so the product with F + 1 is the exclusive or of that
square and F, leaving F/2. These programs cover the table and that
pair, with no general multiplication rule for intermediate sizes.

### Iteration and precision

Page 14129 stores weekdays in a packed array and colors in seven
linked slots. The iterator follows next pointers from slot three
until it reaches a requested position. The independent program
materializes the forward and reverse views in one pass. Each container
prints all entries, positions 1, 4 and 5, then the same positions from
the end. Weekdays start at 1 for Monday and colors at 11 for red.
Pipe the output through
`node examples/rosetta/integer-search/display-values.mjs 14129`
for the labels.

Page 10459 emulates six significant decimal digits for this specific
sequence. The inputs are stored in hundred-thousandths. All nonzero
partial sums have five digits before the decimal point and round
to the nearest tenth. The correction and corrected small terms fit
the working precision exactly. The plain sum gives 10005.8 and the
compensated sum gives 10005.9. The programs emit tenths, readable with
`node examples/rosetta/integer-search/display-values.mjs 10459`.

### Rotation blocks and counting

Page 10413 compares concatenating all permutations with grouping
them by rotation. For alphabet size n, each output group starts with
n, the length of naive concatenation and the length of the rotation
construction. The following (n − 1)! integers are block prefixes p.
Read a zero as empty and expand each block as p followed by n and
then p again. Every permutation can be rotated to end with n, so it
occurs in exactly one such rotation class. Successive suffix rotations
generate the blocks in one version. The other decodes the index of
each block independently.

At n = 7 this uses 9360 characters instead of 35280. The rotation
construction ties direct concatenation at n = 1 and wins at all other
sizes tested. This compares only these two constructions. The tests
expand every group and check all contiguous windows for completeness.

Page 9448 emits groups of five integers. The first is a mode (0 for
permutations, 1 for combinations, 2 and 3 for their approximate
versions). Next come n, k, the coefficient and a decimal exponent.
Multiply the coefficient by ten raised to that exponent. The samples
use k = min(n, 4), including the requested endpoints. Exact rows use
integer products and divisions. Approximate rows implement decimal
floating point in software, truncating to four significant digits
after each recurrence step. The largest product before normalization
is bounded by 9999 × 15000. Tests compare all samples against exact
integer factorial ratios, bounding relative error below 0.4 percent.

### Stair climbing and octal counting

Page 2720 simulates the step sensor with a finite bit stream, consuming
the low bit first. A set bit means the robot climbed one stair. A clear
bit means it fell one. Each stream has enough successes for recovery.
The JavaScript routine counts pending climbs. Each failure replaces a
pending climb with two new climbs. Python tracks the actual level. Both
print the number of attempts up to the first net rise. The reference
uses the recursive formulation directly.

Page 7243 uses a three-digit unsigned octal counter. Its range is zero
through 777 octal (511 decimal). One program propagates carries through
three individual digits. The other converts successive integers to octal
by repeated division. Each prints one value per line up to and including
the maximum, without leading zeros.

### Pell solutions and Motzkin numbers

Page 12226 reports each radicand followed by x and y, each encoded in
three base-10000000 limbs, most significant first. Both versions use
the continued fraction of the square root. A complete quotient with
denominator one ends a period. The first such period boundary after an
even number of terms gives the fundamental positive solution. One
version updates convergents from the front. The other regenerates
coefficients in reverse order and evaluates the numerator and denominator
separately. The largest partial quotient is 32, keeping one limb times a
coefficient plus the preceding limb and carry below 330000000.
The independent reference checks the equation at each convergent using
arbitrary precision.

Page 13800 uses the pinned allowance for a shorter sequence when the
integer type cannot hold 64 bits. The shared signed 32-bit range holds
M(0) through M(23), each printed with a 0 or 1 primality indicator.
M(23) is 1129760415 and M(24) is 3192727797. To avoid intermediate
overflow the first recurrence divides each operand before multiplying
and combines the remainders. The second uses base-10000 arithmetic.
The reference counts configurations by separating the first point and
combining the independent regions on either side of its chord.

### History and simultaneous traversal

Page 7342 implements a three-assignment history variable for values
from 0 through 99. A display cursor reads the history from oldest to
newest without changing it. The next three rows recall those assignments
from newest to oldest. One implementation separates the current value
from an undo stack. The other appends to a log and reads by position.

Page 2478 visits the three published arrays in parallel. Each output
row packs three two-digit character codes in order. Pipe the output
through `node examples/rosetta/integer-search/display-values.mjs 2478`
to print `aA1`, `bB2` and `cC3`. The JavaScript traversal omits any
unmatched tail when one input ends. Python indexes each of the three
fixed-length inputs by the same position.

### Median red-black tree

Page 14290 inserts a seeded permutation of the fixed-width keys 1
through 30, then deletes the first fifteen. A membership bit per key
eliminates duplicates. Each update implicitly rebuilds the tree by
choosing the upper median of each interval. Subtree sizes differ by
at most one. Every level above the deepest is full and black. The
deepest level is red unless it consists of the root. This gives
equal black heights with no red parent and child. Rebuilding trades
the usual logarithmic update cost for a small representation.

One traversal saves subtree sizes and depths on stacks while descending
left. The other finds each key's depth by following its rank through
successive median splits. Each key is followed by 0 for black or 1 for
red. The first 30 pairs represent the full tree, followed by 15 pairs
after deletion. Tests check all 45 intermediate states.

### K-means++ for four points

Page 7179 supplies a two-argument function as JavaScript source in
`seededClusters.mjs`. Its first argument is 1 or 2 clusters. The second
packs four distinct plane points with coordinates from 1 to 9, each
as a pair of digits xy, first point on the right. The translated example
binds the two arguments and inlines the body to fit SQLite's function
size limit. The seeded first choice is uniform over the four points.
The second choice uses a draw weighted by squared distance to the first.
Python consumes the corresponding two 16-bit draws directly. Ties in
assignment favor the first cluster.

For (1,1), (1,3), (3,5) and (9,9), the assignments change from 1122
to 1112 before stabilizing. Read the result left to right, one cluster
number per input point. Coordinates scaled by 12 allow exact means for
every possible cluster size in this example.

### Sisyphus sequence

Page 18741 prints terms 1 to 100 and then triples of index, term and
largest prime used. The first stream considers candidates one below
or one above multiples of six after handling 2, 3 and 5. The second
tests odd candidates and skips multiples of three. An independent
sieve provides the reference.

Pipe the rows through
`node examples/rosetta/integer-search/display-values.mjs 18741`
to display ten terms per line followed by the two milestones. Term
1000 is 990 with highest prime 2273. Term 10000 is 24975 with highest
prime 30713. The task allows smaller runs for constrained targets.
The common example stops at 10000 because the 100000 and 1000000
runs exceed the SQLite flow budget. The update after the last output
visits one more prime (30727). Even the squared early-exit divisor
(below 31000 squared) fits a signed 32-bit word.

### Idoneal numbers (18180)

Both programs scan through 1848 to include the stretch goal of 65 known
values. For fixed positive a < b, JavaScript solves for c by divisibility
of n − ab by a + b. Requiring n > b² + 2ab ensures c > b. Python instead
uses n + a² = (a + b)(a + c), looking for a divisor strictly between 2a
and the square root. A separate oracle marks the arithmetic progression
for each pair (a, b) starting with c = b + 1. This finite search makes
no claim about numbers above the demonstrated range.

### Möbius and Mertens functions (12708 and 12707)

Each stream starts at n = 1. The source routine strips candidates from
the remaining quotient, flipping sign once per distinct prime and stopping
with zero on repetition. The second program accumulates these signs and
returns M(x). Its independent Python counterpart counts positive and
negative contributions separately, checking divisibility by each square
before division. Both report a crossing only when a nonzero term is
followed by zero. The reference computes μ by enforcing a divisor sum
of zero at every n above 1.

Pipe either output through `node examples/rosetta/integer-search/display-values.mjs 12708`
or use argument `12707` to print the corresponding nine rows of eleven
terms. The latter also labels the zero count, crossing count and final
M(1000). The portable examples use small positive integers up to the
requested endpoints, 99 and 1000, within signed integer arithmetic.

### Faulhaber's formula (10893)

For p = 0 through 9, each program emits p + 1 reduced numerator and
denominator pairs, from the coefficient of n^(p+1) down to that of n.
A missing power has coefficient 0/1. Pipe the output through
`node examples/rosetta/integer-search/display-values.mjs 10893` for the
ten closed forms with zero terms omitted.

JavaScript integrates p times the previous polynomial, then fixes the
linear term by requiring S_p(1) = 1. The factor 2520 clears denominators
for these ten polynomials. Python uses the equivalent coefficient
C(p,k) B_k / (p + 1 − k) with B_1 = 1/2. Its Bernoulli constants end
at index 9. Both sources reduce the signed fractions before printing.
An independent oracle interpolates direct sums in the Newton basis,
and tests evaluate each result at eleven positive integers.

### Power differences and cubefree ranks

- 18178 emits blocks of ten Zsigmondy terms for the ten radix pairs in
  statement order. At each exponent both streams remove every factor
  shared with an earlier difference, repeating the GCD until all copies
  have gone. JavaScript visits earlier exponents in ascending order and
  Python descends from the current powers. A separate oracle enumerates
  divisors and tests each against the earlier differences. The largest
  power in the supplied demonstrations is 7^10.
- 20325 emits the greatest prime divisor for each of the first hundred
  cubefree integers, then for ranks 1000, 10000 and 100000. Rank one
  has value one by convention. Inclusion and exclusion count the
  cubefree values through x by summing μ(d) floor(x/d³). JavaScript
  bisects between the rank and twice the rank, since the sum of 1/d³
  over d ≥ 2 is below one half. Python advances by the shortfall in
  count, which cannot overshoot because each new integer increases
  the count by at most one. A direct sieve checks all requested terms.
  The optional million and ten million ranks are outside this run.

### Partitions into distinct primes (11599)

The ten cases are stored as target and count pairs. Parity determines
whether 2 must appear. For each soluble example with at least two terms
the smallest admissible prefix leaves a remainder expressible as a pair
of larger distinct primes. Trying that pair in increasing order gives
the lexicographically first partition. An independent depth-first search
over a prime sieve verifies this property for every supplied input.
The translated shortcut assumes this prefix property and would need
backtracking for general inputs.

Four primes summing to 20 would have to be odd, yet even the smallest
four distinct odd integers above 1 sum to 24. Python uses this lower
bound, while JavaScript tries the prefix and pair before emitting terms.
The output stores the target, count, then the terms or a single zero
for impossibility. Pipe it to
`node examples/rosetta/integer-search/display-values.mjs 11599`
to show the plus-separated partitions and the unsuccessful case.

### Quad-power and penta-power prime seeds (14399 and 14400)

Both pinned tasks allow the number of terms to reflect the language's
arithmetic capacity. The shared signed 32-bit profiles fit n^4 + n + 1
through n = 215, and n = 216 would overflow. The complete search of
this interval yields six quad-power seeds and three penta-power seeds.
The nominal 50 and 30 terms and the optional larger thresholds exceed
this interval. The programs only multiply through the fourth power.

The first stream advances each power by multiplication while the second
recomputes each power and checks divisors with an integer quotient bound.
An independent sieve supplies primes for verification in descending
exponent order. The quad case starts at exponent one. The penta case
also requires n^0 + n + 1 = n + 2 to be prime.

### Giuga numbers (14316)

The test for every prime divisor p of a composite n is that n/p has
remainder one modulo p. This rules out repeated factors. For the largest
prime q, the cofactor must be greater than q and congruent to one modulo
q. Its upper bound is the product of the smaller primes or 70000/q,
whichever is smaller. One source factors each possible cofactor. The
other steps through candidate multiples in increments of q². An independent
sieve marks every composite that fails at any prime and checks all four
survivors up to 70000.

### Prime reciprocal sum (18634)

For a remaining gap a/b from one, the next prime must be strictly larger
than b/a. Trial division finds the first prime above this bound. The
programs maintain the gap and the accumulated sum separately, testing
the denominator before multiplication. The BigInt reference checks all
six terms and the stopping point. After six terms the gap is
79/2139502893234. The next candidate exceeds 27082315104, outside the
signed 32-bit range of the common profiles.
