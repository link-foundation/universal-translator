// The same counter and bound semantics apply to natural sentences, formal
// readers and reconstructed stack-machine blocks.
import {
  combineOrigins,
  expressionOrigins,
  inheritOrigin,
  withOrigin,
} from '../translation/source-origins.js';
import { currentLoopContinue, stableLoopBound } from './loop-control.js';
import { declaredNames, neutralName } from './names.js';
import { librarySpellings } from './ontology.js';
import { node, rewrite, walk } from './tree.js';

const isName = (expression, name) =>
  expression?.kind === 'Name' && expression.name === name;

const mentions = (tree, name) =>
  JSON.stringify(tree).includes(`"name":${JSON.stringify(name)}`);

// "i = start; while (i < end) { ...; i = i + 1 }" is a counting loop when
// the loop body does not change i otherwise and i is not used afterwards.
const isStep = (step, variable) =>
  step?.kind === 'Assignment' &&
  step.name === variable &&
  step.value.kind === 'Binary' &&
  step.value.operator === 'add' &&
  isName(step.value.left, variable) &&
  step.value.right.kind === 'Number' &&
  step.value.right.type !== 'real' &&
  step.value.right.value === 1;

const isBound = (loop, variable) =>
  loop?.kind === 'While' &&
  loop.condition.kind === 'Binary' &&
  loop.condition.operator === 'less' &&
  isName(loop.condition.left, variable);

function isCountingLoop(start, loop) {
  const variable = start.name;
  if (
    !isBound(loop, variable) ||
    start.type === 'real' ||
    start.value?.type === 'real' ||
    loop.condition.right.type === 'real' ||
    !isStep(loop.body.statements.at(-1), variable)
  ) {
    return false;
  }
  return (
    stableLoopBound(
      variable,
      loop.condition.right,
      loop.body.statements.slice(0, -1)
    ) && !currentLoopContinue(loop.body.statements)
  );
}

function countingLoop(start, loop) {
  return withOrigin(
    {
      kind: 'CountingLoop',
      variable: start.name,
      start: start.value,
      end: loop.condition.right,
      body: { ...loop.body, statements: loop.body.statements.slice(0, -1) },
    },
    combineOrigins([
      ...expressionOrigins(start),
      ...expressionOrigins(loop),
      ...expressionOrigins(loop.body.statements.at(-1)),
    ])
  );
}

function applyEdits(statements, edits) {
  for (const [index, count, replacement] of edits.reverse()) {
    statements.splice(index, count, replacement);
  }
}

// A machine slot can be reused inside a later branch or loop. Stage the
// entire group so a read of the old or final counter cancels every edit.
function counterRestarts(statements, first, variable) {
  const edits = [];
  for (let index = first; index < statements.length; index += 1) {
    const next = statements[index];
    if (!mentions(next, variable)) {
      continue;
    }
    if (
      next.kind === 'Assignment' &&
      next.name === variable &&
      next.operator === '=' &&
      !mentions(next.value, variable) &&
      isCountingLoop(next, statements[index + 1])
    ) {
      edits.push([index, 2, countingLoop(next, statements[index + 1])]);
      index += 1;
      continue;
    }
    const changed = counterContainer(next, variable);
    if (!changed) {
      return null;
    }
    edits.push([index, 1, changed]);
  }
  return edits;
}

// An else-if is another If directly, without an intervening Block.
function counterContainer(statement, variable) {
  const header = { ...statement };
  const children = {};
  for (const key of ['body', 'then', 'otherwise']) {
    const child = statement[key];
    if (child?.kind === 'If') {
      children[key] = counterContainer(child, variable);
      if (!children[key]) {
        return null;
      }
    } else if (child?.kind === 'Block') {
      const edits = counterRestarts(child.statements, 0, variable);
      if (!edits) {
        return null;
      }
      const inner = [...child.statements];
      applyEdits(inner, edits);
      children[key] = { ...child, statements: inner };
    } else {
      continue;
    }
    delete header[key];
  }
  return mentions(header, variable) ? null : { ...header, ...children };
}

export function countingLoops(statements) {
  const result = [...statements];
  for (let index = 0; index < result.length; index += 1) {
    const start = result[index];
    const loop = result[index + 1];
    if (start.kind !== 'Declaration' || !isCountingLoop(start, loop)) {
      continue;
    }
    const edits = counterRestarts(result, index + 2, start.name);
    if (edits) {
      applyEdits(result, edits);
      result.splice(index, 2, countingLoop(start, loop));
    }
  }
  return result;
}

// `i = a; while (i < b) { ...; i += 1 }` is the counting loop `for i in a..b`
// written at a lower level, as languages without a counting loop over a
// computed range (R, for example) spell it. Raising it lets every language
// write its own counting loop again.
export function raiseCountingLoops(program) {
  // Native Rattle types and proof positions refer to the actual let binding.
  // Replacing it with a range would remove that declaration from its scope.
  if (program.nativeRattle) {
    return program;
  }
  return rewrite(program, (current) =>
    current.kind === 'Block'
      ? { ...current, statements: countingLoops(current.statements) }
      : current
  );
}

// A range evaluates its arguments once, in source order. Hoist changing
// ends before emitting a classic for loop, whose comparison runs repeatedly.
// A classic loop with the same writes has already been read as a While.
function changingRange(item, lengthMethods) {
  return (
    item.kind === 'CountingLoop' &&
    !item.step &&
    item.end.kind !== 'Number' &&
    !stableLoopBound(
      item.variable,
      item.end,
      item.body.statements,
      lengthMethods
    )
  );
}

export function captureRangeBounds(program, from = '') {
  const lengthMethods = ['rust', 'rattle'].includes(from)
    ? librarySpellings('library-array-length', 'method', from)
    : [];
  let needed = false;
  walk(program, (item) => {
    needed ||= changingRange(item, lengthMethods);
  });
  if (!needed) {
    return program;
  }
  const used = new Set([...declaredNames(program)].map(neutralName));
  function capture(value, base, statements) {
    if (value.kind === 'Number') {
      return value;
    }
    // Natural sentences already use neutral names and skip the formal
    // name conversion after this rule.
    const stem = from ? base : neutralName(base);
    let id = stem;
    let suffix = 2;
    while (used.has(neutralName(id))) {
      id = `${stem}${suffix++}`;
    }
    used.add(neutralName(id));
    statements.push(
      inheritOrigin(node('Declaration', { name: id, value }), value)
    );
    return inheritOrigin(node('Name', { name: id }), value);
  }
  return rewrite(program, (item) => {
    if (item.kind !== 'Block') {
      return item;
    }
    const statements = [];
    for (const statement of item.statements) {
      if (changingRange(statement, lengthMethods)) {
        const start = capture(statement.start, 'range_start', statements);
        const end = capture(statement.end, 'range_end', statements);
        statements.push(inheritOrigin({ ...statement, start, end }, statement));
      } else {
        statements.push(statement);
      }
    }
    return { ...item, statements };
  });
}
