// Read WebAssembly text (WAT) back into the stack machine code described in
// lowering.js. WebAssembly is a stack machine too, so most instructions map
// one to one. What the writer adds around the code is undone first: the
// blocks that end at the labels, the dispatch loop with its br_table, and the
// "$.stack.N" locals that carry the stack across a jump.

import { pushComment } from '../translation/source-origins.js';

import {
  exact,
  integer,
  leadingComments,
  maxWasmStaticTextBytes,
  program,
  readError,
  readInstructions,
  relationsByJump,
  sourceLines,
  wasmMemoryText,
  wasmPageBytes,
} from './machine-reader-shared.js';
import { floatingArithmetic, readMachineTypes } from './machine-reals.js';
import { wasmLoopAcrossIfs } from './machine-reader-wasm-control.js';
import { stripWasmTextSignature } from './machine-wasm-abi.js';
import { expandLines, includeLine, linesOrigin } from './machine-source.js';

import {
  machineIoOperations,
  typedWasmIoImports,
  wasmIoSignature,
} from './machine-io.js';

const watRelations = relationsByJump({
  equal: 'i64.eq',
  notEqual: 'i64.ne',
  less: 'i64.lt_s',
  lessOrEqual: 'i64.le_s',
  greater: 'i64.gt_s',
  greaterOrEqual: 'i64.ge_s',
});
const watArithmetic = {
  'i64.add': 'add',
  'i64.sub': 'subtract',
  'i64.mul': 'multiply',
  'i64.div_s': 'divide',
  'i64.rem_s': 'remainder',
};
const relationPattern = /^(i64\.(?:eq|ne|lt_s|le_s|gt_s|ge_s))$/;
const loopHeader = /^loop(?: (\$\S+))?$/;
const blockHeader = /^block(?: (\$\S+))?$/;
const invertedComparison = new Map([
  ['i64.eq', 'i64.ne'],
  ['i64.ne', 'i64.eq'],
  ['i64.lt_s', 'i64.ge_s'],
  ['i64.le_s', 'i64.gt_s'],
  ['i64.gt_s', 'i64.le_s'],
  ['i64.ge_s', 'i64.lt_s'],
]);
const header =
  /^\(func (?:\$(\S+?)(?: \(export "main"\))?|\(export "main"\))((?: \(param \$\S+ i64\))*)( \(result i64\))?$/;
const memoryDeclaration =
  /^\(memory( \(export "memory"\))? (\d+)(?: (\d+))?\)$/;
const dataDeclaration = /^\(data \(i32\.const (\d+)\) "(.*)"\)$/;
const staticAddress = /^i32\.const (\d+)$/;
const namedCall = /^call \$(\S+)$/;
const builtinSignatures = new Map([
  ['text_value', ' (param i32 i32) (result i64)'],
  ['print_text_value', ' (param i64)'],
  ['print_integer', ' (param i64)'],
  ['print_newline', ''],
  ['print_text', ' (param i32 i32)'],
  ['print_error_text', ' (param i32 i32)'],
]);

const hostFields = new Map([
  ...[...machineIoOperations].map((name) => [name, name]),
  ...[...typedWasmIoImports].map(([name, field]) => [field, name]),
]);

const stringEncoder = new globalThis.TextEncoder();
const escapes = new Map([
  [0x74, 0x09], // \t
  [0x6e, 0x0a], // \n
  [0x72, 0x0d], // \r
  [0x22, 0x22],
  [0x27, 0x27],
  [0x5c, 0x5c],
]);

function watString(body, line) {
  const bytes = stringEncoder.encode(body);
  let written = 0;
  for (let index = 0; index < bytes.length; index += 1) {
    const byte = bytes[index];
    if (byte === 0x5c) {
      const escape = escapes.get(bytes[index + 1]);
      if (escape !== undefined) {
        bytes[written] = escape;
        index += 1;
      } else {
        const hex = String.fromCharCode(bytes[index + 1], bytes[index + 2]);
        if (!/^[\da-fA-F]{2}$/.test(hex)) {
          throw readError('wat', line, 'invalid or unsupported string escape');
        }
        bytes[written] = Number.parseInt(hex, 16);
        index += 2;
      }
    } else if (byte === 0x22 || byte < 0x20 || byte === 0x7f) {
      throw readError('wat', line, 'unescaped character in string');
    } else {
      bytes[written] = byte;
    }
    written += 1;
  }
  return bytes.subarray(0, written);
}

function watMemory(lines) {
  const memories = lines.filter((line) => /^\(memory\b/.test(line));
  const declaration = memories[0]?.match(memoryDeclaration);
  const minimum = Number(declaration?.[2]);
  const maximum = Number(declaration?.[3] ?? 65_536);
  if (
    memories.length > 1 ||
    (memories.length && (!declaration || minimum > maximum || maximum > 65_536))
  ) {
    throw readError('wat', memories[0], 'unsupported memory declaration');
  }
  const size = minimum * wasmPageBytes;
  const data = lines
    .filter((line) => /^\(data\b/.test(line))
    .map((line) => {
      const match = line.match(dataDeclaration);
      if (!match) {
        throw readError('wat', line, 'unsupported data segment');
      }
      const start = Number(match[1]);
      const bytes = watString(match[2], line);
      if (!declaration || start + bytes.length > size || start > 0xffffffff) {
        throw readError(
          'wat',
          line,
          'data segment is outside the initial memory'
        );
      }
      return { start, bytes };
    });
  let remaining = maxWasmStaticTextBytes;
  return (address, count) => {
    const offset = Number(address[1]);
    const length = Number(count[1]);
    if (!declaration?.[1] || offset > 0x7fffffff || offset + length > size) {
      throw readError(
        'wat',
        address[0],
        'static text range is outside exported memory'
      );
    }
    if (length > remaining) {
      throw readError(
        'wat',
        count[0],
        'static text exceeds the supported total size'
      );
    }
    remaining -= length;
    return wasmMemoryText(data, offset, length);
  };
}

// What the writer wraps around the instructions is not part of the stack
// machine code: blocks, the dispatch loop and its table, the unreachable
// after the last return, and the locals that save the stack at a jump.
function stripFrame(lines) {
  for (let index = 0; index < lines.length; index += 1) {
    if (/^local\.set \$\.stack\.\d+$/.test(lines[index])) {
      includeLine(lines, index - 1, index);
    } else if (/^local\.get \$\.stack\.\d+$/.test(lines[index])) {
      includeLine(lines, index + 1, index);
    }
  }
  let labels = [];
  const kept = lines.filter((line, index) => {
    const table = line.match(/^br_table (.*)$/);
    if (table) {
      labels = table[1]
        .split(' ')
        .slice(1, -1)
        .map((target) => target.slice(1));
    }
    const frame =
      /^(?:block|loop) \$\S+$/.test(line) ||
      /^end ;; (?:start|dispatch)$/.test(line) ||
      line === 'unreachable' ||
      line.startsWith('br_table ') ||
      lines[index + 1]?.startsWith('br_table ') ||
      /^local\.(?:set|get) \$\.stack\.\d+$/.test(line);
    return !frame;
  });
  return { labels, lines: kept };
}

function openWatLoop(label, index, slots, usedSlots) {
  let guard = `wat_loop_guard${index}`;
  while (usedSlots.has(guard)) {
    guard += '_';
  }
  usedSlots.add(guard);
  slots.push(guard);
  const top = `wat_loop_top${index}`;
  const exit = `wat_loop_exit${index}`;
  return { label, guard, top, exit, repeats: false };
}

function continueWatLoop(frame, line, index, next, hasPredicate) {
  const target = line.slice(6);
  if (
    !frame?.guard ||
    frame.breakAt ||
    (target !== '0' && target !== frame.label) ||
    next !== 'end' ||
    !hasPredicate
  ) {
    throw readError(
      'wat',
      line,
      'expected a trailing integer comparison branch to the innermost loop'
    );
  }
  // The lifted loop continues when its guard is still one after the body.
  frame.repeats = true;
  const again = `wat_loop_again${index}`;
  const done = `wat_loop_test${index}`;
  return [
    `br_if $${again}`,
    'i64.const 0',
    `local.set $${frame.guard}`,
    `br $${done}`,
    `end ;; ${again}`,
    `end ;; ${done}`,
  ];
}

function closeWatControl(frame) {
  if (!frame) {
    throw readError('wat', 'end', 'unexpected end');
  }
  if (frame.otherwise) {
    return [
      ...(frame.hasElse
        ? []
        : [`br $${frame.done}`, `end ;; ${frame.otherwise}`]),
      `end ;; ${frame.done}`,
    ];
  }
  if (frame.block) {
    if (!frame.loopExit) {
      throw readError('wat', 'end', 'a block must wrap a pre-tested loop');
    }
    return [];
  }
  if (frame.breakAt) {
    if (!frame.repeats) {
      throw readError('wat', 'end', 'a pre-tested loop requires a backedge');
    }
    return [
      `br $${frame.breakAt}_join`,
      `end ;; ${frame.breakAt}`,
      'i64.const 0',
      `local.set $${frame.guard}`,
      `end ;; ${frame.breakAt}_join`,
      `br $${frame.top}`,
      `end ;; ${frame.exit}`,
    ];
  }
  return [
    ...(frame.repeats ? [] : ['i64.const 0', `local.set $${frame.guard}`]),
    `br $${frame.top}`,
    `end ;; ${frame.exit}`,
  ];
}

function openWatControl(body, index, frames, slotNames, usedSlots) {
  const line = body[index];
  if (frames.length === 64) {
    throw readError('wat', line, 'structured control is nested too deeply');
  }
  const block = line.match(blockHeader);
  if (block) {
    if (!loopHeader.test(body[index + 1] ?? '')) {
      throw readError('wat', line, 'a block must wrap a pre-tested loop');
    }
    frames.push({ block: true, label: block[1] });
    return [];
  }
  if (line === 'if') {
    if (!hasWatPredicate(body[index - 1])) {
      throw readError('wat', line, 'if requires an integer comparison');
    }
    const otherwise = `wat_else${index}`;
    frames.push({ otherwise, done: `wat_join${index}`, hasElse: false });
    return [`br_if $${otherwise}`];
  }
  const cycle = openWatLoop(
    line.match(loopHeader)[1],
    index,
    slotNames,
    usedSlots
  );
  frames.push(cycle);
  return [
    'i64.const 1',
    `local.set $${cycle.guard}`,
    `end ;; ${cycle.top}`,
    `local.get $${cycle.guard}`,
    'i64.const 0',
    'i64.eq',
    `br_if $${cycle.exit}`,
  ];
}

function hasWatPredicate(line) {
  return line === 'i64.eqz' || invertedComparison.has(line);
}

function conditionalWatBranch(body, index, frame, outer) {
  const line = body[index];
  const target = line.slice(6);
  const hasPredicate = hasWatPredicate(body[index - 1]);
  if (
    frame?.guard &&
    outer?.block &&
    target !== frame.label &&
    (target === '1' || target === outer.label) &&
    hasPredicate &&
    !frame.breakAt
  ) {
    frame.breakAt = `wat_exit_test${index}`;
    return [`br_if $${frame.breakAt}`];
  }
  return continueWatLoop(frame, line, index, body[index + 1], hasPredicate);
}

function closePretestedWatLoop(body, index, frame, outer) {
  const line = body[index];
  const target = line.slice(3);
  if (
    (target !== '0' && target !== frame.label) ||
    body[index + 1] !== 'end' ||
    body[index + 2] !== 'end'
  ) {
    throw readError('wat', line, 'expected a loop backedge before both ends');
  }
  frame.repeats = true;
  outer.loopExit = true;
  return [];
}

function unconditionalWatBranch(body, index, frames) {
  const line = body[index];
  const frame = frames.at(-1);
  if (frame?.breakAt) {
    return closePretestedWatLoop(body, index, frame, frames.at(-2));
  }
  const restart = wasmLoopAcrossIfs(frames);
  const target = line.slice(3);
  if (
    restart &&
    ['end', 'else'].includes(body[index + 1]) &&
    (target === String(restart.depth) || target === restart.loop.label)
  ) {
    return [`br $${restart.loop.top}`];
  }
  throw readError('wat', line, 'unsupported structured control instruction');
}

function lowerStructuredControl(body, slotNames) {
  const frames = [];
  const usedSlots = new Set(slotNames);
  const lines = expandLines(body, (line, index) => {
    const frame = frames.at(-1);
    if (line === 'if' || loopHeader.test(line) || blockHeader.test(line)) {
      return openWatControl(body, index, frames, slotNames, usedSlots);
    }
    if (line === 'else') {
      if (!frame?.otherwise || frame.hasElse) {
        throw readError('wat', line, 'unexpected else');
      }
      frame.hasElse = true;
      return [`br $${frame.done}`, `end ;; ${frame.otherwise}`];
    }
    if (line.startsWith('br_if ')) {
      return conditionalWatBranch(body, index, frame, frames.at(-2));
    }
    if (line.startsWith('br ')) {
      return unconditionalWatBranch(body, index, frames);
    }
    if (line === 'end') {
      return closeWatControl(frames.pop());
    }
    return lowerWatPredicate(line, body[index + 1], frame);
  });
  if (frames.length) {
    throw readError('wat', body.at(-1), 'unclosed structured control');
  }
  return lines;
}

function lowerWatPredicate(line, next, frame) {
  if (/^(?:block|br|end)\b/.test(line) || (frame && line === 'return')) {
    throw readError('wat', line, 'unsupported structured control instruction');
  }
  if (next === 'if' && invertedComparison.has(line)) {
    return [invertedComparison.get(line)];
  }
  if (line === 'i64.eqz' && (next === 'if' || next?.startsWith('br_if '))) {
    return ['i64.const 0', next === 'if' ? 'i64.ne' : 'i64.eq'];
  }
  return [line];
}

function watRealRules(backward, jumpTarget) {
  const operands = [
    'local.set $.real',
    'f64.reinterpret_i64',
    'local.get $.real',
    'f64.reinterpret_i64',
  ].map(exact);
  const realRelations = {
    eq: 'equal',
    ne: 'notEqual',
    lt: 'less',
    le: 'lessOrEqual',
    gt: 'greater',
    ge: 'greaterOrEqual',
  };
  const realComparisons = [true, false].flatMap((when) =>
    [true, false].flatMap((kept) => {
      const prefix = [
        ...operands,
        /^f64\.(eq|ne|lt|le|gt|ge)$/,
        ...(when ? [] : [exact('i32.eqz')]),
        ...(kept ? ['local.set $.cond', 'local.get $.cond'].map(exact) : []),
      ];
      return [
        [
          [...prefix, /^br_if \$(\S+)$/],
          (...matches) => [
            [
              'compare-real-jump',
              realRelations[matches[4][1]],
              matches.at(-1)[1],
              when,
            ],
          ],
        ],
        [
          [...prefix, exact('if'), ...backward, exact('end')],
          (...matches) => [
            [
              'compare-real-jump',
              realRelations[matches[4][1]],
              jumpTarget(matches.at(-4)[1]),
              when,
            ],
          ],
        ],
      ];
    })
  );
  return [
    ...realComparisons,
    [
      [/^f64\.const (\S+)$/, exact('i64.reinterpret_f64')],
      ([, value]) => [['push-real', Number(value)]],
    ],
    [
      [...['f64.convert_i64_s', 'i64.reinterpret_f64'].map(exact)],
      () => [['to-real']],
    ],
    [
      [...['f64.reinterpret_i64', 'f64.neg', 'i64.reinterpret_f64'].map(exact)],
      () => [['real-negate']],
    ],
    [
      [...operands, /^f64\.(add|sub|mul|div)$/, exact('i64.reinterpret_f64')],
      (...matches) => [['real-arithmetic', floatingArithmetic[matches[4][1]]]],
    ],
    [
      [
        ...operands,
        exact('call $real_remainder'),
        exact('i64.reinterpret_f64'),
      ],
      () => [['real-arithmetic', 'remainder']],
    ],
    [
      [...['f64.reinterpret_i64', 'call $print_real'].map(exact)],
      () => [['print-real']],
    ],
    [
      [
        ...['i64.add', 'i32.wrap_i64', 'f64.load', 'i64.reinterpret_f64'].map(
          exact
        ),
      ],
      () => [['load-real-element']],
    ],
    [
      [
        ...[
          'local.set $.value',
          'i64.add',
          'i32.wrap_i64',
          'local.get $.value',
          'f64.reinterpret_i64',
          'f64.store',
        ].map(exact),
      ],
      () => [['store-real-element']],
    ],
  ];
}

function watRules({ textAt, counts, io, builtins }, slotOf, labels, returns) {
  const jumpTarget = (number) => {
    const label = labels[Number(number) - 1];
    if (!label) {
      throw new Error(`Unknown jump target ${number}`);
    }
    return label;
  };
  const slot = (name) => {
    const index = slotOf(name);
    return index === undefined ? null : [['load', index]];
  };
  const backward = [
    /^i32\.const (\d+)$/,
    /^local\.set \$\.pc$/,
    /^br \$dispatch$/,
  ];
  const compareJumps = [false, true].flatMap((kept) => {
    const condition = kept
      ? [/^local\.set \$\.cond$/, /^local\.get \$\.cond$/]
      : [];
    return [
      [
        [relationPattern, ...condition, /^br_if \$(\S+)$/],
        (...matches) => [
          ['compare-jump', watRelations[matches[0][1]], matches.at(-1)[1]],
        ],
      ],
      [
        [relationPattern, ...condition, /^if$/, ...backward, /^end$/],
        (...matches) => [
          [
            'compare-jump',
            watRelations[matches[0][1]],
            jumpTarget(matches.at(-4)[1]),
          ],
        ],
      ],
    ];
  });
  return [
    ...watRealRules(backward, jumpTarget),
    [[/^;; ?(.*)$/], ([, text]) => [['comment', text]]],
    [
      [/^i64\.const -1$/, /^i64\.xor$/, /^i64\.const 1$/, /^i64\.add$/],
      () => [['negate']],
    ],
    [
      [/^i64\.const 8$/, /^i64\.sub$/, /^i32\.wrap_i64$/, /^i64\.load$/],
      () => [['array-length']],
    ],
    [[/^i64\.const 3$/, /^i64\.shl$/], () => [['element-index']]],
    [
      [/^i64\.add$/, /^i32\.wrap_i64$/, /^i64\.load$/],
      () => [['load-element']],
    ],
    [
      [
        /^local\.set \$\.value$/,
        /^i64\.add$/,
        /^i32\.wrap_i64$/,
        /^local\.get \$\.value$/,
        /^i64\.store$/,
      ],
      () => [['store-element']],
    ],
    [[/^local\.tee \$\.dup$/, /^local\.get \$\.dup$/], () => [['dup']]],
    [[/^i64\.const (-?\d+)$/], ([, value]) => [['push', integer(value)]]],
    [[/^local\.get \$(\S+)$/], ([, name]) => slot(name)],
    [
      [/^local\.set \$(\S+)$/],
      ([, name]) => {
        const index = slotOf(name);
        return index === undefined ? null : [['store', index]];
      },
    ],
    [[/^drop$/], () => [['pop']]],
    [
      [/^(i64\.(?:add|sub|mul|div_s|rem_s))$/],
      ([, operation]) => [['arithmetic', watArithmetic[operation]]],
    ],
    ...compareJumps,
    [[...backward], (...matches) => [['jump', jumpTarget(matches[0][1])]]],
    [[/^br \$(\S+)$/], ([, label]) => [['jump', label]]],
    [[/^end ;; (\S+)$/], ([, label]) => [['label', label]]],
    [[/^return$/], () => [[returns ? 'return' : 'return-nothing']]],
    [[/^call \$new_array$/], () => [['new-array']]],
    [
      [staticAddress, staticAddress, namedCall],
      (address, count, [, name]) => {
        switch (builtins.get(name)) {
          case 'text_value':
            return [['text-value', textAt(address, count)]];
          case 'print_text':
            return [['print-text', textAt(address, count)]];
          case 'print_error_text':
            return [['print-error-text', textAt(address, count)]];
          default:
            return null;
        }
      },
    ],
    [
      [namedCall],
      ([, name]) => {
        switch (builtins.get(name)) {
          case 'print_text_value':
            return [['print-text-value']];
          case 'print_integer':
            return [['print-integer']];
          case 'print_newline':
            return [['print-newline']];
          default:
            if (io.has(name)) {
              return [['host-io', io.get(name)]];
            }
            return counts.has(name) ? [['call', name, counts.get(name)]] : null;
        }
      },
    ],
  ];
}

function readWatFunction(match, comments, lines, module) {
  const [, name, parameterList, result] = match;
  const parameters = [...parameterList.matchAll(/\(param \$(\S+) i64\)/g)].map(
    (item) => item[1]
  );
  const locals = [];
  const metadata = readMachineTypes(lines);
  const declaredBody = metadata.lines.filter((line) => {
    const local = line.match(/^\(local \$(\S+) i64\)$/);
    if (local) {
      if (!local[1].startsWith('.')) {
        locals.push(local[1]);
      }
      return false;
    }
    return (
      line && !/^\(local \$\.pc i32\)$|^\(local \$\.cond i32\)$/.test(line)
    );
  });
  const body = stripWasmTextSignature(declaredBody, {
    parameterCount: parameters.length,
    ...metadata.types,
  });
  const slotNames = [...parameters, ...locals];
  const writtenFrame =
    name &&
    (body.some((line) => line.startsWith('br_table ')) ||
      (body.some((line) => line.startsWith('block $')) &&
        body.some((line) => line.startsWith('end ;; '))));
  const directControl = body.some(
    (line) =>
      line === 'if' ||
      line === 'else' ||
      line === 'end' ||
      loopHeader.test(line) ||
      blockHeader.test(line)
  );
  const { labels, lines: instructions } =
    writtenFrame || (name && !directControl)
      ? stripFrame(body)
      : {
          labels: [],
          lines: directControl ? lowerStructuredControl(body, slotNames) : body,
        };
  const slotOf = (slotName) => {
    const index = slotNames.indexOf(slotName);
    return index < 0 ? undefined : index;
  };
  const code = readInstructions(
    instructions,
    watRules(module, slotOf, labels, Boolean(result)),
    'wat'
  );
  // A result-valued body can leave its result on the stack at its closing end.
  if (
    result &&
    !writtenFrame &&
    !code.some(([operation]) => operation === 'return')
  ) {
    code.push(['return']);
  }
  return {
    name: name ?? 'main',
    parameterCount: parameters.length,
    slotNames,
    ...metadata.types,
    returns: Boolean(result),
    comments,
    code,
  };
}

function watModule(lines) {
  const textAt = watMemory(lines);
  const counts = new Map();
  const io = new Map();
  const names = new Set();
  function bind(name, line) {
    if (names.has(name)) {
      throw readError('wat', line, 'duplicate function binding');
    }
    names.add(name);
  }
  const builtins = new Map();
  for (const line of lines) {
    if (/^\(start\b/.test(line)) {
      throw readError('wat', line, 'start functions are unsupported');
    }
    const imported =
      /^\(import "env" "(\w+)" \(func \$([^\s)]+)(.*?)\)\)$/.exec(line);
    if (imported) {
      const [, external, internal, signature] = imported;
      bind(internal, line);
      const operation = hostFields.get(external);
      if (operation && signature === ` ${wasmIoSignature(operation)}`) {
        io.set(internal, operation);
      }
      if (builtinSignatures.get(external) === signature) {
        builtins.set(internal, external);
      }
    }
    const match = line.match(header);
    if (match?.[1]) {
      bind(match[1], line);
      counts.set(match[1], [...match[2].matchAll(/\(param /g)].length);
    }
  }
  return { textAt, counts, io, builtins };
}

export function readWat(source) {
  const lines = sourceLines(source);
  const { comments, rest } = leadingComments(lines, ';;', /^\(module$/);
  const module = watModule(rest);
  const moduleEnd = rest.findLastIndex(
    (line) => line && !line.startsWith(';;')
  );
  const items = [];
  let pending = [];
  for (let index = 0; index < rest.length; index += 1) {
    const line = rest[index];
    const match = line.match(header);
    if (line.startsWith(';;')) {
      pushComment(pending, line.replace(/^;; ?/, ''), linesOrigin(rest, index));
    } else if (match && !['new_array', 'real_remainder'].includes(match[1])) {
      const end = rest.indexOf(')', index);
      if (end < 0 || end >= moduleEnd || rest[moduleEnd] !== ')') {
        throw readError('wat', line, 'the function or module is not closed');
      }
      items.push(
        readWatFunction(match, pending, rest.slice(index + 1, end), module)
      );
      pending = [];
      index = end;
    } else if (line) {
      pending = [];
    }
  }
  if (!items.some((item) => item.name === 'main')) {
    throw readError('wat', '', 'no main function');
  }
  return program(comments, items);
}
