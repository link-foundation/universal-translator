# Geometry and graphics

These examples use the [integer search framework](README.md).

## Intersections and convex hulls

Page 11516 intersects the specified ray with the horizontal plane at
(0, −5, 5). One calculation uses the plane normal and the other follows
the ray in unit steps, which is exact for this input. Page 11517 solves
the line equations by determinants and independently by projecting the
displacement onto the second normal. Both methods give (5, 5).

The separating-axis examples on pages 11519, 18996 and 18997 use convex
polygons and include boundary contact. They print 1 for intersection
and 0 for separation. The generator normalizes the winding of the input
vertices. One version maximizes inward projections while the other looks
for the first point on the interior side of each directed edge. Neither
method assumes an axis-aligned polygon.

Page 11519 includes the optional seventh pair. Doubling coordinates
preserves the half units before translation. Pages 18996 and 18997 cover
containment, a separating diagonal despite overlapping bounding boxes,
crossing and corner contact. The latter computes rectangle vertices at
runtime from x, y, width and height.

Page 10654 uses all twenty supplied points. The seven output vertices
begin at the unique leftmost point, with x then y on separate lines.
Gift wrapping agrees with exhaustive supporting-line tests. The latter
use the fact that no hull edge in this sample has an extra point on it.

## Raster operations

Each 5 × 5 bitmap uses one bit per RGB channel. Pixels print in row
order as 4R + 2G + B. On page 1544 the raster routine sets up a plane
mask from the width and height, fills each plane, writes the center
pixel and reads the image back. The independent program stores RGB
triples by row. The background is yellow and the center is cyan.

Pages 1546, 1545 and 1551 draw in the red plane on black. Bresenham's
line runs from (0, 1) to (4, 4). The quadratic and cubic curves start
at (0, 4) and end at (4, 4). The quadratic control point is (2, 0)
and the cubic points are (1, 0) and (3, 0). The reference joins four
equal parameter intervals with Bresenham segments. The second program
uses centered polynomials and steps along each segment's vertical axis.

Page 1550 draws a red circle centered on (2, 2) with radius 2.
One routine mirrors an octant as it updates the midpoint decision.
The other compares squared distances at successive midpoints.
Page 1752 fills the same outline from (2, 2) using four-neighbor
connectivity. Green pixels mark the interior. The reference grows
the fill in place, while the independent version reads the previous
pass before adding new pixels.

## Vector products and the circumcircle

Page 6845 uses the three supplied vectors. The named product routine
selects the dot product at index 0 and the cross product components at
indices 1 to 3. It prints the scalar and vector products of a and b,
then of a and b × c. The other solution applies the triple product
identities directly.
The reference packs the first operand as three decimal digits.
The other operand can have signed multi-digit components.

Page 20308 reports the center coordinates and radius in hundredths.
The reference stores each point as 10000x + y with nonnegative
coordinates below 10000. Both helpers fit the six-parameter limit
of the assembly profiles.
Both programs solve perpendicular bisectors in translated coordinates
and cancel an exact common factor of 25 on this input to keep the
products in range. The first uses the first point as origin and the
second uses the third. Rounding the center before the radius gives
the same rounded radius as the exact center on this example.

## Line and circle intersections

Page 12770 uses the circle of radius 5 at (10, 10). The examples
include both requested stretch cases, the infinite extension of
the horizontal segment, a disjoint line and a diagonal segment.
Input coordinates are shifted by 20 and packed in base 100.
Each result occupies two rows, with 0 for missing intersections.
A point packs the shifted coordinates in hundredths in base 10000.
The reference takes the square root of the discriminant to two
decimal places. All five examples are exact, with distinct line
endpoints and integer intersections. The second program checks
lattice points for collinearity and segment membership.

## Bitmap channels and color tables

Pages 1448 and 1556 use a 3 × 2 bitmap containing red, green, blue,
white, black and yellow, in that order. The second image for 1448
contains red, cyan, white, black, green and yellow. The percentage
difference prints as a numerator and denominator, counting absolute
channel differences relative to the maximum possible sum.

Page 1556 scales the RGB bits to 0 or 255 and rounds CIE luminance to
the nearest integer. The first six rows give the grayscale image.
The next six convert it back to RGB with equal intensities, packed as
65536R + 256G + B.

Page 8145 prints the 8 × 8 XOR pattern using the same RGB indices as
the raster examples. Pipe the output of any profile through
`node examples/rosetta/integer-search/display-xor.mjs > pattern.ppm`
to render the pattern as a portable pixmap.

## Power sums and contour segments

Page 11662 prints ten rows of lengths 1 through 10, with coefficients
in ascending powers starting at the first power. All numerators share
the denominator 2520. The reference uses the Bernoulli formula and
the independent solution integrates the preceding polynomial and
sets its value at 1 to 1.

Page 14314 traces the half-height contour of the binary field with
rows 0000, 0110, 0100 and 0000. Each four outputs give x and y for
two endpoints, measured in half-cell units from the top left.
The programs compare neighboring corners or look up the cell mask.
The example contains no ambiguous diagonal cells.

## Regression, triangle and enclosing sphere

Page 803 fits the supplied quadratic data. One program centers x at 5
and projects onto three orthogonal polynomials. The other eliminates
the intercept in the normal equations. Both print the coefficients
in descending order. The divisions are exact for these observations.

Page 6957 prints an order-three right Sierpiński triangle. One program
removes subtriangles at each binary level and the second uses Pascal
triangle parity. Use the same portable pixmap command as for 8145.

Page 13107 uses the points (2,3,2), (0,0,0), (4,2,2) and (4,4,2).
The output gives twice the center coordinates and twice the radius.
The reference checks whether a sphere on the farthest pair covers
the set. The pair proves the radius is minimal in this example.
The independent program minimizes the largest distance over the
integer bounding box. The example has an integer center and radius.
The approach applies to sets with a diameter pair and an integral
solution.

## Rendering the plot examples

Pipe the output rows from any profile into the SVG renderer. For example,
use this command from the repository root to run the Mandelbrot fixture.

```sh
node -e 'process.stdout.write(require("./examples/rosetta/1956.json").source)' |
  node | node examples/rosetta/integer-search/render-plot.mjs 1956 > mandelbrot.svg
```

The renderer reads pixel indices or coordinate pairs from standard input.
It takes the page number to select the format and check the row count.
Paths use mathematical coordinates, with positive y pointing upwards.

Pages 1956 and 11008 use 24 × 16 rasters with 12 escape checks per
pixel and fixed-point arithmetic in units of 1/256. Color 0 marks
points still inside the escape radius at the last check. The Julia
parameter is −0.75 + 0.125i. One program squares the real and imaginary
parts directly and the other expands the square of their sum.

Page 7450 assigns each cell of a 20 × 16 rectangle to the closest
of (3,3), (15,5) and (8,12), preferring the first on a tie. The
independent program eliminates the common squared norm.

Page 802 draws the supplied ten observations with a horizontal scale
of 200 units per x and a vertical scale of 10 units per y, giving
equal extents for 0 to 9 and 0 to 180. The second program reconstructs
the vertical samples from consecutive differences.

![Coordinate plot of the ten observations](coordinates.svg)

Page 10965 increases the radius by one every 30 degrees over four
turns. Page 11016 shows a single polyspiral frame of 150 segments
with a 150-degree turn, starting at length 5 and adding 3 per step.
The programs use unit directions in thousandths. One updates the
angle incrementally and the other evaluates it by segment number.

[Page 12766](../12766.json) draws the [order-three square](../../../docs/case-studies/issue-57/rosetta-square.png)
with 340 orthogonal strokes. In the [square programs](square-curve.mjs),
JavaScript locates each stroke within the four smaller paths or the
eight connectors on a side. Python folds the palindromic turn sequence
in half at each level to decide whether to turn left or right.

[Page 12774](../12774.json) draws the [order-three Sierpiński curve](../../../docs/case-studies/issue-57/rosetta-curve.png)
with diagonal connectors. The [two programs](diagonal-curve.mjs) locate the
connector for each of the 256 strokes by reading base-four digits in
opposite directions. Each page uses a separate recursive drawing as a
reference. Pipe either program's output through
`node examples/rosetta/integer-search/render-plot.mjs 12766` or substitute
`12774` for the second page.

Pages 11914 and 12767 draw order-three Koch and Sierpiński arrowhead
curves. Each segment has length 1000 with the vertical projection of
a 60-degree step rounded to 866. The Koch programs count the turns
in a base-four address or change heading at a subdivision boundary.
The arrowhead programs compose three ternary subdivisions in opposite
orders, reversing the turn sign in the outer thirds.

Page 1132 traces 128 segments of a seven-fold dragon. One program
tests the odd part of each turn index modulo four. The other reflects
the index about the center of the fold and reverses the turn.
Page 9655 follows the 89-character Fibonacci word. A rational slope
of 144/377 gives the same floor differences as the inverse square of
the golden ratio over this prefix. The independent program descends
through the two shorter words that make up each prefix.

Pages 11935 and 12013 draw order-three Hilbert and Peano curves
on 8 × 8 and 27 × 27 grids. The two programs for each curve read
the digits of a point's index in opposite orders. One reflects or
rotates each partial point into the larger subcell. The other tracks
orientation while descending into smaller subcells. Tests also check
that every site is visited once and successive points share an edge.

Page 4791 draws a trunk and four levels of branches, halving lengths
and turning 30 degrees on each descent. Every four outputs describe
a segment by its start and end coordinates. One program descends the
tree and the other accumulates displacements back towards the root.

Pages 10962 and 10963 plot 1024 points each using the seeded sampler
in the [integer guide](README.md). The chaos game starts inside an
equilateral triangle with base 2000 and height rounded to 1732.
The programs either average coordinates directly or add half the
corner coordinates to the halved state. The fern starts at the
origin, applies the four specified maps in ten-thousandths and
rounds down at each iteration. The independent program translates
the horizontal origin four units before applying the maps.

Page 14256 plots the first 40 points of the Babylonian spiral.
The reference visits squared lengths in order and chooses the
clockwise vector with the largest dot product at the first viable
length. The independent program scans one quadrant, tests its four
rotations and minimizes the positive clockwise cross product among
vectors of equal length turning at most 90 degrees. A quarter turn
always suffices by symmetry.

Page 12130 samples the quadratic interpolant through (10,10),
(100,200) and (200,10) at 41 equally spaced parameters. Coordinates
are in twentieths. The programs use the Lagrange basis and second
differences respectively.

Page 13906 applies Rodrigues’ formula for a quarter turn around the
unit axis (3/5,4/5,0) to (2,1,3), (4,3,7) and (3,4,0). Each output
triple is scaled by 25. The other program uses the expanded matrix.

Page 7979 constructs a Pythagoras tree with seven branching steps.
Each group of five points closes one square. The programs track
a base vector or a pair of endpoints and use perpendiculars and
midpoints to form the two child bases.

Page 2491 approximates a small-angle pendulum using the horizontal
displacement in units of 1/100000 of the length. The programs use
centered differences or velocity updates at intervals of 0.1 seconds
with g/L = 1. The renderer closes the approximate period after 63
samples and computes the vertical component at constant rod length.

Page 12012 draws 24 nested rectangles. Each triple gives half width,
half height and the delay in milliseconds for the stroke animation.
Delays increase by 80 milliseconds from the outside inward.

Page 11987 outputs pairs of frame delay in milliseconds and character
code. The SVG displays one of `|`, `/`, `-` and `\` at a time, stepping
every quarter second and returning to the first character after one second.

Page 12391 outputs six groups, each containing a hue and 40 vertical
positions for one horizontal raster bar. The programs compute two
parabolic arcs by multiplication or by accumulating their differences.
Each successive bar starts four frames later in the cycle. The renderer
closes the cycle at four seconds and adds the specular highlights.

Page 22178 outputs horizontal position, head extension and lift at eight
frames per second. The renderer interpolates the positions during a
ten-second crossing and shifts the shell back as the head reaches forward.
Both ends of the crossing are outside the visible frame.

### Wireframes

Mesh programs return triples of 3D coordinates. The SVG adapter
joins each row to the next by column and projects the grid.
For rotating models it interpolates the projected paths at 36
equally spaced angles, closing one turn every eight seconds.

- Page 22126 plots the real part of the square root above the
  complex plane. Setting w = u + iv and z = w² visits both sheets.
  The two programs use direct expansion or sum and difference
  identities. Vertical coordinates are scaled by ten.
- Page 22136 samples seven circles of a catenoid at t = k ln 2
  for k from −3 to 3. Radii are 32 cosh(t), computed by powers
  of two or by the hyperbolic addition recurrence. Coordinates
  use thousandths with height increment rounded to 22181.
- Page 22230 samples a sphere of radius one million at 30-degree
  intervals using mirrored latitudes or the half-turn direction
  table. Sines and cosines are rounded to thousandths.
- Page 22266 joins the semicircular ends of six stadium tiers with
  straight sections of length 100000. The programs compute both
  ends separately or reflect one end through the center, with
  quadratic tier heights obtained directly or by differences.
- Page 10610 uses an approximately orthonormal transform from cube
  coordinates to a basis with the body diagonal as its vertical axis.
  The programs transform each corner or add the basis columns along
  rows and layers. The camera has no tilt so the diagonal stays vertical.
- Page 14188 emits eight vertices per block for the house and four
  bars, then the apex. A cube of side 140 has a roof of height 99
  (rounded from 70√2). The programs use corner bits or traverse
  horizontal edges in two layers.
- Page 22224 traces a swept wing, stabilizer, fin and fuselage.
  The programs reflect absolute coordinates or accumulate reflected
  increments to produce the two sides of the aircraft.

Pages 22233 and 22237 emit 20 and 400 unit cube positions respectively
for the first and second orders of the Sierpinski sponge. Subdivision
retains a child if at most one ternary coordinate is a middle cell.
The independent program maps each base-20 digit to a position in the
eight, four and eight cells of the three layers. The renderer uses
depth order and the three visible faces of each cube.

Page 11385 emits packed RGB values for the center of the color
wheel followed by ten saturation rings with 36 hue samples each.
A constant HSV value of 240/255 allows exact integer steps. The
programs use phase-shifted triangular waves or piecewise linear
ramps in six sectors. The SVG function draws the colored wedges
from the outside in and caps the center with neutral gray.

## Display test cards

Pages 7128 and 7132 fill the four quarters with vertical stripes of
width one, two, three and four pixels. Output gives one palette index
per stripe in a 96-pixel tile, in order from top to bottom and left
to right. The SVG renderer repeats this tile eight times to cover
the 768 × 384 display. Use native dimensions to inspect pixel widths.

Page 7130 emits the eight full-height bars in the task's color order.
The two implementations construct RGB channels separately and extract
them from bit planes. Page 7134 emits the brightness of each bar from
0 to 255. The four bands contain 8, 16, 32 and 64 bars with alternating
gradients. Direct interpolation and repeated addition round to the same
nearest grey levels. All four pages use the render-plot command above.

## Spline and color separations

Page 13825 uses all twelve control points in the supplied order, with
two extra copies of each endpoint. Each of the thirteen cubic spans is
sampled at eighths. The programs use explicit cardinal basis polynomials
and de Boor interpolation, with the recursive basis definition as an
independent check. The y coordinates are negated for the SVG adapter
so the original image coordinates increase downwards.

Page 18939 uses the one-bit-per-channel [tiles.ppm](tiles.ppm) image.
It returns ten 5 × 5 layers in RGB, CMY and CMYK order. Each sample
is an RGB index 4R + 2G + B. RGB layers show emitted light on black,
while the other layers show ink on white. The CMYK conversion replaces
the common component of cyan, magenta and yellow with black ink.
The renderer lays out the ten images in three labelled rows.

## Star polygons and superellipses

Page 10586 follows the five points of a regular pentagram using a
144-degree rotation and an independent two-point recurrence. A nonzero
winding fill includes the center. Page 10845 traces the order-2.5
superellipse with both radii 200. Testing half-pixel thresholds for
the second coordinate rounds each point to the nearest pixel. The
programs use bisection and a descending scan with Newton square roots.
Eight reflections complete the outline.

Page 10843 uses a five-way recursive drawing. At each level, output gives
the five translations of a smaller pentagon. The last five vertex pairs
define the common leaf. The scale factor 0.382 approximates the inverse
square of the golden ratio. Instancing in SVG draws all 3,125 leaves
without repeating their coordinates. The render-plot command above defaults
to order five. To display a lower order, pass it after the page number,
for example `node examples/rosetta/integer-search/render-plot.mjs 10843 3`.
The renderer sums unused offsets back into the larger leaf vertices.

## Patterns and turtle paths

Page 11013 combines three parabolic waves at horizontal, diagonal and
radial phases on a 20 × 20 raster. The second program evaluates each
wave about its vertex. Page 13832 builds a static peripheral drift
illusion from sixteen disks with four rings each. Each quartet of
integers supplies a column, row, ring number and packed contrast sequence.
The renderer repeats that sequence twelve times around the ring.

Page 6831 draws two taijitu symbols of diameters 12 and 20 pixels.
The programs test squared distances from both lobe centers or select
the nearer one from the sign of the vertical coordinate. Page 13760
draws a 60-unit house and a bar chart for 2, 5, 4 and 3 inside a
100-unit square. The turtle follows commands encoded as headings in
eighth turns and steps in axis units. Each figure returns to its start
and resets the heading to east. The second program constructs segments
from the desired endpoints. All four use the render-plot command above.

## Single pixels and hard copy

Page 11947 uses a single congruential draw with seed 12345 over all
640 × 480 offsets. The seed fixes the random position for comparisons.
Page 11948 addresses (100, 100) on a 320 × 240 surface. Both serialize
the viewport dimensions, linear address and 24-bit RGB. Open the SVG
in a browser at 100% to see one yellow or red pixel on black.

Pages 7129 and 7131 produce single-page Letter SVGs with physical point
dimensions. The palette uses RGB bits. Each inch of height has its own
stripe count and final width to include the clipped right edge.
Print at actual size with zero margins on a borderless printer. Page
ejection is handled by the print driver at the end of the document.
The tests render locally without submitting anything to a printer.

## Motion and time

Use the render-plot command above and open the standalone SVG directly.
Page 6959 drops twelve balls in sequence onto five rows of pins.
The high five bits of each seeded draw select the turns in order from
least to most significant. A record gives 1000 × route + 100 × bin +
height above the floor in balls. One algorithm stores bin heights in
base 16 and the other replays earlier routes to count matches.

Page 13856 emits 320 vectors and release phases. From right to left,
three decimal digits give the phase in thousandths of a flight,
three give upward speed and the rest give horizontal speed plus 50.
The renderer integrates constant downward acceleration of 100 units
per second squared with one quadratic Bézier per trajectory. The
samples come from paired congruential draws or a composed step.

Page 20779 cycles five offset sequences of sixty hand angles twice a
second. Page 7370 uses one such dial as a second hand. Its standalone
SVG contains a small timer that indexes the translated angle table
by the current second and reschedules on each second boundary. That
example requires a viewer that runs embedded SVG scripts.

## Text and numeral glyphs

Page 2245 emits thirteen text frames including the significant trailing
space. Each row of the transition table has two groups of alphabet
indices (six and seven decimal digits), the next frame and the previous
frame. One program moves the final character to the front, the other
uses modular indexing. Open the standalone SVG with scripts enabled
and click on the text to reverse direction.

Page 12200 prints each number followed by its base-20 digits, highest
place first. In the SVG, each box encloses a shell for zero or a row
of dots above horizontal bars. The final example 3,199,999 fills all
five cartouches with the largest digit. Page 13236 emits a decimal
label and four stroke masks, units first. The five bits select outer
and inner horizontal strokes, the two diagonals and the outer vertical.
The renderer reflects these strokes across the stem and midline.
The extra number 9876 exercises all four outer vertical combinations.

## Projection, surface refinement and tiling

Page 3125 transforms a five-pixel-square white X on black. Columns
sample 0, 45, 90 and 135 degrees. Rows give signed distances from −3
through 3 about the image center. The diagonal projection uses 0.71
for the sine of 45 degrees. Each bin shows mean brightness rounded
down, or black where no line pixels exist.

Page 3058 subdivides the closed cube with coordinates ±36 once, using
the regular valence of three. Each original vertex touches one face
per normal axis. The first version uses the averages of incident face
and edge centers, the second the symmetry-reduced weights 5/9 and 3/4
for corners and edges. The result holds 24 quads in cyclic order,
four XYZ triples each. The example is specific to the closed cube
and does not implement boundary rules for open meshes.

Page 11199 subdivides a 36-degree sector four times by the Penrose P3
triangle rules. Each path selects children by ternary digits, omitting
the third choice for a thin triangle. The two versions compute the
golden section with weighted coordinates and scaled displacements
respectively. The ratio is rounded to 618/1000 and each point to the
nearest grid unit on a radius of 1000. The output gives three x values,
three y values and a type for each of 34 triangles. The viewer mirrors
alternate sectors and clips the resulting decagon to a rectangle.

Page 8539 applies Canny edge detection to a noiseless 12 × 7 image.
Starting at black, intensity increases by 90 + 4y at column 3 and drops
by 42 at column 9, with y measured from the bottom. The linear ramp
extends through the Sobel border. Every candidate above the low threshold
has a gradient within 22.5 degrees of horizontal. Suppression breaks ties
to the right. Strong pixels (magnitude at least 400) keep connected weak
pixels (at least 150). Because the two edges are straight and strongest
at the top, it suffices to scan downward with a prior-row mask or search
upward for a strong neighbor. The oracle computes full 3 × 3 gradients
and follows all eight directions. This specialization omits smoothing
and does not handle arbitrary gradient directions.

## Prime spirals and dithering

Page 10494 marks primes in two Ulam spirals, a 23 × 23 square starting
at 1 and a 6 × 6 square starting at 41. Read one bit per cell in row
order, left to right and top to bottom. JavaScript counts back from
the lower right corner of each ring. Python counts forward from the
preceding odd square. An independent sieve and a walk that turns left
after each leg check orientation, the even-size origin and primality.

Page 21717 converts a 12 × 12 grayscale ramp into black and white
pixels. The Floyd–Steinberg weights for right, lower left, below and
lower right are 7, 3, 5 and 1 sixteenths. Both programs discard
contributions outside the image and round to the nearest integer
once per pixel, with ties rounded up. JavaScript distributes the error
as it visits each pixel. Python gathers earlier residuals on demand.
The reference updates a full image in place.

Pipe either program's output into
`node examples/rosetta/integer-search/render-plot.mjs 10494` or use
`21717` for the dithered raster. For both views and the original ramp,
run `node experiments/issue-57-session/render-prime-dots.mjs > review.html`
from the repository root and open the resulting file.

## Random pixels, solid subtraction and classification

[Page 12987](../12987.json) generates a 250 × 250 monochrome image.
Starting at 14, the program multiplies the state by 29, adds 12345 and
reduces modulo 2²⁶. Each group of 25 pixels is the high 25 bits of the new
state, most significant bit first. The other implementation tracks the
discarded low bit separately. Both produce 10 words per scan line.

[Page 6826](../6826.json) subtracts a radius-6 ball centered at (4, 3, 9)
from a radius-10 ball at the origin. The 21 × 21 orthographic depth map
records the highest occupied integer z at each (x, y), starting at the top
left. Add 11 to each depth to reserve zero for empty space. One program
finds the upper boundary and descends through the cut. The other samples
voxels along a ray until it hits the solid.

To view the checked output, pipe any profile's results into
`node examples/rosetta/integer-search/display-raster.mjs 12987 > pixels.pbm`
or `node examples/rosetta/integer-search/display-raster.mjs 6826 > cut.pgm`.

[Page 11219](../11219.json) trains one perceptron on 256 points with
integer coordinates from −4 to 3. The target line is y = x − ½. Its
initial weights, bias and training points come from the same seeded
16-bit generator. The first three numbers are the final coefficients
−9, 9 and 3. The next eight lines display the classifier on the grid
from top to bottom. The leftmost 1 on each line is a border, followed
by eight predictions, where 1 means above the line.

## Random triangulation

[Page 14069](../14069.json) partitions a 500 × 1 rectangle into 16
triangles. Start with its two left corners, alternate new vertices
between the bottom and top edges and end with the two right corners.
Every three consecutive vertices form one triangle, printed as six
coordinates x₁, y₁, x₂, y₂, x₃, y₃. Each new triangle shares its
leading edge with the last one. Advancing x strictly until the right
boundary prevents overlaps and leaves no gap.

For n triangles (n ≥ 3) take the first n − 2 horizontal steps of length
3i + bᵢ, where i starts at one and bᵢ is a pseudorandom bit. Choose the
width larger than the sum of those steps plus the largest step, for
example 2n². This makes the remaining step longer than all previous
steps. Any target rectangle with the same proportions can be obtained
by uniform scaling. The two end triangles have distinct ratios of legs.
Every interior triangle has an obtuse angle at its apex and a unique
ratio of longest side to altitude, since consecutive pairs of steps
have strictly increasing sums. The [fixture](strip.mjs) independently
compares squared side lengths up to scale and sums the triangle areas.

## Twisted surfaces and the Lorenz attractor

Pages 21853 and 22132 print a wire mesh as triples of coordinates in
thousandths. The [surface programs](twisted-mesh.mjs) move a cross section
around a circle of radius three, rotating the section by half the azimuth.
Page 21853 sweeps a straight segment to make a Möbius strip. Page 22132
sweeps a figure eight (sin v, sin 2v) to make a Klein bottle immersion.
Both use 16 steps, closing with a reversed cross section. The oracle checks
each coordinate against the trigonometric formula to within 0.05 units.

[Page 22078](lorenz.mjs) starts at (1, 1, 1) with Lorenz parameters σ = 10,
ρ = 28 and β = 8/3. Euler steps of 0.01 round each coordinate to the nearest
hundredth, breaking ties upward. The stream gives 600 pairs of x and z in
hundredths, sampled every third step. This is a reproducible finite trajectory
whose long-term path is sensitive to the rounding convention.

Pipe any of the independent programs' numeric output through
`node examples/rosetta/integer-search/display-wire.mjs 21853 > strip.svg`,
substituting the corresponding page ID for the other drawings. For example,
to render the attractor from its Python program, run

```sh
node -p "require('./examples/rosetta/22078.json').sources.python" |
  python3 | node examples/rosetta/integer-search/display-wire.mjs 22078 > lorenz.svg
```

## Brownian growth and a sunflower

[Page 4764](brownian-tree.mjs) seeds cell 55 in a 10 × 10 grid. The
16-bit recurrence `s = (25173s + 13849) mod 65536` starts at 123.
A fresh draw chooses the starting cell of each walker, retrying occupied
cells. Subsequent draws select one of four directions. Walkers stay put
at a blocked boundary and stick at their last free cell on first contact
with the tree. The stream lists the seed and 31 attachments in growth
order, encoding each coordinate as 10y + x.

[Page 12019](sunflower.mjs) uses Vogel's sunflower model. Each of 500
seeds advances by the golden angle π(3 − √5) at radius ⌊100√n⌋ starting
with n = 0. Four decimal places approximate the rotation coefficients.
The oracle checks all 500 coordinate pairs against the analytic spiral
to within 37 units, less than the rendered seed radius of 70.

Draw either stream with [display-growth.mjs](display-growth.mjs). For
example, the following commands use the independent Python solutions.

```sh
for page in 4764 12019
do
  node -p "require('./examples/rosetta/$page.json').sources.python" |
    python3 | node examples/rosetta/integer-search/display-growth.mjs "$page" > "$page.svg"
done
```
