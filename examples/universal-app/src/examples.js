// Random examples for the buttons on top: a random algorithm of the
// Rosetta Code tasks in examples/programs, cut to the kind of fragment the
// button names (a program, a function, a statement or an expression) and written in a
// random language; the target is another random language that can say it.

import { machineTargetIds } from '../../../js/src/formal/machine-targets.js';

export const exampleKinds = ['Program', 'Function', 'Statement', 'Expression'];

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
    return source;
  }
  const meta = translator.toMeta(source, 'javascript');
  const part = pick(exampleParts(meta, kind), random);
  return part && writeExamplePart(translator, meta, kind, part);
}

// All four controls remain available when the random tasks require features
// outside the locked target's profile. SQLite specializes pure functions at
// their call site and exposes expression values through a result row.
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
    Function: to === 'sql' ? `${fn}\n${call}` : fn,
    Statement: `console.log(${expression});`,
    Expression: to === 'sql' ? `console.log(${expression})` : expression,
  }[kind];
  const source =
    from === 'javascript'
      ? javascript
      : translator.translateFragment(javascript, 'javascript', from);
  const fragment = checkExample(translator, source, from, to);
  return { task: 'addition', kind, from, to, source, fragment };
}

function checkExample(translator, source, from, to) {
  const fragment = !machineTargetIds.includes(to);
  const translate = fragment
    ? translator.translateFragment
    : translator.translate;
  translate(source, from, to);
  return fragment;
}

// { task, kind, from, to, source, fragment } or undefined without a compatible pair.
// `programs` maps task names to JavaScript sources; `languages` lists the
// ids to choose from.
export function randomExample(
  translator,
  { programs, languages, target, kind, random = Math.random, attempts = 40 }
) {
  const tasks = Object.keys(programs);
  for (let attempt = 0; attempt < attempts; attempt++) {
    const task = pick(tasks, random);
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
    try {
      const javascript = cut(translator, programs[task], kind, random);
      if (javascript === undefined) {
        continue;
      }
      const written = translator.translateFragment(
        javascript,
        'javascript',
        from
      );
      const source =
        kind === 'Expression' ? written.trimEnd().replace(/;$/u, '') : written;
      const fragment = checkExample(translator, source, from, to);
      return { task, kind, from, to, source, fragment };
    } catch {
      // This pair cannot say this fragment: try another one.
    }
  }
  return target && tasks.length && attempts > 0
    ? additionExample(translator, languages, target, kind, random)
    : undefined;
}
