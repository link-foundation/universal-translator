// Random examples for the buttons on top: a random algorithm of the
// Rosetta Code tasks in examples/programs, cut to the kind of fragment the
// button names (a program, a function, a statement or an expression) and written in a
// random language; the target is another random language that can say it.

import { scopedPart } from './example-scope.js';
import { demoInputForTask } from '../../../js/src/live/demo-input.js';
import { runExecution, sameOutput, translationOnly } from './execution.js';
import { machineTargetIds } from '../../../js/src/formal/machine-targets.js';

export const exampleKinds = ['Program', 'Function', 'Expression', 'Statement'];

const pick = (items, random) => items[Math.floor(random() * items.length)];

const isTrivia = (node) => node.kind === 'Comment' || node.kind === 'Blank';

// A function of the program called from a statement cut out of it keeps
// its JavaScript spelling: move-disks -> moveDisks.
const camel = (name) =>
  name.replace(/-(\p{L})/gu, (_, letter) => letter.toUpperCase());

function spellCalls(node, own) {
  if (Array.isArray(node)) {
    return node.map((item) => spellCalls(item, own));
  }
  if (!node || typeof node !== 'object') {
    return node;
  }
  const spelled = Object.fromEntries(
    Object.entries(node).map(([key, value]) => [key, spellCalls(value, own)])
  );
  if (typeof node.name === 'string') {
    spelled.name = camel(node.name);
  }
  return node.kind === 'Call' && own.has(node.callee)
    ? { ...spelled, callee: camel(node.callee) }
    : spelled;
}

// A block owns its statements. Nested blocks and the operands of each
// expression are just as selectable as the outer statement.
export function exampleParts(meta, kind) {
  if (kind === 'Function') {
    return meta.functions;
  }
  const result = [];
  function collect(item, role) {
    if (!item || typeof item !== 'object') {
      return;
    }
    if (Array.isArray(item)) {
      for (const child of item) {
        collect(child, role);
      }
      return;
    }
    if (isTrivia(item)) {
      return;
    }
    if (item.kind && role === kind && item.kind !== 'Block') {
      result.push(item);
    }
    for (const [key, child] of Object.entries(item)) {
      collect(
        child,
        key === 'statements' || child?.kind === 'If'
          ? 'Statement'
          : 'Expression'
      );
    }
  }
  collect(meta.main);
  for (const fn of meta.functions) {
    collect(fn.body);
  }
  return result;
}

export function writeExamplePart(translator, meta, kind, part) {
  const own = new Set(meta.functions.map((it) => it.name));
  const selected = spellCalls(part, own);
  const expression = kind === 'Expression';
  const statements =
    kind === 'Function'
      ? []
      : [expression ? { kind: 'Evaluate', expression: selected } : selected];
  const source = translator.fromMeta(
    {
      ...meta,
      comments: [],
      functions: kind === 'Function' ? [{ ...selected, comments: [] }] : [],
      main: { kind: 'Block', statements },
    },
    'javascript',
    { fragment: kind === 'Statement' }
  );
  return expression ? source.trimEnd().replace(/;$/u, '') : source;
}

function cut(translator, source, kind, random) {
  if (kind === 'Program') {
    return { javascript: source };
  }
  const meta = translator.toMeta(source, 'javascript');
  const part = pick(exampleParts(meta, kind), random);
  return (
    part && {
      javascript: writeExamplePart(translator, meta, kind, part),
      meta,
      part,
    }
  );
}

// All four controls remain available when the random tasks require features
// outside the locked target's profile. Keep the requested fragment kind.
function additionExample(translator, languages, to, kind, random) {
  const from = to === 'javascript' ? 'python' : 'javascript';
  if (!languages.includes(from)) {
    return undefined;
  }
  const operand = () => Math.floor(random() * 9) + 1;
  const a = operand();
  const b = operand();
  const fn = 'function add(a, b) { return a + b; }';
  const call = `console.log(add(${a}, ${b}));`;
  const expression = `${a} + ${b}`;
  const javascript = {
    Program: `${fn}\n${call}`,
    Function: fn,
    Statement: `console.log(${expression});`,
    Expression: expression,
  }[kind];
  const source =
    from === 'javascript'
      ? javascript
      : translator.translateFragment(javascript, 'javascript', from);
  return { task: 'addition', kind, from, to, source };
}

// Each side runs independently. A valid translation may still be an
// unbound name, an incomplete loop, or output the target cannot read.
function checkExample(translator, example, options) {
  const { source, from, to } = example;
  // Whole-program writers preserve required imports such as readLine.
  const fragment = example.kind !== 'Program' && !machineTargetIds.includes(to);
  const translate = fragment
    ? translator.translateFragment
    : translator.translate;
  const output = translate(source, from, to, options);
  const demoInput = demoInputForTask(example.task);
  const views = [
    [source, from],
    [output, to],
  ].map(([text, language]) => {
    if (!text.trim()) {
      throw new Error('Empty example');
    }
    const { program } = translator.parseFragment(text, language);
    translator.fromMeta(program, 'wat', { from: language });
    return { source: text, language, program, demoInput };
  });
  return { ...example, fragment, views };
}

function languagePair(languages, target, random) {
  const from = pick(
    target ? languages.filter((id) => id !== target) : languages,
    random
  );
  const to =
    target ??
    pick(
      languages.filter((id) => id !== from),
      random
    );
  return { from, to };
}

function selectedExample(translator, selection, example, languages, options) {
  const { kind, from, to } = example;
  try {
    const write =
      kind === 'Program' ? translator.translate : translator.translateFragment;
    const written = write(selection.javascript, 'javascript', from);
    const source =
      kind === 'Expression' ? written.trimEnd().replace(/;$/u, '') : written;
    return checkExample(translator, { ...example, source }, options);
  } catch (error) {
    // Machine modules cannot refer to a variable outside the selection.
    // Retain the draw with its dependencies in a typed source language.
    if (
      !selection.part ||
      !machineTargetIds.includes(to) ||
      !languages.includes('rust')
    ) {
      throw error;
    }
    const scope = scopedPart(selection.meta, kind, selection.part);
    const source = translator.fromMeta(scope, 'rust');
    return checkExample(
      translator,
      { ...example, from: 'rust', source },
      options
    );
  }
}

function* candidates(
  translator,
  {
    programs,
    languages,
    target,
    kind,
    random = Math.random,
    attempts = 40,
    options,
  }
) {
  const tasks = Object.keys(programs);
  if (!tasks.length || !languages.length || attempts <= 0) {
    return;
  }
  // Failed worker runs cost much more than failed translations. Limit the
  // number of executable draws before trying the portable example.
  let draws = 0;
  for (let attempt = 0; attempt < attempts && draws < 3; attempt++) {
    const task = pick(tasks, random);
    const { from, to } = languagePair(languages, target, random);
    try {
      const selection = cut(translator, programs[task], kind, random);
      if (!selection) {
        continue;
      }
      yield selectedExample(
        translator,
        selection,
        { task, kind, from, to },
        languages,
        options
      );
      draws++;
    } catch {
      // This pair cannot say this fragment: try another one.
    }
  }
  const to = target ?? pick(languages, random);
  try {
    const fallback = additionExample(translator, languages, to, kind, random);
    if (fallback) {
      yield checkExample(translator, fallback, options);
    }
  } catch {
    // User-defined rules may reject even the portable fallback.
  }
}

// First compilable example for non-interactive callers.
export function randomExample(translator, options) {
  return candidates(translator, options).next().value;
}

// Check both editor texts in the same sandbox and under the same time
// limit as OutputPanel. Compilable code can still trap at runtime.
function run(view, mode, timeoutMs, signal, onRunning) {
  return new Promise((resolve) => {
    function abort() {
      cancel();
      resolve(undefined);
    }
    signal.addEventListener('abort', abort, { once: true });
    const cancel = runExecution(
      { ...view, mode, timeoutMs, onRunning },
      (result) => {
        signal.removeEventListener('abort', abort);
        resolve(result);
      }
    );
  });
}

export async function runnableExample(
  translator,
  options,
  signal,
  execute = run
) {
  if (translationOnly) {
    return signal.aborted ? undefined : randomExample(translator, options);
  }
  const { backend, timeoutMs } = options;
  // Meta prefers WebAssembly. Require that path to work for demos even when
  // the automatic fallback would have hidden a WebAssembly error.
  const mode = backend === 'javascript' ? backend : 'wasm';
  for (const candidate of candidates(translator, options)) {
    if (signal.aborted) {
      return undefined;
    }
    // Publish both texts before validation. The caller can cancel a pending
    // paint or worker as soon as another example or edit supersedes it.
    if (options.show) {
      await options.show(candidate);
      if (signal.aborted) {
        return undefined;
      }
    }
    const start = globalThis.performance.now();
    const [left, right] = candidate.views;
    const source = await execute(
      left,
      mode,
      timeoutMs,
      signal,
      options.onRunning
    );
    if (signal.aborted) {
      return undefined;
    }
    if (source.error) {
      continue;
    }
    const result = await execute(
      right,
      mode,
      timeoutMs,
      signal,
      options.onRunning
    );
    if (signal.aborted) {
      return undefined;
    }
    if (!result.error && sameOutput(source, result)) {
      const took = Math.round(globalThis.performance.now() - start);
      return { ...candidate, results: [source, result], took };
    }
  }
  return undefined;
}
