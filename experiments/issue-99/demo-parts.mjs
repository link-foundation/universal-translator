// Reproduce the four demo buttons with every possible selection, including
// fragments that are valid translations but cannot run without their scope.
import { readFileSync, readdirSync } from 'node:fs';
import { createTranslator, reconstructConcrete } from '../../js/src/index.js';
import { languageSyntax } from '../../js/src/formal/languages.js';
import { tokenize } from '../../js/src/formal/lexer.js';
import { machineTargetIds } from '../../js/src/formal/machine-targets.js';
import {
  exampleKinds,
  exampleParts,
  randomExample,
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
    for (const [index, part] of selected.entries()) {
      const input = full
        ? source
        : writeExamplePart(translator, meta, kind, part);
      for (const to of targets) {
        verify(to, {
          name,
          input,
          part,
          kind,
          source,
          position: (index + 0.5) / selected.length,
        });
      }
    }
  }
}
for (const [label, count] of all) {
  console.log(label, count);
}

// Machine targets only accept whole programs. Replay a single deterministic
// draw through the app, including both readbacks and the WebAssembly check.
// The last-resort addition example cannot count as a successful selection.
function machineExample(target, name, source, kind, position) {
  const draws = [0, 0, position];
  const example = randomExample(translator, {
    programs: { [name]: source },
    languages: ['javascript', 'rust', target],
    target,
    kind,
    random: () => draws.shift() ?? 0,
    attempts: 1,
  });
  if (example?.task !== name) {
    throw new Error('the selected part was replaced');
  }
  const [left, right] = example.views.map(({ program, language }) =>
    translator.fromMeta(program, 'javascript', { from: language })
  );
  if (left !== right && spelling(left) !== spelling(right)) {
    throw new Error(`changed on machine readback: ${right}`);
  }
  return example.views[1].source;
}

// A machine floating-point instruction promotes an integer operand such
// as 43 to 43.0. Only normalize that spelling on JavaScript number tokens.
function spelling(source) {
  return JSON.stringify(
    tokenize(source, languageSyntax('javascript')).map(
      ({ type, value, line }) => [
        type,
        type === 'number' ? value.replace(/^(\d+)\.0$/u, '$1') : value,
        line,
      ]
    )
  );
}

function verify(to, { name, input, part, kind, source, position }) {
  const full = kind === 'Program';
  const key = `${to} ${kind}`;
  if (!all.has(key)) {
    all.set(key, { passed: 0, failed: 0 });
  }
  const count = all.get(key);
  try {
    const write = full ? translator.translate : translator.translateFragment;
    const output = machineTargetIds.includes(to)
      ? machineExample(to, name, source, kind, position)
      : write(input, 'javascript', to);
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
    (to === 'sql' && !full) ||
    (['fortran', 'matlab'].includes(to) &&
      kind === 'Statement' &&
      output.includes('result(ut_fragment_result')) ||
    (to === 'elixir' &&
      kind === 'Statement' &&
      output.includes('throw({:ut_return,'))
  );
}
