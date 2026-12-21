// Ada, Pascal and Zig use typed subprogram addresses and a linked environment
// for lifted evaluators. Only the writer needs to take their addresses.
import runtimes from '../../../data/runtime/subprogram-closures.json' with { type: 'json' };
import { name, node, number, rewrite } from '../meta/tree.js';
import { readCClosures } from './c-closures.js';
import { namesOf } from './real-printing.js';

function invalid() {
  throw new Error('Invalid subprogram closure environment');
}
const constructorCall = (item) =>
  item.kind === 'Call' && ['ut_fn_named', 'ut_fn_bind'].includes(item.callee);

export function writeSubprogramClosures(program) {
  if (!program.subprogramClosures) {
    return program;
  }
  return rewrite(program, (item) => {
    if (!constructorCall(item)) {
      return item;
    }
    const [fn, , ...slots] = item.arguments;
    const args = [
      node('FunctionReference', { name: fn.name, closureEntry: true }),
    ];
    if (item.callee === 'ut_fn_bind') {
      args.push(
        slots.reduceRight(
          (tail, slot) =>
            node('Call', { callee: 'ut_fn_cons', arguments: [slot, tail] }),
          name('ut_fn_nil')
        )
      );
    }
    return { ...item, arguments: args };
  });
}

function unusedInputs(scope, names, indent) {
  const used = namesOf(scope, (id) => id);
  const unused = names.filter((id) => !used.has(id));
  return unused.length
    ? [`${indent}pragma Unreferenced (${unused.join(', ')});`]
    : [];
}

export function unusedParameters(emitter, item) {
  if (
    item.parameters[0]?.type === 'source:ut_fn' &&
    item.name.startsWith('ut_fn_eval')
  ) {
    const names = item.parameters.map((p) => p.name);
    for (const line of unusedInputs(item.body, names, '')) {
      emitter.line(line);
    }
  }
}

export function subprogramPrelude(program, target) {
  if (!program.subprogramClosures) {
    return [];
  }
  const optional = [
    'ut_fn_named',
    'ut_fn_cons',
    'ut_fn_box',
    'ut_fn_value',
    'ut_fn_apply',
  ];
  return [
    ...runtimes[target],
    ...(target === 'ada' ? unusedInputs(program, optional, '    ') : []),
    '',
  ];
}

export function subprogramSource(source, target) {
  const runtime = ['ada', 'pascal', 'zig'].includes(target) && runtimes[target];
  const marker = runtime ? source.indexOf(`\n${runtime[0]}`) : -1;
  if (marker === -1) {
    return { source, definitions: [] };
  }
  const start = marker + 1;
  const tail = source.slice(start);
  const code = runtime.join(tail.includes('\r\n') ? '\r\n' : '\n');
  if (
    !tail.startsWith(code) ||
    !/^\r?\n/u.test(tail.slice(code.length)) ||
    (target === 'ada' &&
      !source
        .slice(0, start)
        .split(/\r?\n/u)
        .includes('with System.Pool_Local;'))
  ) {
    return invalid();
  }
  return {
    source:
      source.slice(0, start) +
      code.replace(/[^\r\n]/gu, ' ') +
      tail.slice(code.length),
    definitions: [[start, start + code.length]],
  };
}

function unpack(env) {
  const slots = [];
  let tail = env;
  while (
    tail.kind === 'Call' &&
    tail.callee === 'ut_fn_cons' &&
    tail.arguments.length === 2
  ) {
    slots.push(tail.arguments[0]);
    tail = tail.arguments[1];
  }
  if (tail.kind !== 'Name' || tail.name !== 'ut_fn_nil') {
    return invalid();
  }
  return [number(slots.length), ...slots];
}

export function readSubprogramClosures(tree, library, target) {
  if (!library.definitions.length) {
    return tree;
  }
  const unpacked = rewrite(tree, (item) => {
    if (!constructorCall(item)) {
      return item;
    }
    const [fn, env] = item.arguments;
    const named = item.callee === 'ut_fn_named';
    if (
      fn?.kind !== 'FunctionReference' ||
      item.arguments.length !== (named ? 1 : 2)
    ) {
      return invalid();
    }
    return {
      ...item,
      arguments: [name(fn.name), ...(named ? [] : unpack(env))],
    };
  });
  return target === 'zig'
    ? readCClosures(unpacked)
    : readCClosures(unpacked, (id) => id.toLowerCase());
}
