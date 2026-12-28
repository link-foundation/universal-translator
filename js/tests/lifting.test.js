import { translationOnly } from './translation-only.js';
import { describe, expect, it } from 'test-anywhere';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createGrammarTranslator } from '../src/translator.js';
import { machineTargetIds } from '../src/formal/machine.js';
import { readCil, readJvm, readNasm } from '../src/formal/machine-reader.js';

const translator = createGrammarTranslator();
const folder = join(import.meta.dirname, '../../examples/programs');
const tasks = [
  'factorial',
  'fizz-buzz',
  'greatest-common-divisor',
  'hello-world',
  'sum-of-squares',
  'sieve-of-eratosthenes',
  'bubble-sort',
  'sum-and-product-of-an-array',
];
const extensions = {
  nasm: '.asm',
  gas: '.s',
  arm64: '.arm64',
  cil: '.il',
  jvm: '.j',
  llvm: '.ll',
  wat: '.wat',
};
const golden = (task, extension) =>
  readFileSync(join(folder, 'translated', task, `${task}${extension}`), 'utf8');

// Run JavaScript source with the current runtime and return what it prints.
// The source is written to a file, because only Node reads modules from
// standard input.
const run = (source) => {
  const folder = mkdtempSync(join(tmpdir(), 'lifting-'));
  const file = join(folder, 'program.mjs');
  writeFileSync(file, source);
  const args = globalThis.Deno ? ['run', '-A', file] : [file];
  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    timeout: 10000,
  });
  rmSync(folder, { recursive: true, force: true });
  expect(result.stderr).toBe('');
  return result.stdout;
};

// Programs that use every condition and statement form lowering writes.
const conditions = `function sign(value) {
  if (value < 0) {
    return -1;
  } else if (value === 0) {
    return 0;
  }
  return 1;
}

function report(value) {
  console.log(\`value \${value}\`);
}

let count = 0;
let index = -3;
while (index < 4 && !(index === 2 || count > 5)) {
  const small = index < 1 || index > 2;
  if ((index > -3 || count === 0) && small) {
    count += sign(index) + 2;
  }
  if (!(index > 0 && count !== 1)) {
    report(index * count);
  }
  index += 1;
}
for (let step = 0; step < 3; step++) {
  console.log(step);
}
console.log(\`count \${count}, \${Math.trunc(count / 2)}, \${count % 3}\`);
`;

describe('reading machine code', () => {
  it('preserves the concrete record for an active machine trace', () => {
    const records = [];
    const traced = createGrammarTranslator({
      trace(stage, tree) {
        if (stage === 'parsed') {
          records.push(tree);
        }
      },
    });
    const source = golden('factorial', '.asm');
    expect(traced.translate(source, 'nasm', 'python')).toBe(
      translator.translate(source, 'nasm', 'python')
    );
    expect(records.length).toBe(1);
    expect(records[0].language).toBe('nasm');
    expect(records[0].syntax.children.length > 0).toBe(true);
  });

  it('reads procedures, slots, comments and text', () => {
    const nasm = readNasm(golden('greatest-common-divisor', '.asm'));
    expect(nasm.comments.length).toBe(1);
    expect(nasm.functions[0].name).toBe('greatest_common_divisor');
    expect(nasm.functions[0].slotNames).toEqual([
      'first',
      'second',
      'remainder',
    ]);
    expect(nasm.functions[0].parameterCount).toBe(2);
    expect(
      nasm.main.code.some(
        ([operation, value]) =>
          operation === 'print-text' &&
          value === 'The greatest common divisor of 1071 and 462 is '
      )
    ).toBe(true);
    const cil = readCil(golden('greatest-common-divisor', '.il'));
    expect(cil.functions[0].name).toBe('GreatestCommonDivisor');
    expect(cil.functions[0].code).toEqual(nasm.functions[0].code);
    const jvm = readJvm(golden('greatest-common-divisor', '.j'));
    expect(jvm.main.code.map(([operation]) => operation)).toEqual(
      cil.main.code.map(([operation]) => operation)
    );
  });

  it('decodes text that is not plain ASCII', () => {
    const source = 'console.log("Привет, мир! ✓ \\"quoted\\"");\n';
    for (const target of machineTargetIds) {
      const machine = translator.translate(source, 'javascript', target);
      const lifted = translator.translate(machine, target, 'javascript');
      if (!translationOnly) {
        expect(run(lifted)).toBe('Привет, мир! ✓ "quoted"\n');
      }
    }
  });

  it('reports code it does not recognize', () => {
    expect(() => translator.translate('ret', 'nasm', 'c')).toThrow(
      'no entry point'
    );
    const broken = golden('factorial', '.j').replace('lmul', 'lshl');
    expect(() => translator.translate(broken, 'jvm', 'c')).toThrow(
      'Cannot read jvm line "lshl"'
    );
  });
});

describe('lifting machine code into the meta language', () => {
  for (const task of tasks) {
    it(`translates ${task} between every machine target`, () => {
      const original = readFileSync(join(folder, `${task}.js`), 'utf8');
      const expected = translationOnly ? undefined : run(original);
      for (const from of machineTargetIds) {
        const source = golden(task, extensions[from]);
        for (const to of machineTargetIds) {
          expect(translator.translate(source, from, to)).toBe(
            golden(task, extensions[to])
          );
        }
        const lifted = translator.translate(source, from, 'javascript');
        if (!translationOnly) {
          expect(run(lifted)).toBe(expected);
        }
      }
    });
  }

  it('rebuilds nested conditions, loops and boolean values', () => {
    // Machine code divides integers, like Math.trunc(count / 2).
    const original = translator.translate(
      conditions,
      'javascript',
      'javascript'
    );
    const expected = translationOnly ? undefined : run(original);

    for (const target of machineTargetIds) {
      const machine = translator.translate(conditions, 'javascript', target);
      const lifted = translator.translate(machine, target, 'javascript');
      if (!translationOnly) {
        expect(run(lifted)).toBe(expected);
      }
      expect(translator.translate(lifted, 'javascript', target)).toBe(machine);
      expect(lifted).toContain('while (index < 4 &&');
      expect(lifted).toContain('for (let step = 0; step < 3; step++)');
      expect(lifted).toContain('const small = index < 1 || index > 2;');
    }
  });

  it('gives the lifted program readable names and types', () => {
    const meta = translator.toMeta(golden('factorial', '.il'), 'cil');
    const [factorial] = meta.functions;
    expect(factorial.name).toBe('factorial');
    expect(factorial.parameters).toEqual([{ name: 'number', type: 'integer' }]);
    expect(factorial.returnType).toBe('integer');
    const python = translator.translate(
      golden('greatest-common-divisor', '.j'),
      'jvm',
      'python'
    );
    expect(python).toContain('def greatest_common_divisor(first, second):');
    expect(python).toContain('# Greatest common divisor in Python');
  });
});

it('separates machine boolean literals from adjacent integer slots', () => {
  const input = `let more = true;
let n = 0;
while (more) {
  more = false;
  n = 1;
}
if (!more) { console.log(n); }`;
  for (const target of machineTargetIds) {
    const machine = translator.translate(input, 'javascript', target);
    const lifted = translator.translate(machine, target, 'javascript');
    expect(lifted).toContain('let more = true;');
    expect(lifted).toContain('more = false;');
    expect(lifted).toContain('let n = 0;');
    expect(lifted).toContain('n = 1;');
    expect(translator.translate(lifted, 'javascript', target)).toBe(machine);
  }
});

it('rejects invalid literals in an annotated boolean slot', () => {
  const machine = translator.translate(
    'let ok = true; if (ok) { console.log(5); }',
    'javascript',
    'wat'
  );
  expect(() =>
    translator.toMeta(machine.replace('i64.const 1', 'i64.const 2'), 'wat')
  ).toThrow('expected zero or one in a boolean slot');
});

it('distinguishes case and Unicode names in machine slots and calls', () => {
  const input = `function Δ(d, δ) {
  const dog = d;
  const Dog = δ;
  const DOG = 4;
  const utid_394 = 8;
  return dog + Dog + DOG + utid_394;
}
console.log(Δ(1, 2));`;
  for (const target of machineTargetIds) {
    const machine = translator.translate(input, 'javascript', target);
    const lifted = translator.translate(machine, target, 'javascript');
    expect(lifted).toContain('function Δ(d, δ)');
    expect(lifted).toContain('dog + Dog + DOG');
    expect(lifted).toContain('Δ(1, 2)');
    if (!translationOnly) {
      expect(run(lifted)).toBe('15\n');
    }
  }
});

it('lifts LLVM array literals in call argument order', () => {
  const input = `function total(first, a, between, b) {
    return first + a[1] + between + b[0];
  }
  console.log(total(20, [3, 5], 4, [7]));`;
  const machine = translator.translate(input, 'javascript', 'llvm');
  const lifted = translator.translate(machine, 'llvm', 'javascript');
  expect(lifted).toContain('total(20, [3, 5], 4, [7])');
  if (!translationOnly) {
    expect(run(lifted)).toBe('36\n');
  }
  expect(translator.translate(lifted, 'javascript', 'llvm')).toBe(machine);
});

it('recovers sibling counting loops that reuse one machine slot', () => {
  const input = `let n = 0;
for (let i = 0; i < 2; i++) { n += i; }
n += 3;
for (let i = 1; i < 4; i++) { n += i; }
console.log(n);`;
  for (const target of machineTargetIds) {
    const machine = translator.translate(input, 'javascript', target);
    const lifted = translator.translate(machine, target, 'javascript');
    expect(lifted.split('for (').length).toBe(3);
    if (!translationOnly) {
      expect(run(lifted)).toBe('10\n');
    }
  }
});

it('recovers a reused slot when a fresh loop is nested inside a branch', () => {
  const input = `let n = 0;
for (let i = 0; i < 2; i++) { n += i; }
for (let j = 1; j < 3; j++) {
  if (j === 0) { n += 7; } else if (j > 0) {
    for (let i = j; i < 4; i++) { n += i; }
  }
}
console.log(n);`;
  for (const target of machineTargetIds) {
    const machine = translator.translate(input, 'javascript', target);
    const lifted = translator.translate(machine, target, 'javascript');
    expect(lifted.split('for (').length).toBe(4);
    if (!translationOnly) {
      expect(run(lifted)).toBe('12\n');
    }
  }
});

it('keeps the counter when its previous or final value is read', () => {
  for (const [restart, output, condition] of [
    ['i + 1', 'n', ''],
    ['0', 'i', ''],
    ['i + 1', 'n', 'n'],
    ['0', 'i', 'n'],
    ['0', 'i', 'i'],
  ]) {
    const repeat = `i = ${restart}; while (i < 4) { n += i; i++; }`;
    const input = `let n = 0;
let i = 0;
while (i < 2) { n += i; i++; }
${condition ? `if (${condition} > 0) { ${repeat} }` : repeat}
console.log(${output});`;
    const machine = translator.translate(input, 'javascript', 'wat');
    const lifted = translator.translate(machine, 'wat', 'javascript');
    expect(lifted.split('while (').length).toBe(3);
    if (!translationOnly) {
      expect(run(lifted)).toBe('4\n');
    }
  }
});

it('keeps fresh and borrowed array results distinct in machine calls', () => {
  const input = `function make(a) {
  const out = new Array(a.length).fill(0);
  out[0] = a[0] + 1;
  return out;
}
function shift(a, d) {
  a[0] = a[0] + d;
  return a;
}
function test(data) {
  const x = make(data);
  const y = shift(x, 4);
  return x[0] + y[0] + data[0];
}
console.log(test([3]));`;
  for (const target of machineTargetIds) {
    const machine = translator.translate(input, 'javascript', target);
    const lifted = translator.translate(machine, target, 'javascript');
    if (!translationOnly) {
      expect(run(lifted)).toBe('19\n');
    }
    expect(translator.translate(lifted, 'javascript', target)).toBe(machine);
  }
});
