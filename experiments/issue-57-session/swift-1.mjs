#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import {
  javascriptEngine,
  rustEngine,
  verifySource,
  assertBehavior,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';

// Swift 1 used print for fragments and println for complete lines.
const draw = `import Darwin

// Universal Translator bounded random operation: ut_random_below2
func ut_random_below2(limit: Int) -> Int {
    #if UT_RANDOM_REPLAY
    return utHostRandomBelow(limit)
    #else
    return Int(Darwin.arc4random_uniform(UInt32(limit)))
    #endif
}
`;

const inputs = new Map([
  [19, 'let greeting = "Hello world!"\nprintln(greeting)\n'],
  [96, '// An empty Swift 1 program.\n'],
  [
    563,
    `for n in 1..<101 {
    if n % 15 == 0 {
        println("FizzBuzz")
    } else if n % 3 == 0 {
        println("Fizz")
    } else if n % 5 == 0 {
        println("Buzz")
    } else {
        println(n)
    }
}
`,
  ],
  [
    1170,
    `for width in 1..<6 {
    for column in 0..<width {
        print("*")
    }
    println("")
}
`,
  ],
  [
    1172,
    `var power = 1024
while power >= 1 {
    println(power)
    power = power / 2
}
`,
  ],
  [
    1173,
    `let sample = [7, -4, 7, 0]
for item in sample {
    println(item)
}
`,
  ],
  [
    1185,
    `for term in 1..<11 {
    if term % 5 != 0 {
        print("\\(term), ")
        continue
    }
    println(term)
}
`,
  ],
  [
    2331,
    `var first = -4
while first < 8 {
    println(first)
    first += 3
}
var second = 0
while second < 11 {
    println(second)
    second += 5
}
`,
  ],
  [564, 'for root in 1...10 {\n    println(root * root)\n}\n'],
  [
    790,
    `func divisor(a: Int, b: Int) -> Int {
    if b == 0 {
        if a < 0 {
            return -a
        }
        return a
    }
    return divisor(b, a % b)
}
println(divisor(1071, 462))
println(divisor(462, 1071))
println(divisor(-81, -57))
println(divisor(27, -18))
println(divisor(0, -42))
println(divisor(-42, 0))
println(divisor(0, 0))
println(divisor(46368, 28657))
println(divisor(40902, 24140))
`,
  ],
  [
    832,
    `func sizes(term: String) {
    println(count(term.unicodeScalars))
    println(count(term.utf8))
}
sizes("møøse")
sizes("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
sizes("J̲o̲s̲é̲")
sizes("")
`,
  ],
  [
    1022,
    `func term(index: Int) -> Int {
    var a = 0
    var b = 1
    var remaining = index
    while remaining > 1 {
        a += b
        b += a
        remaining -= 2
    }
    if remaining == 1 {
        return b
    }
    return a
}
println(term(0))
println(term(1))
println(term(2))
println(term(7))
println(term(12))
println(term(20))
println(term(40))
`,
  ],
  [
    1175,
    `var n = 0
while true {
    n += 1
    println(n)
    if n % 6 == 0 {
        break
    }
}
`,
  ],
  [1181, 'for step in 0...10 {\n    println(10 - step)\n}\n'],
  [
    1331,
    `func productTo(limit: Int) -> Int {
    var total = 1
    var n = limit
    while n > 1 {
        total *= n
        n -= 1
    }
    return total
}
println(productTo(0))
println(productTo(1))
println(productTo(5))
println(productTo(10))
`,
  ],
  [
    1623,
    'import Darwin\n\nDarwin.fputs("Goodbye, World!\\n", Darwin.stderr)\n',
  ],
  [
    2206,
    `${draw}
while true {
    let candidate = ut_random_below2(20)
    println(candidate)
    if candidate == 10 {
        break
    }
    println(ut_random_below2(20))
}
`,
  ],
  [
    22873,
    `${draw}
var squares = [Int](count: 511, repeatedValue: 0)
for n in 2..<511 {
    squares[n] = squares[n - 2] + n - 1
}
for trial in 0..<10 {
    let a = ut_random_below2(256)
    let b = ut_random_below2(256)
    var difference = b - a
    if a > b {
        difference = a - b
    }
    let estimate = squares[a + b] - squares[difference]
    let product = a * b
    println("\\(a) \\(b) \\(estimate) \\(product)")
}
`,
  ],
  [7485, 'print("Goodbye, World!")\n'],
  [
    13628,
    `var triangle = 0
for term in 0..<50 {
    triangle += term
    println(triangle * triangle)
}
`,
  ],
]);
const [mode, binary] = process.argv.slice(2);
if (!['--build', '--check'].includes(mode)) {
  throw new Error('Use --build or --check [Rust translator]');
}
const target = 'swift@1';
const catalog = await readCatalog();
for (const [page, source] of inputs) {
  const file = new URL(`../../examples/rosetta/${page}.json`, import.meta.url);
  const contract = JSON.parse(await readFile(file));
  if (
    catalog.find(({ pageid }) => pageid === page).revision !== contract.revision
  ) {
    throw new Error(`Stale task ${page}`);
  }
  if (mode === '--build') {
    if (contract.sources[target] === source) {
      continue;
    }
    contract.sources[target] = source;
    await writeFile(file, `${JSON.stringify(contract, null, 2)}\n`);
    continue;
  }
  if (contract.sources[target] !== source) {
    throw new Error(`Stale Swift 1 fixture for ${page}`);
  }
  for (const engine of [
    javascriptEngine(),
    ...(binary ? [rustEngine(binary)] : []),
  ]) {
    verifySource(contract, target, engine);
    const swift = engine.translate(contract.source, 'javascript', target);
    engine.assertMeaning(contract.source, swift, 'javascript', target);
    const back = engine.translate(swift, target, 'javascript');
    engine.assertMeaning(swift, back, target, 'javascript');
    assertBehavior(observeProgram, back, 'javascript', contract.runs);
    console.log(page, engine.name, 'Swift 1 ontology and JavaScript behavior');
  }
}
