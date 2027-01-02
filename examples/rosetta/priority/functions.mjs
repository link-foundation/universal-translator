import { airMass } from './air-mass.mjs';
import { biorhythms } from './biorhythms.mjs';
import { multiBasePrimes } from './multi-base-primes.mjs';
import { primeCategories } from './prime-categories.mjs';
import { cumulativeDeviation, movingAverage } from './running-statistics.mjs';
import { exponential, extensiblePrimes } from './generators.mjs';
import { chowla } from './chowla.mjs';
import { factorSubstrings } from './factor-substrings.mjs';
import { metallicRatios } from './metallic-ratios.mjs';
import { powerTree } from './power-tree.mjs';
import { superDigits } from './super-digits.mjs';
import { apollonius } from './apollonius.mjs';
import { welch } from './welch.mjs';
import { chebyshev } from './chebyshev.mjs';
import { pValues } from './p-values.mjs';
import { nBody } from './n-body.mjs';
import { chiSquared } from './chi-squared.mjs';
import { coinProblems } from './coin-problems.mjs';
import { ramanujan } from './ramanujan.mjs';
import { integerRoots } from './integer-roots.mjs';
import { pisano } from './pisano.mjs';
import { resistance } from './resistance.mjs';
import { resistanceNetwork } from './resistance-network.mjs';
import { circleArea } from './circle-area.mjs';
import { integration } from './integration.mjs';
import { haversine } from './haversine.mjs';
import { angles } from './angles.mjs';
import { mertens } from './mertens.mjs';
import { apery } from './apery.mjs';
import { intersections, steffensen } from './parabolas.mjs';
import { splitmix } from './splitmix64.mjs';
import { xorshift, pcg32 } from './word-streams.mjs';
import { mrg } from './mrg32k3a.mjs';
import { eulerPowers } from './euler-powers.mjs';
import { cordic } from './cordic.mjs';
import { thiele } from './thiele.mjs';
import { svd } from './svd.mjs';
import { qr } from './qr.mjs';
import { lu } from './lu.mjs';
import { cholesky } from './cholesky.mjs';
import { tetraprimes } from './tetraprimes.mjs';
import { autogram } from './autogram.mjs';
import { fibonacciMatrix } from './fibonacci-matrix.mjs';
import { leadingPowers } from './leading-powers.mjs';
import { thinning } from './thinning.mjs';
import { blum } from './blum.mjs';
import { compass } from './compass.mjs';
import { arithmeticTree } from './arithmetic-tree.mjs';
import { xmlOutput } from './xml-output.mjs';
import { topswops } from './topswops.mjs';
import { legendre } from './legendre.mjs';
import { primeNeighbors } from './prime-neighbors.mjs';
import { primePartitions } from './prime-partitions.mjs';
import { factorWidths } from './factor-widths.mjs';
import { exponentialSums } from './exponential-sums.mjs';
import { upc } from './upc.mjs';
import { dateManipulation } from './date-manipulation.mjs';
import { addressesTask } from './addresses.mjs';
import { radixInput, radixOutput } from './radices.mjs';
import { quadruples } from './quadruples.mjs';
import { isin } from './isin.mjs';
import { iban } from './iban.mjs';
import { ipAddress } from './ip-address.mjs';
import { verhoeff } from './verhoeff.mjs';
import { sundaram } from './sundaram.mjs';
import { mayan } from './mayan.mjs';
import { discordian } from './discordian.mjs';
import { easter } from './easter.mjs';
import { republican } from './republican.mjs';
import { primorial } from './primorial.mjs';
import { rhonda } from './rhonda.mjs';
import { pancakes } from './pancakes.mjs';
import { noPrimeSums } from './no-prime-sums.mjs';
import { divisorPrefixes } from './divisor-prefixes.mjs';
import { tensorDeconvolution } from './deconvolution-nd.mjs';
import { deconvolution } from './deconvolution.mjs';
import { weightedSubset } from './weighted-subset.mjs';
import { sedol } from './sedol.mjs';
import { diceChecks } from './dice-distribution.mjs';
import { happyPrimes } from './happy-primes.mjs';
import { achilles } from './achilles.mjs';
import { measurement } from './measurement.mjs';
import { fileExtension } from './file-extension.mjs';
import { byteFrames } from './byte-frames.mjs';
import { goldbach } from './goldbach.mjs';
import { primeSum, radicals } from './prime-counts.mjs';
import { amicable } from './amicable.mjs';
import { cusip } from './cusip.mjs';
import { strings } from './strings.mjs';
import { almostIntegers } from './almost-integers.mjs';
import { cubeSums } from './cube-sums.mjs';
import { heronian } from './heronian.mjs';
import { loopPrimes } from './loop-primes.mjs';
import { zigzag } from './zigzag-numbers.mjs';
import { expandSuffixes } from './expand-suffixes.mjs';
import { decimalSuffixes } from './decimal-suffixes.mjs';
import { balancedTrits } from './balanced-trits.mjs';
import { expressionTrees } from './expression-trees.mjs';
import { divisorRanks } from './divisor-ranks.mjs';
import { totientTable } from './totient-table.mjs';
import { divisorPartitions } from './divisor-partitions.mjs';
import { summaryOrbits } from './summary-orbits.mjs';
import { selfNumberBlocks } from './self-number-blocks.mjs';
import { smoothStreams } from './smooth-streams.mjs';
import { reverseOrbits } from './reverse-orbits.mjs';
import { markovRules } from './markov-rules.mjs';
import { leastExponents } from './least-exponents.mjs';
import { pierpontValues } from './pierpont-values.mjs';
import { tokenFrequency } from './token-frequency.mjs';
import { rpnTraces } from './rpn-traces.mjs';
import { exactCents } from './exact-cents.mjs';
import { crossedDigits } from './crossed-digits.mjs';
import { signedDigits } from './signed-digits.mjs';
import { adjacentSums } from './adjacent-sums.mjs';
import { powerfulProducts } from './powerful-products.mjs';
import { twinSums } from './twin-sums.mjs';
import { aliquotPaths } from './aliquot-paths.mjs';
import { squareSplits } from './square-splits.mjs';
import { changedDigits } from './changed-digits.mjs';
import { rotationLeaders } from './rotation-leaders.mjs';
import { truncatedDigits } from './truncated-digits.mjs';
import { padovanWords } from './padovan-words.mjs';
import { abundantRanks } from './abundant-ranks.mjs';
import { offsetPowers } from './offset-powers.mjs';
import { factorialProportions } from './factorial-proportions.mjs';
import { jugglerStats } from './juggler-stats.mjs';
import { specialProducts } from './special-products.mjs';
import { leftSums } from './left-sums.mjs';
import { squarefreeRanges } from './squarefree-ranges.mjs';
import { repeatedNumerals } from './repeated-numerals.mjs';
import { curzonValues } from './curzon-values.mjs';
import { squareChains } from './square-chains.mjs';
import { numeralBases } from './numeral-bases.mjs';
import { orderedFractions } from './ordered-fractions.mjs';
import { cyclopsDigits } from './cyclops-digits.mjs';
import { doublePalindromes } from './double-palindromes.mjs';
import { digitSquares } from './digit-squares.mjs';
import { wordEntropy } from './word-entropy.mjs';
import { fractionalDigits } from './fractional-digits.mjs';
import { nameBoundaries } from './name-boundaries.mjs';
import { csvRecords } from './csv-records.mjs';
import { gstrans } from './gstrans.mjs';
import { phoneWords } from './phone-words.mjs';
import { pangramAlphabets } from './pangram-alphabets.mjs';
import { comparisonFlags } from './comparison-flags.mjs';
import { wordCompletions } from './word-completions.mjs';
import { letterGroups } from './letter-groups.mjs';
import { factorialProducts } from './factorial-products.mjs';
import { factorialDigits } from './factorial-digits.mjs';
import { primeSubtotals } from './prime-subtotals.mjs';
import { divisorRuns } from './divisor-runs.mjs';
import { factorTotals } from './factor-totals.mjs';
import { latticeNorms } from './lattice-norms.mjs';
import { primeCrossings } from './prime-crossings.mjs';
import { primeWheels } from './prime-wheels.mjs';
import { primeRows } from './prime-rows.mjs';
import { primeAnagrams } from './prime-anagrams.mjs';
import { primeDigits } from './prime-digits.mjs';
import { excludedSums } from './excluded-sums.mjs';
import { sixNeighbors } from './six-neighbors.mjs';
import { gapPatterns } from './gap-patterns.mjs';
import { gapWindows } from './gap-windows.mjs';
import { sievedOrders } from './sieved-orders.mjs';
import { integerPaths } from './integer-paths.mjs';
import { diatomicRatios } from './diatomic-ratios.mjs';
import { digitPaths } from './digit-paths.mjs';
import { gapfulRanges } from './gapful-ranges.mjs';
import { divisorSieves } from './divisor-sieves.mjs';
import { neighborFactors } from './neighbor-factors.mjs';
import { estheticRanges } from './esthetic-ranges.mjs';
import { magicPrefixes } from './magic-prefixes.mjs';
import { riseCounts } from './rise-counts.mjs';
import { conwayRatios } from './conway-ratios.mjs';
import { simplexRoots } from './simplex-roots.mjs';
import { sylvesterFractions } from './sylvester-fractions.mjs';
import { partitionTotals } from './partition-totals.mjs';
import { riordanBounds } from './riordan-bounds.mjs';
import { uniqueSums } from './unique-sums.mjs';
import { armstrongSums } from './armstrong-sums.mjs';
import { powerFragments } from './power-fragments.mjs';
import { partitionTriangles } from './partition-triangles.mjs';
import { clusterDensity } from './cluster-density.mjs';
import { diceCycles } from './dice-cycles.mjs';
import { queenArmies } from './queen-armies.mjs';
import { drawerTrials } from './drawer-trials.mjs';
import { samplingLaws } from './sampling-laws.mjs';
import { deductionCounts } from './deduction-counts.mjs';
import { arrayProducts } from './array-products.mjs';
import { setDeals } from './set-deals.mjs';
import { allocationPlans } from './allocation-plans.mjs';
import { houseClues } from './house-clues.mjs';
import { plainMarkup } from './plain-markup.mjs';
import { weightedChoice } from './weighted-choice.mjs';
import { dominoCover } from './domino-cover.mjs';
import { latinSquares } from './latin-squares.mjs';
import { treeWalks } from './tree-walks.mjs';
import { gridWalkers } from './grid-walkers.mjs';
import { randomStreams } from './random-streams.mjs';
import { percolationModels } from './percolation-models.mjs';
import { sortStability } from './sort-stability.mjs';
import { triangleJumps } from './triangle-jumps.mjs';
import { chessPositions } from './chess-positions.mjs';
import { buildOrders } from './build-orders.mjs';
import { gridModels } from './grid-models.mjs';
import { frequencyTables } from './frequency-tables.mjs';
import { sequenceTransforms } from './sequence-transforms.mjs';
import { graphComponents } from './graph-components.mjs';
import { cardWeaves } from './card-weaves.mjs';
import { columnSums } from './column-sums.mjs';
import { proposalRounds } from './proposal-rounds.mjs';
import { inputScanners } from './input-scanners.mjs';
import { weightedRoutes } from './weighted-routes.mjs';
import { gridLines } from './grid-lines.mjs';
import { packingPlans } from './packing-plans.mjs';
import { boardWalks } from './board-walks.mjs';
import { anagramClasses } from './anagram-classes.mjs';
import { lunarProducts } from './lunar-products.mjs';
import { decisionRows } from './decision-rows.mjs';
import { tableLayouts } from './table-layouts.mjs';
import { rotationTables } from './rotation-tables.mjs';
import { pokerHands } from './poker-hands.mjs';
import { wordScans } from './word-scans.mjs';
import { lsystem } from './l-system.mjs';
import { frequentDistance } from './frequent-distance.mjs';
import { recordSearch } from './record-search.mjs';
import { englishScales } from './english-scales.mjs';
import { tokenGroups } from './token-groups.mjs';
import { textIndexes } from './text-indexes.mjs';
import { symbolOrders } from './symbol-orders.mjs';
import { wordRules } from './word-rules.mjs';
import { wordJoins } from './word-joins.mjs';
import { expressionTables } from './expression-tables.mjs';
import { collectionOrder } from './collection-order.mjs';
import { recordGroups } from './record-groups.mjs';
import { rankedTables } from './ranked-tables.mjs';
import { decimalWindows } from './decimal-windows.mjs';
import { alphabetForms } from './alphabet-forms.mjs';
import { colorfulProducts } from './colorful-products.mjs';
import { englishNumbers } from './english-numbers.mjs';
import { alternatingDigits } from './alternating-digits.mjs';
import { groupDigits } from './group-digits.mjs';
import { digitSets } from './digit-sets.mjs';
import { wordForms } from './word-forms.mjs';
import { tableText } from './table-text.mjs';
import { verseLines } from './verse-lines.mjs';
import { seriesRows } from './series-rows.mjs';
import { orderedItems } from './ordered-items.mjs';
import { runCycles } from './run-cycles.mjs';
import { optimalPlans } from './optimal-plans.mjs';
import { commandWords } from './command-words.mjs';
import { formattedStrings } from './formatted-strings.mjs';
import { characterOrder } from './character-order.mjs';
import { textBoundaries } from './text-boundaries.mjs';
import { numberText } from './number-text.mjs';
import { sequenceWindows } from './sequence-windows.mjs';
import { arraySorts } from './array-sorts.mjs';
import { textStreams } from './text-streams.mjs';
import { numerals } from './numerals.mjs';
import { textFields } from './text-fields.mjs';
import { characterRuns } from './character-runs.mjs';
import { wordLists } from './word-lists.mjs';
import { textValues } from './text-values.mjs';
import { textSearch } from './text-search.mjs';
import { textPatterns } from './text-patterns.mjs';
import { textOperations } from './text-operations.mjs';
import { path, q, figure, stern } from './sequences.mjs';
import { variableReset } from './variable-reset.mjs';
// Functions are written separately. Only the test cases and stdout driver
// are shared, so the four readers see native collection and call syntax.
function sample(value, language, textLists, reals) {
  if (textLists && Array.isArray(value)) {
    const cells = value.map((s) => JSON.stringify(s));
    if (language === 'rust') {
      return `vec![${cells.map((s) => `String::from(${s})`).join(', ')}]`;
    }
    return language === 'go'
      ? `[]string{${cells.join(', ')}}`
      : `[${cells.join(', ')}]`;
  }
  if (typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (!Array.isArray(value)) {
    return String(value);
  }
  const numbers = value
    .map((n) => (reals && Number.isInteger(n) ? n.toFixed(1) : String(n)))
    .join(', ');
  if (language === 'rust') {
    return `vec![${numbers}]`;
  }
  if (language === 'go') {
    return `[]${reals ? 'float64' : 'int'}{${numbers}}`;
  }
  return `[${numbers}]`;
}

export function functionFixture(task) {
  function program(language) {
    const { name, inputs } = task;
    const names = Array.isArray(name) ? name : [name];
    const rows = inputs.flatMap((args, row) => {
      const values = args
        // Tasks mixing array types identify the text and real argument positions.
        .map((arg, index) =>
          sample(
            arg,
            language,
            Array.isArray(task.textLists)
              ? task.textLists.includes(index)
              : task.textLists,
            Array.isArray(task.realLists)
              ? task.realLists.includes(index)
              : task.realLists
          )
        )
        .join(', ');
      const targets = task.callees ? [task.callees[row]] : names;
      return targets.map((callee) => `${callee}(${values})`);
    });
    const body = task[language];
    // Exercise boolean functions as conditions with portable 1/0 output.
    const print = (call) => {
      switch (language) {
        case 'javascript':
          return task.predicates
            ? `if (${call}) {\n  console.log(1);\n} else {\n  console.log(0);\n}`
            : `console.log(${call});`;
        case 'python':
          return task.predicates
            ? `if ${call}:\n    print(1)\nelse:\n    print(0)`
            : `print(${call})`;
        case 'go':
          return task.predicates
            ? `    if ${call} {\n        fmt.Println(1)\n    } else {\n        fmt.Println(0)\n    }`
            : `    fmt.Println(${call})`;
        case 'rust':
          return task.predicates
            ? `    if ${call} {\n        println!("{}", 1);\n    } else {\n        println!("{}", 0);\n    }`
            : `    println!("{}", ${call});`;
        default:
          throw new Error(language);
      }
    };
    const calls = rows.map(print).join('\n');
    if (language === 'go') {
      const imports = ['fmt', ...(task.goImports ?? [])]
        .map((name) => `import "${name}"`)
        .join('\n');
      return `package main\n\n${imports}\n\n${body}\n\nfunc main() {\n${calls}\n}\n`;
    }
    if (language === 'rust') {
      return `${body}\n\nfn main() {\n${calls}\n}\n`;
    }
    return `${body}\n\n${calls}\n`;
  }
  return {
    revision: task.revision,
    scope: 'priority',
    source: program('javascript'),
    sources: {
      python: program('python'),
      go: program('go'),
      rust: program('rust'),
    },
    runs: [{ stdout: [...task.expected, ''].join('\n') }],
  };
}

export const sudan = {
  pageid: 14340,
  revision: 413071,
  name: 'sudan',
  // F1(x,y) = (x + 2) * 2^y - y - 2, F2(1,1) = F1(1,2).
  inputs: [
    [0, 3, 5],
    [1, 7, 0],
    [1, 2, 4],
    [2, 1, 1],
    [2, 0, 2],
  ],
  expected: [8, 7, 58, 8, 19],
  javascript: `function sudan(n, x, y) {
  if (n === 0) {
    return x + y;
  }
  if (y === 0) {
    return x;
  }
  const previous = sudan(n, x, y - 1);
  return sudan(n - 1, previous, previous + y);
}`,
  python: `def sudan(level, a, b):
    if level == 0:
        return a + b
    value = a
    for step in range(1, b + 1):
        value = sudan(level - 1, value, value + step)
    return value`,
  go: `func sudan(order int, x int, y int) int {
    if y == 0 {
        return x
    }
    if order == 0 {
        return x + y
    }
    prior := sudan(order, x, y - 1)
    return sudan(order - 1, prior, prior + y)
}`,
  rust: `fn sudan(n: i64, left: i64, right: i64) -> i64 {
    if n == 0 {
        return left + right;
    }
    let mut total = left;
    let mut step = 0;
    while step < right {
        step += 1;
        total = sudan(n - 1, total, total + step);
    }
    return total;
}`,
};

const bars = [
  [1, 5, 3, 7, 2],
  [5, 3, 7, 2, 6, 4, 5, 9, 1, 2],
  [2, 6, 3, 5, 2, 8, 1, 4, 2, 2, 5, 3, 5, 7, 4, 1],
  [5, 5, 5, 5],
  [5, 6, 7, 8],
  [8, 7, 7, 6],
  [6, 7, 10, 7, 6],
  [],
  [2, 0, 2],
];

// Count individual wet cells in each horizontal strip.
function volume(chart) {
  let total = 0;
  for (let h = 1; h <= Math.max(0, ...chart); h++) {
    const solid = chart.map((height) => height >= h);
    const start = solid.indexOf(true);
    const end = solid.lastIndexOf(true);
    total += solid.slice(start, end).filter((cell) => !cell).length;
  }
  return total;
}

export const towers = {
  pageid: 11503,
  revision: 419381,
  name: 'water',
  inputs: bars.map((row) => [row]),
  expected: bars.map(volume),
  javascript: `function water(bars) {
  let left = 0;
  let right = bars.length - 1;
  let level = 0;
  let total = 0;
  while (left <= right) {
    let height = bars[left];
    if (height <= bars[right]) {
      left++;
    } else {
      height = bars[right];
      right--;
    }
    if (height > level) {
      level = height;
    }
    total += level - height;
  }
  return total;
}`,
  python: `def water(row):
    total = 0
    peak = 0
    for i in range(len(row)):
        if row[i] > peak:
            peak = row[i]
        wall = 0
        for j in range(i, len(row)):
            if row[j] > wall:
                wall = row[j]
        if wall > peak:
            wall = peak
        total += wall - row[i]
    return total`,
  go: `func water(heights []int) int {
    amount := 0
    top := 0
    high := 0
    for i := 0; i < len(heights); i++ {
        if heights[i] > high {
            high = heights[i]
            top = i
        }
    }
    wall := 0
    for j := 0; j < top; j++ {
        if heights[j] > wall {
            wall = heights[j]
        }
        amount += wall - heights[j]
    }
    wall = 0
    for k := len(heights) - 1; k > top; k-- {
        if heights[k] > wall {
            wall = heights[k]
        }
        amount += wall - heights[k]
    }
    return amount
}`,
  rust: `fn water(row: Vec<i64>) -> i64 {
    let mut volume = 0;
    let mut pos = row.len() as i64;
    let mut right = 0;
    while pos > 0 {
        pos -= 1;
        let height = row[pos as usize];
        if height > right {
            right = height;
        }
        let mut left = 0;
        for i in 0..pos + 1 {
            if row[i as usize] > left {
                left = row[i as usize];
            }
        }
        if left > right {
            left = right;
        }
        volume += left - height;
    }
    return volume;
}`,
};

export const ackermann = {
  pageid: 1390,
  revision: 420552,
  name: 'ackermann',
  inputs: [
    [0, 0],
    [0, 5],
    [1, 0],
    [1, 3],
    [2, 0],
    [2, 4],
    [3, 0],
    [3, 2],
  ],
  expected: [1, 6, 2, 5, 3, 11, 5, 29],
  javascript: `function ackermann(m, n) {
  if (m === 0) {
    return n + 1;
  }
  if (n === 0) {
    return ackermann(m - 1, 1);
  }
  return ackermann(m - 1, ackermann(m, n - 1));
}`,
  python: `def ackermann(row, column):
    if row == 0:
        return column + 1
    value = 1
    for i in range(column + 1):
        value = ackermann(row - 1, value)
    return value`,
  go: `func ackermann(a int, b int) int {
    if a == 0 {
        return b + 1
    }
    value := 1
    if b > 0 {
        value = ackermann(a, b - 1)
    }
    return ackermann(a - 1, value)
}`,
  rust: `fn ackermann(m: i64, n: i64) -> i64 {
    if m == 0 {
        return n + 1;
    }
    let mut result = ackermann(m - 1, 1);
    let mut remaining = n;
    while remaining > 0 {
        result = ackermann(m - 1, result);
        remaining -= 1;
    }
    return result;
}`,
};

export const maximum = {
  pageid: 1216,
  revision: 419791,
  name: 'greatest',
  inputs: [
    [[-3]],
    [[-8, -4, -7]],
    [[5, 5, 5]],
    [[8, 2, 0, 3]],
    [[-5, 0, 7]],
    [[2, 6, 0, 6, 1]],
  ],
  expected: [-3, -4, 5, 8, 7, 6],
  javascript: `function greatest(values) {
  let best = values[0];
  for (let i = 1; i < values.length; i++) {
    if (values[i] > best) {
      best = values[i];
    }
  }
  return best;
}`,
  python: `def greatest(items):
    result = items[0]
    for item in items:
        if result < item:
            result = item
    return result`,
  go: `func greatest(data []int) int {
    index := 0
    for i := 1; i < len(data); i++ {
        if data[i] > data[index] {
            index = i
        }
    }
    return data[index]
}`,
  rust: `fn greatest(numbers: Vec<i64>) -> i64 {
    let mut i = numbers.len() as i64 - 1;
    let mut high = numbers[i as usize];
    while i > 0 {
        i -= 1;
        let number = numbers[i as usize];
        if number > high {
            high = number;
        }
    }
    return high;
}`,
};

// Compute expected values bottom up without recursion. Each input triggers
// a pair of function calls in the driver to observe both sides directly.
function hofstadterPairs(count) {
  const female = [1];
  const male = [0];
  for (let i = 1; i < count; i++) {
    male.push(i - female[male[i - 1]]);
    female.push(i - male[female[i - 1]]);
  }
  return female.flatMap((f, index) => [f, male[index]]);
}

export const mutual = {
  pageid: 1975,
  revision: 420958,
  name: ['female', 'male'],
  inputs: Array.from({ length: 12 }, (_, n) => [n]),
  expected: hofstadterPairs(12),
  javascript: `function female(n) {
  if (n === 0) {
    return 1;
  }
  return n - male(female(n - 1));
}

function male(n) {
  if (n === 0) {
    return 0;
  }
  return n - female(male(n - 1));
}`,
  python: `def male(n):
    if n > 0:
        return n - female(male(n - 1))
    return 0

def female(n):
    if n > 0:
        return n - male(female(n - 1))
    return 1`,
  go: `func female(index int) int {
    if index == 0 {
        return 1
    }
    earlier := female(index - 1)
    return index - male(earlier)
}

func male(index int) int {
    if index == 0 {
        return 0
    }
    previous := male(index - 1)
    return index - female(previous)
}`,
  rust: `fn male(value: i64) -> i64 {
    if value == 0 {
        return 0;
    }
    let other = female(male(value - 1));
    return value - other;
}

fn female(value: i64) -> i64 {
    if value == 0 {
        return 1;
    }
    let other = male(female(value - 1));
    return value - other;
}`,
};

export const trial = {
  pageid: 657,
  revision: 420274,
  name: 'indicator',
  inputs: [-7, -1, 0, 1, 2, 3, 4, 9, 17, 25, 49, 97, 121, 221, 997, 1001].map(
    (n) => [n]
  ),
  expected: [0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  javascript: `function prime(n) {
  if (n < 2) {
    return false;
  }
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) {
      return false;
    }
  }
  return true;
}

function indicator(value) {
  if (prime(value)) {
    return 1;
  }
  return 0;
}`,
  python: `def prime(value):
    if value < 2:
        return False
    if value % 2 == 0:
        return value == 2
    divisor = 3
    while divisor * divisor <= value:
        if value % divisor == 0:
            return False
        divisor += 2
    return True

def indicator(n):
    if prime(n):
        return 1
    return 0`,
  go: `func prime(number int) bool {
    if number <= 1 {
        return false
    }
    for factor := 2; factor <= number / factor; factor++ {
        if number % factor == 0 {
            return false
        }
    }
    return true
}

func indicator(x int) int {
    if prime(x) {
        return 1
    }
    return 0
}`,
  rust: `fn prime(candidate: i64) -> bool {
    if candidate == 2 {
        return true;
    }
    if candidate < 2 || candidate % 2 == 0 {
        return false;
    }
    let mut factor = 3;
    while factor <= candidate / factor {
        if candidate % factor == 0 {
            return false;
        }
        factor += 2;
    }
    return true;
}

fn indicator(n: i64) -> i64 {
    if prime(n) {
        return 1;
    }
    return 0;
}`,
};

export const functions = [
  sudan,
  towers,
  ackermann,
  maximum,
  mutual,
  trial,
  figure,
  path,
  q,
  stern,
  ...strings,
  ...textSearch,
  ...textPatterns,
  ...textOperations,
  ...textValues,
  ...wordLists,
  ...characterRuns,
  ...textFields,
  ...numerals,
  ...textStreams,
  ...arraySorts,
  sortStability,
  ...sequenceWindows,
  ...numberText,
  ...textBoundaries,
  ...characterOrder,
  ...formattedStrings,
  ...commandWords,
  ...optimalPlans,
  ...runCycles,
  ...orderedItems,
  ...seriesRows,
  ...verseLines,
  ...tableText,
  ...wordForms,
  ...digitSets,
  ...groupDigits,
  ...alternatingDigits,
  ...englishNumbers,
  ...colorfulProducts,
  ...alphabetForms,
  ...decimalWindows,
  ...rankedTables,
  ...recordGroups,
  ...collectionOrder,
  ...expressionTables,
  ...wordJoins,
  ...wordRules,
  ...symbolOrders,
  ...textIndexes,
  ...tokenGroups,
  tetraprimes,
  autogram,
  ...englishScales,
  ...wordScans,
  lsystem,
  frequentDistance,
  recordSearch,
  ...pokerHands,
  ...rotationTables,
  ...tableLayouts,
  ...decisionRows,
  ...lunarProducts,
  ...anagramClasses,
  ...boardWalks,
  ...packingPlans,
  ...gridLines,
  ...weightedRoutes,
  ...inputScanners,
  ...proposalRounds,
  ...columnSums,
  ...cardWeaves,
  ...graphComponents,
  ...sequenceTransforms,
  ...frequencyTables,
  ...gridModels,
  ...buildOrders,
  ...chessPositions,
  ...triangleJumps,
  ...percolationModels,
  ...randomStreams,
  ...gridWalkers,
  ...treeWalks,
  ...latinSquares,
  ...dominoCover,
  ...weightedChoice,
  ...plainMarkup,
  ...houseClues,
  ...allocationPlans,
  ...setDeals,
  ...arrayProducts,
  ...deductionCounts,
  ...samplingLaws,
  ...drawerTrials,
  ...queenArmies,
  ...diceCycles,
  ...clusterDensity,
  ...partitionTriangles,
  ...powerFragments,
  ...armstrongSums,
  ...uniqueSums,
  ...riordanBounds,
  ...partitionTotals,
  ...sylvesterFractions,
  ...simplexRoots,
  ...conwayRatios,
  ...riseCounts,
  ...magicPrefixes,
  ...estheticRanges,
  ...neighborFactors,
  ...divisorSieves,
  ...gapfulRanges,
  ...digitPaths,
  ...diatomicRatios,
  ...integerPaths,
  ...sievedOrders,
  ...gapWindows,
  ...gapPatterns,
  ...sixNeighbors,
  ...excludedSums,
  ...primeDigits,
  ...primeRows,
  ...primeAnagrams,
  ...primeWheels,
  ...primeCrossings,
  ...latticeNorms,
  ...factorTotals,
  ...divisorRuns,
  ...primeSubtotals,
  ...factorialDigits,
  ...factorialProducts,
  ...letterGroups,
  ...wordCompletions,
  ...comparisonFlags,
  ...pangramAlphabets,
  ...phoneWords,
  ...gstrans,
  ...csvRecords,
  ...nameBoundaries,
  ...fractionalDigits,
  ...wordEntropy,
  ...digitSquares,
  ...doublePalindromes,
  ...cyclopsDigits,
  ...orderedFractions,
  ...numeralBases,
  ...squareChains,
  ...curzonValues,
  ...repeatedNumerals,
  ...squarefreeRanges,
  ...leftSums,
  ...specialProducts,
  ...jugglerStats,
  ...factorialProportions,
  ...offsetPowers,
  ...abundantRanks,
  ...padovanWords,
  ...truncatedDigits,
  ...rotationLeaders,
  ...changedDigits,
  ...squareSplits,
  ...aliquotPaths,
  ...twinSums,
  ...powerfulProducts,
  ...adjacentSums,
  ...signedDigits,
  ...crossedDigits,
  ...exactCents,
  ...rpnTraces,
  ...tokenFrequency,
  ...pierpontValues,
  ...leastExponents,
  ...markovRules,
  ...reverseOrbits,
  ...smoothStreams,
  ...selfNumberBlocks,
  ...summaryOrbits,
  ...divisorPartitions,
  ...totientTable,
  ...divisorRanks,
  ...expressionTrees,
  ...balancedTrits,
  ...decimalSuffixes,
  ...expandSuffixes,
  ...cubeSums,
  heronian,
  loopPrimes,
  zigzag,
  quadruples,
  isin,
  iban,
  ipAddress,
  ...primePartitions,
  ...primeNeighbors,
  legendre,
  cholesky,
  lu,
  qr,
  svd,
  thiele,
  eulerPowers,
  cordic,
  mrg,
  xorshift,
  pcg32,
  splitmix,
  intersections,
  steffensen,
  apery,
  mertens,
  airMass,
  biorhythms,
  multiBasePrimes,
  primeCategories,
  cumulativeDeviation,
  movingAverage,
  exponential,
  extensiblePrimes,
  chowla,
  factorSubstrings,
  metallicRatios,
  powerTree,
  superDigits,
  apollonius,
  welch,
  chebyshev,
  pValues,
  nBody,
  chiSquared,
  coinProblems,
  ramanujan,
  integerRoots,
  pisano,
  resistance,
  resistanceNetwork,
  circleArea,
  integration,
  haversine,
  angles,
  fibonacciMatrix,
  leadingPowers,
  thinning,
  blum,
  compass,
  arithmeticTree,
  xmlOutput,
  topswops,
  upc,
  exponentialSums,
  factorWidths,
  addressesTask,
  dateManipulation,
  radixInput,
  radixOutput,
  verhoeff,
  sundaram,
  mayan,
  discordian,
  easter,
  republican,
  primorial,
  rhonda,
  pancakes,
  noPrimeSums,
  divisorPrefixes,
  tensorDeconvolution,
  deconvolution,
  weightedSubset,
  ...diceChecks,
  happyPrimes,
  achilles,
  measurement,
  ...almostIntegers,
  variableReset,
  fileExtension,
  amicable,
  byteFrames,
  primeSum,
  goldbach,
  radicals,
  cusip,
  sedol,
];
