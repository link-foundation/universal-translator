// Reproduce the four demo buttons with every possible selection, including
// fragments that are valid translations but cannot run without their scope.
import { readFileSync, readdirSync } from 'node:fs';
import { createTranslator, reconstructConcrete } from '../../js/src/index.js';
import {
  exampleKinds,
  exampleParts,
  writeExamplePart,
} from '../../examples/universal-app/src/examples.js';
const directory = new URL('../../examples/programs/', import.meta.url);
const translator = createTranslator();
const targets = process.argv.slice(2);
if (!targets.length) {
  targets.push('javascript', 'python', 'go', 'rust', 'elixir');
}
const all = new Map();
for (const name of readdirSync(directory).filter((s) => s.endsWith('.js'))) {
  const source = readFileSync(new URL(name, directory), 'utf8');
  const meta = translator.toMeta(source, 'javascript');
  if (reconstructConcrete(meta.layout.syntax) !== source) {
    throw new Error(`Lost concrete syntax in ${name}`);
  }
  for (const kind of exampleKinds) {
    const full = kind === 'Program';
    const selected = full ? [meta] : exampleParts(meta, kind);
    for (const part of selected) {
      const input = full
        ? source
        : writeExamplePart(translator, meta, kind, part);
      for (const to of targets) {
        verify(to, name, input, part, kind, full);
      }
    }
  }
}
for (const [label, count] of all) {
  console.log(label, count);
}

function verify(to, name, input, part, kind, full) {
  const key = `${to} ${kind}`;
  if (!all.has(key)) {
    all.set(key, { passed: 0, failed: 0 });
  }
  const count = all.get(key);
  try {
    const write = full ? translator.translate : translator.translateFragment;
    const output = write(input, 'javascript', to);
    if (!output.trim() || output.includes('untranslated')) {
      throw new Error('empty or incomplete output');
    }
    if (checkReadback(to, kind, output, full)) {
      const back = translator.translateFragment(output, to, 'javascript');
      if (
        back !== translator.translateFragment(input, 'javascript', 'javascript')
      ) {
        throw new Error(`changed on readback: ${back}`);
      }
    }
    count.passed++;
  } catch (error) {
    process.exitCode = 1;
    count.failed++;
    console.error(
      key,
      name,
      part.kind,
      JSON.stringify(input.slice(0, 120)),
      error.message.split('\n')[0].slice(0, 160)
    );
  }
}

function checkReadback(to, kind, output, full) {
  return (
    (to === 'agda' && !full) ||
    (to === 'sql' && kind === 'Expression') ||
    (['fortran', 'matlab'].includes(to) &&
      kind === 'Statement' &&
      output.includes('result(ut_fragment_result')) ||
    (to === 'elixir' &&
      kind === 'Statement' &&
      output.includes('throw({:ut_return,'))
  );
}
