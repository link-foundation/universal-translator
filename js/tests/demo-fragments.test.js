import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';
import {
  exampleKinds,
  exampleParts,
  writeExamplePart,
  randomExample,
} from '../../examples/universal-app/src/examples.js';
import {
  defaultChoices,
  languageEntries,
} from '../../examples/universal-app/src/languages.js';

const dir = new URL('../../examples/programs/', import.meta.url);
const programs = Object.fromEntries(
  readdirSync(dir)
    .filter((name) => name.endsWith('.js'))
    .map((name) => [name, readFileSync(new URL(name, dir), 'utf8')])
);
const t = createTranslator();
it('keeps Statement last and offers expressions without a duplicate Sentence', () => {
  expect(exampleKinds).toEqual([
    'Program',
    'Function',
    'Expression',
    'Statement',
  ]);
});

for (const [name, source] of Object.entries(programs)) {
  it(`translates every selectable part of ${name} on its own`, () => {
    const meta = t.toMeta(source, 'javascript');
    for (const kind of ['Function', 'Statement', 'Expression']) {
      const parts = exampleParts(meta, kind);
      if (kind !== 'Function') {
        expect(parts.length > 0).toBe(true);
      }
      for (const part of parts) {
        const text = writeExamplePart(t, meta, kind, part);
        const expected = t.translateFragment(text, 'javascript', 'javascript');
        for (const target of ['python', 'rust']) {
          const result = t.translateFragment(text, 'javascript', target);
          expect(result.trim().length > 0).toBe(true);
          expect(result).not.toContain('untranslated');
          expect(t.translateFragment(result, target, target)).toBe(result);
          // A free reference to the outer loop has no declaration from
          // which the reader could recover the original keyword spelling.
          const returned = t.translateFragment(result, target, 'javascript');
          expect(
            target === 'python' && name === 'bubble-sort.js'
              ? returned.replace(/\bpass_\b/gu, 'pass')
              : returned
          ).toBe(expected);
        }
      }
    }
  });
}
it('keeps Unicode operations and a nested return in result-variable languages', () => {
  const meta = t.toMeta(programs['palindrome-detection.js'], 'javascript');
  const loop = exampleParts(meta, 'Statement').find(
    (part) => part.kind === 'CountingLoop'
  );
  const input = writeExamplePart(t, meta, 'Statement', loop);
  for (const to of ['fortran', 'matlab']) {
    const text = t.translateFragment(input, 'javascript', to);
    expect(t.translateFragment(text, to, 'javascript')).toBe(
      t.translateFragment(input, 'javascript', 'javascript')
    );
  }
});

it('keeps the language-page target when picking expressions', () => {
  const example = randomExample(t, {
    programs,
    languages: ['javascript', 'rust'],
    kind: 'Expression',
    target: 'rust',
    random: () => 0,
  });
  expect(example.to).toBe('rust');
  expect(example.source.endsWith(';')).toBe(false);
});

it('keeps all four example buttons usable on every locked page after an incompatible draw', () => {
  const entries = languageEntries(t);
  const languages = defaultChoices(entries);
  for (const { id: target, machine } of entries) {
    for (const kind of exampleKinds) {
      const example = randomExample(t, {
        programs: { incomplete: 'function incomplete(' },
        languages,
        kind,
        target,
        random: () => 0.25,
        attempts: 1,
      });
      expect(example?.to).toBe(target);
      expect(example.from === target).toBe(false);
      expect(example.fragment).toBe(kind !== 'Program' && !machine);
      const output = t.translatePartial(example.source, example.from, target, {
        fragment: example.fragment,
      });
      expect(output.errors).toEqual([]);
      expect(output.complete).toBe(true);
      expect(output.text.trim().length > 0).toBe(true);
    }
  }
});

it('retries an isolated operand with no declaration even on an unlocked page', () => {
  const example = randomExample(t, {
    programs: { unbound: 'console.log(divisor);' },
    languages: ['javascript', 'python'],
    kind: 'Expression',
    random: () => 0,
    attempts: 1,
  });
  expect(example.task).toBe('addition');
  expect(example.source.includes('divisor')).toBe(false);
});

it('keeps translating when a fallback cannot be formed for a pair', () => {
  const example = randomExample(t, {
    programs: { invalid: 'function f(' },
    languages: ['javascript'],
    target: 'unknown',
    kind: 'Expression',
    attempts: 1,
  });
  expect(example).toBe(undefined);
});

it('keeps standalone expressions in Bash and SQL after an incompatible draw', () => {
  for (const target of ['bash', 'sql']) {
    const example = randomExample(t, {
      programs: { incomplete: 'function incomplete(' },
      languages: ['javascript', target],
      target,
      kind: 'Expression',
      attempts: 1,
      random: () => 0.25,
    });
    expect(example.source).toBe('3 + 3');
    for (const view of example.views) {
      expect(view.program.main.statements[0].kind).toBe('Evaluate');
    }
  }
});

it('keeps the SQL Function fallback free of a top-level call', () => {
  const example = randomExample(t, {
    programs: { output: 'console.log(1);' },
    languages: ['javascript', 'sql'],
    target: 'sql',
    kind: 'Function',
    attempts: 1,
    random: () => 0.06,
  });
  expect(example.task).toBe('addition');
  for (const { program } of example.views) {
    expect(program.functions.length).toBe(1);
    expect(program.main.statements.length).toBe(0);
  }
});

function machineExample(source, kind, position, target = 'wat') {
  const draws = [0, 0, position];
  return randomExample(t, {
    programs: { selected: source },
    languages: ['javascript', 'rust', target],
    target,
    kind,
    random: () => draws.shift() ?? 0,
    attempts: 1,
  });
}

it('keeps a recursive return and its typed inputs on a machine page', () => {
  const example = machineExample(
    programs['ackermann-function.js'],
    'Statement',
    0.999
  );
  expect(example.task).toBe('selected');
  expect(example.from).toBe('rust');
  expect(example.fragment).toBe(false);
  expect(example.source).toContain('fn selection(first: i64, second: i64)');
  expect(example.source).toContain(
    'return ackermann(first - 1, ackermann(first, second - 1));'
  );
  for (const { program } of example.views) {
    expect(program.functions.length).toBe(2);
    expect(program.main.statements.length).toBe(0);
  }
});

it('keeps both sides of a mutual call but no unrelated function', () => {
  const example = machineExample(
    `${programs['mutual-recursion.js']}\nfunction other() {return 1;}`,
    'Function',
    0,
    'jvm'
  );
  expect(example.task).toBe('selected');
  expect(example.source).toContain('fn male(');
  expect(example.source).toContain('fn female(');
  expect(example.source.includes('other')).toBe(false);
});

it('replays writes and removals before the selected queue statement only', () => {
  const example = machineExample(
    programs['queue-definition.js'],
    'Statement',
    5.5 / 7
  );
  expect(example.task).toBe('selected');
  expect(example.source).toContain('queue_enqueue(&mut queue, 2);');
  expect(example.source).toContain('queue_dequeue(&mut queue);');
  expect(example.source).toContain(
    'println!("{}", queue_dequeue(&mut queue));'
  );
  expect(example.source.includes('queue_peek')).toBe(false);
  expect(example.source.includes('queue_size')).toBe(false);
});

it('does not invent bindings for names missing from the whole program', () => {
  const example = machineExample('console.log(missing);', 'Expression', 0);
  expect(example.task).toBe('addition');
});

it('passes the continuation result explicitly when a selected branch returns early', () => {
  const example = machineExample(
    'function choose(value) { if (value === 0) { return 3; } return 4; }',
    'Statement',
    0
  );
  expect(example.task).toBe('selected');
  expect(example.source).toContain(
    'fn selection(value: i64, fallthrough: i64)'
  );
  expect(example.source).toContain('return fallthrough;');
});

it('captures only the selected loop variable and visible bindings', () => {
  const example = machineExample(
    'const ignored = 1; for (let i = 0; i < 3; i++) { console.log(i); }',
    'Expression',
    0.999,
    'llvm'
  );
  expect(example.task).toBe('selected');
  expect(example.source).toContain('fn selection(i: i64)');
  expect(example.source.includes('ignored')).toBe(false);
});

it('keeps a free loop variable distinct from the Python pass statement', () => {
  expect(t.translateFragment('pass', 'javascript', 'python')).toBe('pass_\n');
  expect(t.translateFragment('pass + 1', 'javascript', 'python')).toBe(
    'pass_ + 1\n'
  );
  expect(t.translateFragment('print', 'javascript', 'python')).toBe('print\n');
});

it('retains the map binding and argument order in a standalone mutation', () => {
  const js = `import { mapSet } from './common-library.mjs';
mapSet(colors, "blue", 2);
`;
  const python = `from common_library import map_set
map_set(colors, "blue", 2)
`;
  expect(t.translateFragment(js, 'javascript', 'python')).toBe(python);
  expect(t.translateFragment(python, 'python', 'javascript')).toBe(js);
});
