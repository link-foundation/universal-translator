import { readFileSync } from 'node:fs';
import { ioFixtures } from '../../../js/src/live/demo-input.js';
import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createGrammarTranslator } from '../../../js/src/translator.js';
import { execute } from '../../../js/src/live/execution-runtime.js';
import { exampleKinds, runnableExample } from '../src/examples.js';
import { defaultChoices, languageEntries } from '../src/languages.js';

const translator = createGrammarTranslator();
const entries = languageEntries(translator);
const languages = defaultChoices(entries);
const examples = {
  programs: { answer: 'console.log(42);' },
  languages: ['javascript', 'python'],
  kind: 'Program',
  random: () => 0,
  attempts: 1,
};
const run = (view, mode) => execute({ ...view, mode });
const signal = () => new globalThis.AbortController().signal;

for (const { id: target } of entries) {
  it(`runs every fallback in WebAssembly on the ${target} page`, async () => {
    for (const kind of exampleKinds) {
      const example = await runnableExample(
        translator,
        {
          ...examples,
          programs: { invalid: 'function incomplete(' },
          languages,
          kind,
          target,
          backend: 'wasm',
        },
        signal(),
        run
      );
      assert.equal(example?.to, target, kind);
      assert.equal(example.task, 'addition');
    }
  });
}

for (const backend of ['meta', 'wasm', 'javascript']) {
  it(`runs the matching pair with the ${backend} selection`, async () => {
    const modes = [];
    const example = await runnableExample(
      translator,
      { ...examples, backend },
      signal(),
      (view, mode) => {
        modes.push(mode);
        return run(view, mode);
      }
    );
    assert.equal(example.task, 'answer');
    assert.deepEqual(
      modes,
      Array(2).fill(backend === 'javascript' ? backend : 'wasm')
    );
  });
}

for (const failure of [{ error: 'trap' }, { output: 'wrong' }]) {
  it(`retries a translated example on ${failure.error ?? failure.output} output`, async () => {
    let runs = 0;
    const example = await runnableExample(translator, examples, signal(), () =>
      ++runs === 2 ? failure : { output: 'ok' }
    );
    assert.equal(runs, 4);
    assert.equal(example.task, 'addition');
  });
}

it('stops an obsolete draw before starting another worker', async () => {
  const controller = new globalThis.AbortController();
  let runs = 0;
  const example = await runnableExample(
    translator,
    examples,
    controller.signal,
    () => {
      runs++;
      controller.abort();
    }
  );
  assert.equal(runs, 1);
  assert.equal(example, undefined);
});

for (const [task, fixture] of ioFixtures) {
  it(`runs ${task} with the same private input on both sides`, async () => {
    const source = readFileSync(
      new URL(`../../programs/${task}.js`, import.meta.url),
      'utf8'
    );
    const results = [];
    const example = await runnableExample(
      translator,
      { ...examples, programs: { [task]: source } },
      signal(),
      async (view, mode) => {
        assert.equal(view.demoInput, fixture);
        const result = await run(view, mode);
        results.push(result);
        return result;
      }
    );
    assert.equal(example?.task, task);
    assert.equal(results.length, 2);
    if (fixture.written) {
      assert.equal(results[0].files['output.txt'], fixture.files['input.txt']);
    } else {
      assert.ok(results[0].output.length);
    }
  });
}

it('shows both editors before execution and allows another draw during the first paint', async () => {
  const controller = new globalThis.AbortController();
  let shown;
  const first = runnableExample(
    translator,
    {
      ...examples,
      show(candidate) {
        shown = candidate.views.map((view) => view.source.trim());
        controller.abort();
      },
    },
    controller.signal,
    () => assert.fail('A superseded example ran')
  );
  assert.deepEqual(shown, ['console.log(42);', 'print(42)']);
  assert.equal(await first, undefined);
});

it('runs the selected recursive return with supplied inputs after machine readback', async () => {
  const task = 'ackermann-function';
  const source = readFileSync(
    new URL(`../../programs/${task}.js`, import.meta.url),
    'utf8'
  );
  const draws = [0, 0, 0.999];
  const example = await runnableExample(
    translator,
    {
      ...examples,
      programs: { [task]: source },
      languages: ['javascript', 'rust', 'wat'],
      target: 'wat',
      kind: 'Statement',
      random: () => draws.shift() ?? 0,
      backend: 'wasm',
    },
    signal(),
    run
  );
  assert.equal(example?.task, task);
  const input = example.source.replace(
    'fn main() {',
    'fn main() { println!("{}", selection(2, 1));'
  );
  assert.notEqual(input, example.source);
  const result = translator.translate(input, example.from, example.to);
  const program = translator.toMeta(result, example.to);
  const { output, error } = await run(
    { program, language: example.to },
    'wasm'
  );
  assert.equal(error, undefined);
  assert.equal(output, '5\n');
});
