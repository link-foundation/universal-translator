// Run with Node on ARM64 or x86-64. The x86 host can also test ARM64 via
// the normal cross-compiler and QEMU when explicitly requested.
import { writeFileSync } from 'node:fs';
import { createTranslator } from '../../js/src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { assertBehavior } from '../../scripts/check-rosetta.mjs';
import append from '../../examples/rosetta/7796.json' with { type: 'json' };

const translator = createTranslator();
const targets = process.argv.slice(2);
if (!targets.length) {
  targets.push(...(process.arch === 'arm64' ? ['arm64'] : ['nasm', 'gas']));
}

for (const target of targets) {
  const run = (source, runs, count) => {
    const assembly = translator.translate(source, 'javascript', target);
    if (process.env.UT_ASSEMBLY_OUTPUT) {
      const file = `${process.env.UT_ASSEMBLY_OUTPUT}/${target}-${count}`;
      writeFileSync(`${file}.s`, assembly);
      writeFileSync(`${file}.txt`, runs[0].stdout);
    } else {
      assertBehavior(observeProgram, assembly, target, runs);
    }
  };
  if (!process.env.UT_ASSEMBLY_OUTPUT) {
    run(append.source, append.runs);
    console.log(target, '7796', append.runs.length, 'file checks');
  }
  for (const count of [7, 8, 9, 10, 11]) {
    const args = Array.from({ length: count }, (_, i) => i + 1);
    const names = args.map((n) => `value${n}`);
    const expression = names.map((v, i) => `${v} * ${i + 1}`).join(' + ');
    const sum = args.reduce((total, n) => total + n * n, 0);
    const inner = `combine(${args.join(', ')})`;
    const outer = `combine(${[...args.slice(0, -1), inner].join(', ')})`;
    const source = `function combine(${names.join(', ')}) {
  return ${expression};
}
console.log(3 + ${outer});`;
    run(source, [{ stdout: `${3 + sum + (sum - count) * count}\n` }], count);
    console.log(target, 'nested', count);
  }
}
