import { itNative } from './translation-only.js';
import { readFileSync } from 'node:fs';
import { expect, it } from 'test-anywhere';
import targets from '../../data/object-targets.json' with { type: 'json' };
import {
  createTranslator,
  checkEquivalence,
  machineTargetIds,
} from '../src/index.js';

import { execute } from '../src/live/execution-runtime.js';

const translator = createTranslator();

for (const task of ['classes', 'polymorphism']) {
  const source = readFileSync(
    new URL(
      `../../examples/programs/objects-and-concurrency/${task}.js`,
      import.meta.url
    ),
    'utf8'
  );
  for (const to of [...Object.keys(targets), 'python@2', ...machineTargetIds]) {
    it(`preserves ${task} through ${to}`, () => {
      const result = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
      });
      expect(result.equivalent).toBe(true);
      if (to === 'lean') {
        expect(result.translation).not.toContain('let mut ut_obj_self');
      }
    });
  }

  itNative(`runs ${task} with real WebAssembly dispatch`, async () => {
    const program = translator.toMeta(source, 'javascript');
    const result = await execute({
      program,
      language: 'javascript',
      mode: 'wasm',
    });
    expect(result.error).toBe(undefined);
    expect(result.output).toBe(task === 'classes' ? '5\n7\n' : '16\n20\n');
  });
}

it('rejects a changed instance tag during readback', () => {
  const source = readFileSync(
    new URL(
      '../../examples/programs/translated/classes/classes.wat',
      import.meta.url
    ),
    'utf8'
  );
  const changed = source.replace('i64.const 0', 'i64.const 8');
  expect(() => translator.toMeta(changed, 'wat')).toThrow(
    'Invalid machine object representation'
  );
});

it('rejects C# fields and methods named after their enclosing class', () => {
  for (const source of [
    'class Counter { Counter() { return 1; } } const c = new Counter(); console.log(c.Counter());',
    'class Counter { constructor(value) { this.Counter = value; } read() { return this.Counter; } } const c = new Counter(1); console.log(c.read());',
  ]) {
    const [issue] = translator.unsupportedConcepts(
      source,
      'javascript',
      'csharp'
    );
    expect(issue.concept).toBe('object-methods');
    expect(issue.reason).toContain('enclosing class');
    expect(() => translator.translate(source, 'javascript', 'csharp')).toThrow(
      'enclosing class'
    );
  }
});
