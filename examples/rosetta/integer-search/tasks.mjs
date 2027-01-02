import { pellNumbers } from './pell.mjs';
import { jacobsthal } from './jacobsthal.mjs';
import { primeTriangle } from './prime-triangle.mjs';
import { egyptian } from './egyptian.mjs';
import { goodstein } from './goodstein.mjs';
import { permutationCycles, factoradic } from './permutation-indices.mjs';
import { engel } from './engel.mjs';
import { exponentiation, powerOrder } from './exponentiation.mjs';
import { integerness } from './integerness.mjs';
import { setBitBounds } from './set-bit-bounds.mjs';
import { byteSequence } from './sequence.mjs';
import { linePrinter, yearCalendar } from './year-calendar.mjs';
import { factorialPrimes } from './factorial-primes.mjs';
import { superPoulet } from './pseudoprimes.mjs';
import { iccanobif, oneTwo, wieferich } from './wheel-searches.mjs';
import { markov } from './markov.mjs';
import { fixedRecords } from './fixed-records.mjs';
import { punchedCards } from './punched-cards.mjs';
import { decimalCarry } from './decimal-carry.mjs';
import { opticalAnalysis, optics } from './optics.mjs';
import { paraffins } from './paraffins.mjs';
import { tropical } from './tropical.mjs';
import { matrixPower } from './matrix-power.mjs';
import { perlin } from './perlin.mjs';
import { hexDump } from './hex-dump.mjs';
import { fractran } from './fractran.mjs';
import { millerRabin } from './miller-rabin.mjs';
import { ordinal, rainbow } from './ordinal-rainbow.mjs';
import { binomialPrimes } from './binomial-primes.mjs';
import { adicRoot, multiplicativeOrder } from './order-and-roots.mjs';
import { hashJoin } from './hash-join.mjs';
import { mersenneFactor, wolstenholme } from './prime-tests.mjs';
import { brownianTree } from './brownian-tree.mjs';
import { sunflower } from './sunflower.mjs';
import { mobiusStrip, kleinBottle } from './twisted-mesh.mjs';
import { lorenz } from './lorenz.mjs';
import { benford } from './benford.mjs';
import { adic } from './adic.mjs';
import { racing } from './racing.mjs';
import { timeBudget } from './time-budget.mjs';
import { sphereCut } from './sphere-cut.mjs';
import { entropy } from './entropy.mjs';
import { perceptron } from './perceptron.mjs';
import { randomRaster, rectangleStrip } from './strip.mjs';
import { congruences, modularInverse, jacobi } from './congruences.mjs';
import { countdown } from './countdown.mjs';
import { longStairs } from './long-stairs.mjs';
import { zeroPower } from './zero-power.mjs';
import { brilliant } from './brilliant.mjs';
import { castingOut } from './casting-out.mjs';
import { cycleDetection } from './cycle-detection.mjs';
import { gaussianPrimes } from './gaussian-primes.mjs';
import { primeSpiral } from './prime-spiral.mjs';
import { dithering } from './dithering.mjs';
import { rice } from './rice.mjs';
import { giuga } from './giuga.mjs';
import { primeReciprocals } from './primeReciprocals.mjs';
import { quadSeeds, pentaSeeds } from './quadSeeds.mjs';
import { primePartitions } from './primePartitions.mjs';
import { cubefree } from './cubefree.mjs';
import { zsigmondy } from './zsigmondy.mjs';
import { powerFormulas } from './powerFormulas.mjs';
import { mobius, mertens } from './mobius.mjs';
import { idoneal } from './idoneal.mjs';
import { sisyphus } from './sisyphus.mjs';
import { seededClusters } from './seededClusters.mjs';
import { medianTree } from './medianTree.mjs';
import { parallelRows } from './parallelRows.mjs';
import { recalledValues } from './recalledValues.mjs';
import { motzkinTerms } from './motzkinTerms.mjs';
import { pellSolutions } from './pellSolutions.mjs';
import { octalCounter } from './octalCounter.mjs';
import { stairs } from './stairs.mjs';
import { rightTriangles } from './pythagorean.mjs';
import { selfContained } from './self-contained.mjs';
import { decimalCounting } from './decimalCounting.mjs';
import { rotationBlocks } from './rotationBlocks.mjs';
import { compensated } from './compensated.mjs';
import { iterators } from './iterators.mjs';
import { nimbers } from './nimbers.mjs';
import { harmonicTerms } from './harmonicTerms.mjs';
import { practical } from './practical.mjs';
import { repeatedTuples } from './repeatedTuples.mjs';
import { tinyHeap } from './tinyHeap.mjs';
import { solveTwentyFour } from './solveTwentyFour.mjs';
import { numberedDeal } from './numberedDeal.mjs';
import { runningStats } from './runningStats.mjs';
import { groupStage } from './groupStage.mjs';
import { blossom } from './blossom.mjs';
import { cliques } from './cliques.mjs';
import { splitList } from './splitList.mjs';
import { fairTurns } from './fairTurns.mjs';
import { blocks } from './blocks.mjs';
import { cards } from './cards.mjs';
import { copyCycle } from './copyCycle.mjs';
import { phraseCodes } from './phraseCodes.mjs';
import { nearest } from './nearest.mjs';
import { shipping } from './shipping.mjs';
import { vending } from './vending.mjs';
import { faceWalk } from './faceWalk.mjs';
import { relink } from './relink.mjs';
import { edgeTrace } from './edgeTrace.mjs';
import { penrose } from './penrose.mjs';
import { roundCube } from './roundCube.mjs';
import { hough } from './hough.mjs';
import { lettering } from './lettering.mjs';
import { dynamics } from './dynamics.mjs';
import { printMedia } from './printMedia.mjs';
import { turtleHouse } from './turtleHouse.mjs';
import { duality } from './duality.mjs';
import { drift } from './drift.mjs';
import { plasma } from './plasma.mjs';
import { pentaflake } from './pentaflake.mjs';
import { superellipse } from './superellipse.mjs';
import { regularStar } from './regular-star.mjs';
import { heapPortrait } from './heap-portrait.mjs';
import { rangeErrors } from './range-errors.mjs';
import { arenaCells } from './arena-cells.mjs';
import { rainfallMean } from './rainfall-mean.mjs';
import { chvatalClosure } from './chvatal-closure.mjs';
import { crowdDiversity } from './crowd-diversity.mjs';
import { divisionColumns } from './division-columns.mjs';
import { nextCombination } from './next-combination.mjs';
import { realOperations } from './real-operations.mjs';
import { periodRatio } from './period-ratio.mjs';
import { directedVectors } from './directed-vectors.mjs';
import { infiniteCells } from './infinite-cells.mjs';
import { fourIndex } from './four-index.mjs';
import { separateTiles } from './separate-tiles.mjs';
import { uniformSpline } from './uniform-spline.mjs';
import {
  monoStripes,
  colorStripes,
  colorBars,
  contrastBars,
} from './test-cards.mjs';
import { listRank } from './list-rank.mjs';
import { binaryRadix } from './binary-radix.mjs';
import { positEncode } from './posit-encode.mjs';
import { positDecode } from './posit-decode.mjs';
import { wuRaster } from './wu-raster.mjs';
import { enlargeTiles } from './enlarge-tiles.mjs';
import { thresholdTiles } from './threshold-tiles.mjs';
import { nounChart } from './noun-chart.mjs';
import { multiPattern } from './multi-pattern.mjs';
import { anglePairs } from './angle-pairs.mjs';
import { quadratureFive } from './quadrature-five.mjs';
import { sturmCubics } from './sturm-cubics.mjs';
import { quartics, polynomials } from './gaussian-roots.mjs';
import { descent } from './descent.mjs';
import { deltaValues } from './delta-values.mjs';
import { realIntervals } from './real-intervals.mjs';
import { quaterImaginary } from './quater-imaginary.mjs';
import { continuedConstants } from './continued-constants.mjs';
import { clipBand } from './clip-band.mjs';
import { clipSquare } from './clip-square.mjs';
import { matchingPhases } from './matching-phases.mjs';
import { avlCases } from './avl-cases.mjs';
import { palindromeTree } from './palindrome-tree.mjs';
import { suffixEdges } from './suffix-edges.mjs';
import { rootedBags } from './rooted-bags.mjs';
import { tanhSinh } from './tanh-sinh.mjs';
import { minkowskiMap } from './minkowski-map.mjs';
import { relativeComparison } from './relative-comparison.mjs';
import { eulerIdentity } from './euler-identity.mjs';
import { gammaValues } from './gamma-values.mjs';
import { normalSample } from './gaussian.mjs';
import { normalVariates } from './normal-variates.mjs';
import { pearson } from './pearson.mjs';
import { rayCasting } from './casting.mjs';
import { medianHull } from './median-hull.mjs';
import { adaptiveSimpson } from './adaptive-simpson.mjs';
import { bipyramid } from './bipyramid.mjs';
import { newtonSystem } from './newton-system.mjs';
import { lzComplexity } from './lz-complexity.mjs';
import { cuts } from './rectangle-cuts.mjs';
import { meanTime } from './mean-time.mjs';
import { meanAngles } from './angles.mjs';
import { rungeKutta } from './rk.mjs';
import { lengthUnits } from './measures.mjs';
import { medianFilter } from './median-filter.mjs';
import { leastSquares } from './least-squares.mjs';
import { bernstein } from './bernstein.mjs';
import { quaternion } from './quaternion.mjs';
import { complexArithmetic } from './complex.mjs';
import { romberg } from './romberg.mjs';
import { ramsey } from './ramsey.mjs';
import { cubicEigenvalues } from './cubic-roots.mjs';
import { baselSum } from './finite-sum.mjs';
import { christofides } from './christofides.mjs';
import { johnson } from './johnson.mjs';
import { logicalOperations, ternaryLogic } from './logic.mjs';
import { byteOperations } from './byte-operations.mjs';
import { awakening } from './awakening.mjs';
import { eulerCircuit } from './euler-circuit.mjs';
import { pfaffian } from './pfaffian.mjs';
import { wavelet } from './wavelet.mjs';
import { jury, routh } from './stability.mjs';
import { butterworth } from './butterworth.mjs';
import { forest } from './forest.mjs';
import { colourWheel } from './colour-wheel.mjs';
import { spongeOne, spongeTwo } from './sponges.mjs';
import { rotatingCube, houseAndBars, aircraft } from './models.mjs';
import { riemannSurface, catenoid, sphere, stadium } from './surfaces.mjs';
import { frameSequences } from './frame-sequences.mjs';
import { pendulum, vibratingRectangles } from './motion.mjs';
import { pythagorasTree } from './pythagoras-tree.mjs';
import { threePoints, rodrigues } from './curve-rotation.mjs';
import { babylonian } from './babylonian.mjs';
import { chaosGame, fern } from './iterated-maps.mjs';
import { fractalTree } from './fractal-tree.mjs';
import { hilbert, peano } from './space-filling.mjs';
import { dragon, fibonacciWord } from './folding-curves.mjs';
import { koch, arrowhead } from './subdivision.mjs';
import { flowControl } from './flow-control.mjs';
import { diagonalCurve } from './diagonal-curve.mjs';
import { squareCurve } from './square-curve.mjs';
import { archimedean, polyspiral, coordinatePairs } from './spirals.mjs';
import { mandelbrot, juliaSet, voronoi } from './escape-plots.mjs';
import { enclosingSphere } from './enclosing-sphere.mjs';
import { sierpinski } from './sierpinski.mjs';
import { regression } from './regression.mjs';
import { marchingSquares } from './marching-squares.mjs';
import { faulhaber } from './faulhaber.mjs';
import { bogosort, cardShuffles } from './random-sorts.mjs';
import { callbackArray, orderedRecords, mergeMaps } from './record-arrays.mjs';
import { priceFraction } from './price-fraction.mjs';
import { convolution } from './convolution.mjs';
import {
  grayscale,
  bitmapDifference,
  munchingSquares,
} from './bitmap-channels.mjs';
import { lineCircle } from './line-circle.mjs';
import { orderedPartitions } from './ordered-partitions.mjs';
import { decimalPlaces, vanDerCorput } from './radix-points.mjs';
import { chessRank } from './chess-rank.mjs';
import { automatonBytes } from './automaton-bytes.mjs';
import {
  annulus,
  withoutReplacement,
  adjacentDigits,
} from './sampled-data.mjs';
import { circumcircle } from './circumcircle.mjs';
import { vectorProducts } from './vector-products.mjs';
import { midpoint, flood } from './circle-fill.mjs';
import { bezierQuadratic, bezierCubic } from './bezier.mjs';
import { bitmap, line } from './raster.mjs';
import { sandpile } from './sandpile.mjs';
import { elementary } from './elementary.mjs';
import { chord } from './chord.mjs';
import { twelve } from './twelve-statements.mjs';
import { libcRandom } from './libc-random.mjs';
import { hourglasses } from './hourglasses.mjs';
import { sattolo, knuth, randomItem } from './shuffles.mjs';
import { cramer } from './cramer.mjs';
import { gaussian, detPerm } from './matrix-products.mjs';
import { eulerGamma } from './euler-gamma.mjs';
import { variableLength } from './variable-length.mjs';
import { monty, monteCarlo } from './simulations.mjs';
import { attributes, nestedSearch } from './sampling.mjs';
import { collection, hashArrays, createMap, iterateMap } from './maps.mjs';
import { treeForms } from './tree-forms.mjs';
import { nestedLists } from './nested-lists.mjs';
import { queueDefinition, queueUsage, priorityQueue } from './queues.mjs';
import { doubleList } from './double-list.mjs';
import {
  insertSingle,
  insertDouble,
  removeSingle,
  removeDouble,
} from './link-edits.mjs';
import { singleWalk, doubleWalk, reversal } from './link-traversal.mjs';
import { singleNode, doubleNode } from './link-records.mjs';
import { cooling } from './cooling.mjs';
import { means } from './means.mjs';
import { unity } from './unity.mjs';
import { fft, dft } from './fourier.mjs';
import { cosineTriples } from './cosine-triples.mjs';
import { nthRoot } from './nth-root.mjs';
import { eulerNumber, golden } from './constants.mjs';
import { quadratic } from './quadratic.mjs';
import { median } from './median.mjs';
import { rationalTerms } from './rational-terms.mjs';
import { rangeMap, arcLength, agm } from './scaled-functions.mjs';
import { cubicRoots, rootDigits } from './real-roots.mjs';
import { decimalFraction, temperature, bearings } from './decimal-inputs.mjs';
import { adjoint } from './adjoint.mjs';
import { simplify } from './simplify.mjs';
import { wheels } from './wheels.mjs';
import { rms } from './root-mean-square.mjs';
import { rref } from './rref.mjs';
import { sieve } from './eratosthenes.mjs';
import { synthetic } from './synthetic.mjs';
import { lineAutomaton, life } from './automata.mjs';
import { heldKarp } from './held-karp.mjs';
import { boruvka } from './boruvka.mjs';
import { colouring } from './colouring.mjs';
import { floyd } from './floyd-warshall.mjs';
import { inverse } from './gauss-jordan.mjs';
import { convergents } from './convergents.mjs';
import { lagrange } from './lagrange.mjs';
import { strassen } from './seven-products.mjs';
import { banker } from './banker.mjs';
import { stack, symmetric } from './compact-collections.mjs';
import { shortestPath } from './shortest-path.mjs';
import { dice } from './dice.mjs';
import { transform } from './continued-transform.mjs';
import { pegs } from './pegs.mjs';
import { jaccard, brackets } from './sets-and-brackets.mjs';
import { arithmeticDerivative } from './arithmetic-derivative.mjs';
import { traversal, missing } from './traversals.mjs';
import { dwelling, knapsack } from './dwelling.mjs';
import { moser, lanterns } from './region-counts.mjs';
import { change } from './change.mjs';
import { lookAndSay, zeckendorf } from './decimal-sequences.mjs';
import { lastItem } from './last-item.mjs';
import { adder } from './adder.mjs';
import { intervals, consolidation } from './consolidation.mjs';
import { gapped, cantor } from './gapped.mjs';
import { negativeRadix } from './negative-radix.mjs';
import { quickselect } from './quickselect.mjs';
// Each case pairs a JavaScript reference with a separately written Python
// solution. The expected rows come from explicit results or a third method.
import { rightAdjacent } from './right-adjacent.mjs';
import { wilson, hamming, ranges } from './small-integers.mjs';
import { centroid, identity } from './geometry-grids.mjs';
import { powerSet, setOps } from './small-sets.mjs';
import { arrangements } from './permutations.mjs';
import { even, jortSort } from './array-predicates.mjs';
import { concatenate, lexicographic, cartesian } from './array-methods.mjs';
import { textScalars } from './text-scalars.mjs';
import { hull } from './hull.mjs';
import { overlaps } from './convex.mjs';
import { lines, ray } from './intersections.mjs';
import { largestGap, bcd, complement } from './digit-operations.mjs';
import { pascal, pascalMatrices, walsh } from './combinatorial-matrices.mjs';
import { horner, longDivision, differences } from './polynomials.mjs';
import { tournament, dot, shoelace } from './vector-geometry.mjs';
import { mean, adjacent, derivative, five } from './samples.mjs';
import { mersenne } from './mersenne.mjs';
import { queens } from './queens.mjs';
import { upsideDown, dividuus } from './decimal-roots.mjs';
import { triples, disjoint } from './small-sorts.mjs';
import { kempner, parity, populationPrimes } from './classifications.mjs';
import { rectangles } from './rectangles.mjs';
import { containsPoint, gasket, timesTable } from './triangles.mjs';
import { products } from './products.mjs';
import { division, population } from './expansions.mjs';
import { rows } from './rows.mjs';
import { calendar } from './calendar.mjs';
import { validation } from './validation.mjs';
import {
  sequence,
  prime,
  trialDivision,
  composite,
  indent,
} from './primes.mjs';
import { searches } from './sequences.mjs';
import { digitSearches } from './digit-searches.mjs';
import { divisibility } from './divisibility.mjs';
import { decimal } from './decimal.mjs';
import { modular } from './modular.mjs';
import { matrices } from './matrices.mjs';
import { magicConstants } from './magic.mjs';
import { collections } from './collections.mjs';
import { lists } from './lists.mjs';
import { arrayScans } from './array-scans.mjs';
import { increasing } from './increasing.mjs';
import { wallet } from './wallet.mjs';
import { positions } from './positions.mjs';
import { puzzles } from './puzzles.mjs';
import { fourSquares } from './four-squares.mjs';
import { hexDigits } from './hex-digits.mjs';
import { selections } from './combinations.mjs';
import { sorts } from './sorts.mjs';
import { recurrences } from './recurrences.mjs';
import { arithmetic } from './arithmetic.mjs';
import { constrained } from './constrained.mjs';
import { primePairs } from './prime-pairs.mjs';
import { primePatterns } from './prime-patterns.mjs';
import { divisorCounts } from './divisor-counts.mjs';
import { representations } from './representations.mjs';
import { digitPrimes, primeSeries, squareTwins } from './prime-digits.mjs';

const squares = sequence(31).map((n) => n * n);
const basic = [
  {
    pageid: 14003,
    revision: 412795,
    expected: [501],
    js: `let n = 1;
while (n * n - (n - 1) * (n - 1) <= 1000) {
  n++;
}
console.log(n);`,
    python: `index = 1
gap = 1
while gap <= 1000:
    index = index + 1
    gap = gap + 2
print(index)`,
  },
  {
    pageid: 14023,
    revision: 420298,
    expected: squares.filter((n) => n > 99 && n % 2 === 1),
    js: `for (let root = 10; root * root < 1000; root++) {
  if (root % 2 !== 0) {
    console.log(root * root);
  }
}`,
    python: `root = 11
square = 121
while square < 1000:
    print(square)
    root = root + 2
    square = root * root`,
  },
  {
    pageid: 13942,
    revision: 420669,
    expected: [16 * 9 * 5 * 7 * 11 * 13 * 17 * 19],
    js: `function gcd(a, b) {
  while (b !== 0) {
    const next = a % b;
    a = b;
    b = next;
  }
  return a;
}
let multiple = 1;
for (let n = 2; n <= 20; n++) {
  multiple = Math.trunc(multiple / gcd(multiple, n)) * n;
}
console.log(multiple);`,
    python: `stride = 1
factor = 2
while factor <= 20:
    trial = stride
    residue = trial % factor
    while residue != 0:
        trial = trial + stride
        residue = trial % factor
    stride = trial
    factor = factor + 1
print(stride)`,
  },
  {
    pageid: 12044,
    revision: 417791,
    expected: sequence(33)
      .filter((n) => ![1, 8, 27].includes(n))
      .map((n) => n * n),
    js: `let count = 0;
let root = 1;
let cube = 1;
while (count < 30) {
  const square = root * root;
  while (cube * cube * cube < square) {
    cube++;
  }
  if (cube * cube * cube !== square) {
    console.log(square);
    count++;
  }
  root++;
}`,
    // A positive square is also a cube exactly when its root is a cube.
    python: `root = 1
seed = 1
skip = 1
left = 30
while left > 0:
    if root != skip:
        square = root * root
        print(square)
        left = left - 1
    if root == skip:
        seed = seed + 1
        skip = seed * seed
        skip = skip * seed
    root = root + 1`,
  },
  {
    pageid: 13317,
    revision: 420673,
    expected: sequence(100).map((n) =>
      sequence(n).reduce((sum, d) => sum + (n % d === 0 ? d : 0), 0)
    ),
    js: `for (let value = 1; value <= 100; value++) {
  let total = 0;
  for (let factor = 1; factor * factor <= value; factor++) {
    if (value % factor === 0) {
      total += factor;
      const other = Math.trunc(value / factor);
      if (other !== factor) {
        total += other;
      }
    }
  }
  console.log(total);
}`,
    python: `candidate = 1
while candidate <= 100:
    divisor = candidate
    total = 0
    while divisor > 0:
        residue = candidate % divisor
        if residue == 0:
            total = total + divisor
        divisor = divisor - 1
    print(total)
    candidate = candidate + 1`,
  },
  {
    pageid: 14085,
    revision: 420967,
    expected: sequence(10000, 0).filter((n) =>
      String(n * n).endsWith(String(n))
    ),
    js: `let modulus = 10;
for (let n = 0; n < 10000; n++) {
  if (n === modulus) {
    modulus *= 10;
  }
  if ((n * n) % modulus === n) {
    console.log(n);
  }
}`,
    python: `place = 10
candidate = 0
while place <= 10000:
    while candidate < place:
        previous = candidate - 1
        gap = candidate * previous
        residue = gap % place
        if residue == 0:
            print(candidate)
        candidate = candidate + 1
    place = place * 10`,
  },
  {
    pageid: 14067,
    revision: 420702,
    expected: squares.filter((n) => prime(n + 1)),
    js: `${trialDivision}for (let n = 1; n * n < 1000; n++) {
  const square = n * n;
  if (isPrime(square + 1) === 1) {
    console.log(square);
  }
}`,
    python: `root = 1
value = 1
while value < 1000:
    candidate = value + 1
${indent(composite)}
    if marked == 0:
        print(value)
    root = root + 1
    value = root * root`,
  },
  {
    pageid: 13490,
    revision: 420701,
    expected: sequence(199)
      .map((n) => n ** 3 + 2)
      .filter(prime),
    js: `${trialDivision}for (let n = 1; n < 200; n++) {
  const candidate = n * n * n + 2;
  if (isPrime(candidate) === 1) {
    console.log(candidate);
  }
}`,
    python: `seed = 1
while seed < 200:
    cube = seed * seed
    cube = cube * seed
    candidate = cube + 2
${indent(composite)}
    if marked == 0:
        print(candidate)
    seed = seed + 2`,
  },
  {
    pageid: 14119,
    revision: 420662,
    expected: [2, 3, 5, 13, 89, 233, 1597, 28657, 514229],
    js: `${trialDivision}let a = 0;
let b = 1;
let found = 0;
while (found < 9) {
  if (isPrime(b) === 1) {
    console.log(b);
    found++;
  }
  const next = a + b;
  a = b;
  b = next;
}`,
    python: `previous = 1
candidate = 2
left = 9
while left > 0:
${indent(composite)}
    if marked == 0:
        print(candidate)
        left = left - 1
    nextterm = candidate + previous
    previous = candidate
    candidate = nextterm`,
  },
];

// The generator, per-page tests and the two-engine native probes all use
// this registry. Split the two larger mixed families over existing jobs.
const recursive = new Set([560, 1204, 5347, 6938, 10211, 10480]);
const theory = new Set([13318, 13714, 13720, 13833, 13839, 14054, 14124]);
export const integerGroups = {
  'rosetta-vectors': [
    mean,
    randomRaster,
    rectangleStrip,
    perceptron,
    entropy,
    sphereCut,
    mobiusStrip,
    kleinBottle,
    lorenz,
    racing,
    timeBudget,
    means,
    median,
    rms,
    rangeMap,
    arcLength,
    agm,
    adjacent,
    five,
    tournament,
    dot,
    shoelace,
    largestGap,
    bcd,
    adder,
    brackets,
    complement,
    rightAdjacent,
    singleNode,
    doubleNode,
    vectorProducts,
    attributes,
    annulus,
    withoutReplacement,
    adjacentDigits,
    nestedSearch,
    directedVectors,
    uniformSpline,
    anglePairs,
    rayCasting,
    bipyramid,
    threePoints,
    rodrigues,
    fft,
    dft,
    lines,
    simplify,
    ray,
    cosineTriples,
    chord,
  ],
  'rosetta-algebra': [
    tropical,
    exponentiation,
    powerOrder,
    zeroPower,
    derivative,
    horner,
    cubicRoots,
    rootDigits,
    nthRoot,
    lagrange,
    quadratic,
    eulerGamma,
    synthetic,
    longDivision,
    differences,
    pascal,
    faulhaber,
    regression,
    complexArithmetic,
    quaternion,
    bernstein,
    powerFormulas,
    mobius,
    mertens,
    idoneal,
    motzkinTerms,
    pellSolutions,
    octalCounter,
    stairs,
    sturmCubics,
    quartics,
    polynomials,
    cubicEigenvalues,
    jury,
    routh,
    butterworth,
    harmonicTerms,
    infiniteCells,
    realOperations,
    realIntervals,
    periodRatio,
    relativeComparison,
    continuedConstants,
    quaterImaginary,
    lengthUnits,
    newtonSystem,
    eulerIdentity,
    compensated,
    gammaValues,
  ],
  'rosetta-text-scalars': [
    optics,
    opticalAnalysis,
    perlin,
    hexDump,
    ordinal,
    rainbow,
    ...textScalars,
    phraseCodes,
    ...lettering,
    ...printMedia,
    nounChart,
    multiPattern,
    palindromeTree,
    suffixEdges,
  ],
  'rosetta-geometry': [
    rightTriangles,
    sierpinski,
    koch,
    dragon,
    hilbert,
    fractalTree,
    ...frameSequences,
    pendulum,
    vibratingRectangles,
    riemannSurface,
    catenoid,
    sphere,
    stadium,
    rotatingCube,
    houseAndBars,
    aircraft,
    spongeOne,
    spongeTwo,
    colourWheel,
    pythagorasTree,
    chaosGame,
    fern,
    peano,
    fibonacciWord,
    arrowhead,
    squareCurve,
    diagonalCurve,
    archimedean,
    babylonian,
    polyspiral,
    coordinatePairs,
    bitmapDifference,
    munchingSquares,
    line,
    midpoint,
    circumcircle,
    enclosingSphere,
    lineCircle,
    flood,
    bezierQuadratic,
    bezierCubic,
    ...overlaps,
    hull,
    centroid,
    identity,
    moser,
  ],
  'rosetta-array-methods': [
    concatenate,
    lexicographic,
    cartesian,
    even,
    jortSort,
    ...arrangements,
    powerSet,
    gapped,
    intervals,
    consolidation,
    setOps,
    symmetric,
    singleWalk,
    doubleWalk,
    reversal,
    sattolo,
    knuth,
    bogosort,
    cardShuffles,
    randomItem,
    collection,
    hashArrays,
    createMap,
    iterateMap,
    callbackArray,
    orderedRecords,
    mergeMaps,
    rotationBlocks,
    iterators,
    repeatedTuples,
    splitList,
    copyCycle,
    relink,
    separateTiles,
    monoStripes,
    colorStripes,
    colorBars,
    contrastBars,
    enlargeTiles,
    thresholdTiles,
  ],
  'rosetta-integer-search': basic,
  'rosetta-prime-sequences': searches.filter(
    ({ pageid }) => !theory.has(pageid)
  ),
  'rosetta-number-theory': searches.filter(({ pageid }) => theory.has(pageid)),
  'rosetta-digit-searches': [
    ...digitSearches,
    upsideDown,
    dividuus,
    castingOut,
  ],
  'rosetta-divisibility': [
    millerRabin,
    binomialPrimes,
    mersenneFactor,
    wolstenholme,
    ...divisibility,
    kempner,
    arithmeticDerivative,
  ],
  'rosetta-prime-pairs': primePairs,
  'rosetta-recursive-sorts': sorts.filter(({ pageid }) =>
    recursive.has(pageid)
  ),
  'rosetta-sorting': [
    permutationCycles,
    factoradic,
    ...sorts.filter(({ pageid }) => !recursive.has(pageid)),
    triples,
    disjoint,
    quickselect,
    tinyHeap,
    nextCombination,
    binaryRadix,
    avlCases,
    heapPortrait,
    medianHull,
    listRank,
  ],
  'rosetta-collections': [
    ...collections,
    fractran,
    hashJoin,
    ...lists,
    ...arrayScans,
    increasing,
    lastItem,
    traversal,
    jaccard,
    stack,
    queueDefinition,
    sisyphus,
    seededClusters,
    medianTree,
    parallelRows,
    recalledValues,
    queueUsage,
    priorityQueue,
    wheels,
    insertSingle,
    insertDouble,
    removeSingle,
    removeDouble,
    blocks,
    blossom,
    cliques,
    matchingPhases,
    rootedBags,
    chvatalClosure,
    arenaCells,
  ],
  'rosetta-matrices': [
    matrixPower,
    dithering,
    ...matrices,
    magicConstants,
    ...rectangles,
    timesTable,
    gasket,
    cantor,
    lineAutomaton,
    elementary,
    automatonBytes,
    sandpile,
    life,
    medianFilter,
    cuts,
    lzComplexity,
    forest,
    containsPoint,
    strassen,
    inverse,
    rref,
    adjoint,
    unity,
    cramer,
    gaussian,
    detPerm,
    pfaffian,
    wavelet,
    pascalMatrices,
    walsh,
  ],
  'rosetta-modular': [
    adicRoot,
    multiplicativeOrder,
    congruences,
    modularInverse,
    jacobi,
    ...modular,
    ...puzzles,
    queens,
    lanterns,
    pegs,
    nimbers,
    practical,
    primePartitions,
    cubefree,
    zsigmondy,
    sieve,
    wilson,
    giuga,
    primeReciprocals,
    quadSeeds,
    pentaSeeds,
    hamming,
    change,
    fourIndex,
    ranges,
  ],
  'rosetta-decimal': [
    integerness,
    decimalCarry,
    ...decimal,
    ...positions,
    division,
    byteOperations,
    ternaryLogic,
    logicalOperations,
    transform,
    convergents,
    rationalTerms,
    decimalFraction,
    temperature,
    bearings,
    decimalCounting,
    runningStats,
    rangeErrors,
    rainfallMean,
    crowdDiversity,
    divisionColumns,
    normalSample,
    normalVariates,
    pearson,
    meanAngles,
    meanTime,
    leastSquares,
  ],
  'rosetta-prime-patterns': [
    pellNumbers,
    jacobsthal,
    primeTriangle,
    ...primePatterns,
    iccanobif,
    oneTwo,
    wieferich,
    superPoulet,
    factorialPrimes,
    mersenne,
    primeSpiral,
    gaussianPrimes,
    brilliant,
  ],
  'rosetta-numeric-puzzles': [
    longStairs,
    ...arithmetic,
    ...calendar,
    dwelling,
    flowControl,
    missing,
    solveTwentyFour,
    countdown,
    drift,
    plasma,
    pentaflake,
    superellipse,
    regularStar,
    turtleHouse,
    duality,
  ],
  'rosetta-recurrences': [
    byteSequence,
    engel,
    goodstein,
    egyptian,
    paraffins,
    cycleDetection,
    brownianTree,
    sunflower,
    benford,
    adic,
    selfContained,
    ...recurrences,
    ...products,
    ...rows,
    lookAndSay,
    eulerNumber,
    baselSum,
    golden,
    dice,
    awakening,
    cooling,
    ...dynamics,
    quadratureFive,
    descent,
    deltaValues,
    tanhSinh,
    minkowskiMap,
    adaptiveSimpson,
    rungeKutta,
    romberg,
  ],
  'rosetta-constrained': [
    ...constrained,
    ...selections,
    wallet,
    fourSquares,
    knapsack,
    heldKarp,
    johnson,
    christofides,
    eulerCircuit,
    banker,
    colouring,
    ramsey,
    doubleList,
    hourglasses,
    twelve,
    monty,
    monteCarlo,
    numberedDeal,
    groupStage,
    fairTurns,
    ...cards,
    shipping,
    vending,
    faceWalk,
    edgeTrace,
    nearest,
    shortestPath,
    floyd,
    boruvka,
  ],
  'rosetta-representations': [
    setBitBounds,
    yearCalendar,
    linePrinter,
    punchedCards,
    fixedRecords,
    markov,
    rice,
    zeckendorf,
    negativeRadix,
    nestedLists,
    orderedPartitions,
    treeForms,
    variableLength,
    decimalPlaces,
    priceFraction,
    vanDerCorput,
    libcRandom,
    chessRank,
    ...representations,
    hexDigits,
    ...validation,
    population,
    parity,
    populationPrimes,
    penrose,
    roundCube,
    hough,
    positEncode,
    positDecode,
    wuRaster,
    clipBand,
    clipSquare,
    bitmap,
    grayscale,
    convolution,
    marchingSquares,
    mandelbrot,
    juliaSet,
    voronoi,
  ],
  'rosetta-prime-digits': [...digitPrimes, ...primeSeries, squareTwins],
  'rosetta-divisor-counts': divisorCounts,
};
export const tasks = Object.values(integerGroups).flat();
