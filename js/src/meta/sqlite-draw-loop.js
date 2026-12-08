import { isRandomBound, runtimeOperation } from './runtime-operations.js';
import { closedMain, executable } from './sql-recurrence.js';
import { block, name, node, number } from './tree.js';

const drawBound = (value) => {
  const args = value?.arguments;
  return value?.kind === 'RandomBelow' &&
    args?.length === 1 &&
    isRandomBound(args[0])
    ? args[0].value
    : undefined;
};

export const canStopDrawLoop = (stop, first) =>
  Number.isInteger(stop) && stop >= 0 && stop < first;

const named = (value, sample) =>
  value?.kind === 'Name' && value.name === sample;
const printsLine = (statement) =>
  statement.kind === 'Print' && statement.newline;

function exitsLoop(exit) {
  const statements = executable(exit.then?.statements) ?? [];
  return (
    exit.kind === 'If' &&
    !exit.otherwise &&
    statements.length === 1 &&
    statements[0].kind === 'LoopControl' &&
    statements[0].action === 'break'
  );
}

function drawLoopGuard(exit, sample, first) {
  const { condition } = exit;
  return (
    exitsLoop(exit) &&
    condition?.kind === 'Binary' &&
    condition.operator === 'equal' &&
    named(condition.left, sample) &&
    condition.right?.kind === 'Number' &&
    condition.right.type !== 'real' &&
    canStopDrawLoop(condition.right.value, first)
  );
}

// A fresh draw is printed before testing the exit. A second draw is printed
// only on a continuing iteration. No other state or effects are projected.
function drawLoopBody(program) {
  const statements = executable(closedMain(program));
  if (program.functions?.length || statements?.length !== 1) {
    return undefined;
  }
  const [loop] = statements;
  const body = executable(loop.body?.statements);
  return loop.kind === 'While' &&
    loop.condition?.kind === 'Boolean' &&
    loop.condition.value === true &&
    body?.length === 4
    ? body
    : undefined;
}

export function planDrawLoop(program) {
  const body = drawLoopBody(program);
  if (!body) {
    return undefined;
  }
  const [sample, print, exit, next] = body;
  const first = drawBound(sample.value);
  const second = drawBound(next.value);
  if (
    sample.kind !== 'Declaration' ||
    !first ||
    !second ||
    !printsLine(print) ||
    !named(print.value, sample.name) ||
    !printsLine(next) ||
    !drawLoopGuard(exit, sample.name, first)
  ) {
    return undefined;
  }
  return {
    sample: sample.name,
    first,
    second,
    stop: exit.condition.right.value,
  };
}

export function liftDrawLoop({ sample, first, second, stop }) {
  const draw = (bound) => runtimeOperation('RandomBelow', [number(bound)]);
  const print = (value) => node('Print', { value, newline: true });
  return node('While', {
    condition: node('Boolean', { value: true }),
    body: block([
      node('Declaration', {
        name: sample,
        type: 'integer',
        value: draw(first),
        mutable: false,
      }),
      print(name(sample)),
      node('If', {
        condition: node('Binary', {
          operator: 'equal',
          left: name(sample),
          right: number(stop),
        }),
        then: block([node('LoopControl', { action: 'break' })]),
      }),
      print(draw(second)),
    ]),
  });
}
