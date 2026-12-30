// Dart's socket API and Isolate.run publish results as futures. Mark only
// affected callers async, including helpers that forward the result.
import { tokenize } from './lexer.js';

const services = [
  'threadJoin',
  'tcpListen',
  'tcpConnect',
  'tcpAccept',
  'tcpSend',
  'tcpReceive',
  'tcpClose',
];

function edits(source, changes) {
  let start = 0;
  let result = '';
  for (const [from, to, text] of changes) {
    result += source.slice(start, from) + text;
    start = to;
  }
  return result + source.slice(start);
}

// The emitter puts a top-level signature on one unindented line.
const signature = /^([^\s]+) (\w+)\(.*\) \{$/u;
function calls(source, syntax) {
  const tokens = tokenize(source, syntax);
  const lines = source.split('\n');
  const headings = [];
  const uses = [];
  const positions = [0];
  for (const line of lines) {
    positions.push(positions.at(-1) + line.length + 1);
  }
  for (const [i, token] of tokens.entries()) {
    if (token.type !== 'name' || tokens[i + 1]?.value !== '(') {
      continue;
    }
    const index = token.line - 1;
    const line = lines[index];
    const head = signature.exec(line);
    if (head && head[2] === token.value) {
      headings.push({
        name: token.value,
        start: positions[index],
        end: positions[index] + line.length,
        type: head[1],
      });
    } else {
      uses.push({
        name: token.value,
        start: token.span[0],
        caller: headings.at(-1)?.name,
      });
    }
  }
  return { headings, uses };
}

function affected(uses) {
  const names = new Set(services);
  const callers = new Map();
  for (const { name, caller } of uses) {
    if (!caller) {
      continue;
    }
    if (!callers.has(name)) {
      callers.set(name, []);
    }
    callers.get(name).push(caller);
  }
  for (const name of names) {
    for (const caller of callers.get(name) ?? []) {
      names.add(caller);
    }
  }
  return names;
}

export function writeDartAsync(source, syntax) {
  if (
    syntax.id !== 'dart' ||
    !source.includes('common_library.dart') ||
    !services.some((name) => source.includes(`${name}(`))
  ) {
    return source;
  }
  const { headings, uses } = calls(source, syntax);
  const names = affected(uses);
  const changes = [];
  for (const { name, start, end, type } of headings) {
    if (names.has(name)) {
      changes.push(
        [start, start + type.length, `Future<${type}>`],
        [end - 1, end - 1, 'async ']
      );
    }
  }
  for (const { name, start } of uses) {
    if (names.has(name)) {
      changes.push([start, start, 'await ']);
    }
  }
  return edits(
    source,
    changes.sort(([left], [right]) => left - right)
  );
}

// Invert only the checked generated protocol. A missing await changes
// scheduling and must never be interpreted as a synchronous operation.
export function readDartAsync(source, syntax) {
  if (
    syntax.id !== 'dart' ||
    !source.includes('common_library.dart') ||
    !source.includes(' async {')
  ) {
    return source;
  }
  const changes = [];
  for (const token of tokenize(source, syntax)) {
    if (token.type !== 'name') {
      continue;
    }
    const [start, end] = token.span;
    if (token.value === 'Future' && source[end] === '<') {
      const close = source.indexOf('> ', end);
      if (close > 0) {
        changes.push([start, close + 1, source.slice(end + 1, close)]);
      }
    } else if (['async', 'await'].includes(token.value)) {
      changes.push([start, end + 1, '']);
    }
  }
  const plain = edits(source, changes);
  return writeDartAsync(plain, syntax) === source ? plain : source;
}
