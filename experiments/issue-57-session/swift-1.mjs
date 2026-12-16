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
