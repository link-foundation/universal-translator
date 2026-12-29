import { readLocalItem } from '../rattle-contracts.js';
import { matchesValue } from '../rust-power-parser.js';
import { outerAttributes, rattleMacroCalls } from '../rattle-macros.js';
import {
  closureParameters,
  readPattern,
  typeAnnotation,
} from '../rattle-types.js';
import { nameCounters } from './kova-counters.js';
import { isPathBinding } from '../runtime-operations.js';
import { elixirCallback, elixirInvocation } from './elixir-callbacks.js';
import { taskTokens } from './kova-workers.js';
import { handleTokens } from './scalar-handles.js';
import { collectionOperations } from '../../meta/collections.js';
import { readCollectionName } from '../collection-writer.js';
import { borrowedValues } from './scalar-borrows.js';
import { name, node, walk } from '../../meta/tree.js';
import { attemptedMethod, capabilityTokens } from './scalar-io.js';
import { earlyReturns, lowerState } from './elixir-state.js';
// Adapt surface tokens, keeping the original stream and byte spans for the
// CST. Generated punctuation belongs to the source construct it delimits.
import { inheritOrigin } from '../../translation/source-origins.js';
import { SyntaxError } from '../lexer.js';

const token = (at, value, type = 'symbol') => ({ ...at, type, value });
const word = (at, value) => token(at, value, 'name');
const isCode = ({ type }) => ['symbol', 'name'].includes(type);
const matches = (tokens, start, ...values) =>
  values.every(
    (value, i) =>
      tokens[start + i] &&
      isCode(tokens[start + i]) &&
      tokens[start + i].value === value
  );

function closing(tokens, start, left = '(', right = ')') {
  let depth = 0;
  for (let i = start; i < tokens.length; i += 1) {
    if (matches(tokens, i, left)) {
      depth += 1;
    }
    if (matches(tokens, i, right) && --depth === 0) {
      return i;
    }
  }
  throw new SyntaxError(`Expected "${right}"`, tokens[start]?.line);
}

function agdaOperator(t) {
  const operators = { '<ᵇ': '<', '≤ᵇ': '<=', '≡ᵇ': '==', '∧': '&&', '∨': '||' };
  return Object.hasOwn(operators, t.value) ? token(t, operators[t.value]) : t;
}

function checkNesting(depth, tokens, construct) {
  if (depth > 64) {
    throw new SyntaxError(`Too many nested ${construct}`, tokens[0]?.line ?? 1);
  }
}

function agdaExpression(tokens, arities, depth = 0) {
  checkNesting(depth, tokens, 'applications');
  const out = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (!isCode(t)) {
      out.push(t);
      continue;
    }
    const arity = arities.get(t.value);
    if (arity === undefined) {
      out.push(agdaOperator(t));
      continue;
    }
    if (!['show', 'showBool'].includes(t.value)) {
      out.push(t);
    }
    out.push(token(t, '('));
    for (let n = 0; n < arity; n += 1) {
      i += 1;
      if (!tokens[i]) {
        throw new SyntaxError('Missing application argument', t.line);
      }
      if (n) {
        out.push(token(tokens[i], ','));
      }
      if (matches(tokens, i, '(')) {
        const end = closing(tokens, i);
        out.push(
          ...agdaExpression(tokens.slice(i + 1, end), arities, depth + 1)
        );
        i = end;
      } else if (isCode(tokens[i]) && arities.has(tokens[i].value)) {
        out.push(...agdaExpression(tokens.slice(i), arities, depth + 1));
        i = tokens.length;
      } else {
        out.push(tokens[i]);
      }
    }
    out.push(token(tokens[Math.min(i, tokens.length - 1)], ')'));
  }
  return out;
}

// Preserve grouping around an application while exposing the control
// boundaries to the existing block parser.
function agdaAction(line, arities, depth = 0) {
  checkNesting(depth, line, 'actions');
  if (matches(line, 0, 'flip', 'visit')) {
    line = line.slice(1);
  }
  const action = (start, end) =>
    agdaAction(line.slice(start, end), arities, depth + 1);
  const head = line[0];
  const expression = (start, end) =>
    agdaExpression(line.slice(start, end), arities);
  if (matches(line, 0, 'if', '(')) {
    const test = closing(line, 1);
    if (matches(line, test + 1, 'then', '(')) {
      const yes = closing(line, test + 2);
      if (
        matches(line, yes + 1, 'else', '(') &&
        closing(line, yes + 2) === line.length - 1
      ) {
        return [
          head,
          ...expression(1, test + 1),
          token(line[test + 1], '{'),
          ...action(test + 3, yes),
          token(line[yes], '}'),
          line[yes + 1],
          ...(matches(line, yes + 3, 'if', '(')
            ? action(yes + 3, -1)
            : [
                token(line[yes + 2], '{'),
                ...action(yes + 3, -1),
                token(line.at(-1), '}'),
              ]),
        ];
      }
    }
  }
  if (matches(line, 0, 'visit', '(', 'drop', '(')) {
    const start = closing(line, 3);
    if (matches(line, start + 1, '(', 'upTo', '(')) {
      const end = closing(line, start + 3);
      if (
        matches(line, end + 1, ')', ')', '(', 'λ') &&
        matches(line, end + 6, '→') &&
        closing(line, end + 3) === line.length - 1
      ) {
        return [
          word(head, 'for'),
          line[end + 5],
          word(line[2], 'in'),
          ...expression(3, start + 1),
          token(line[start + 2], '..<'),
          ...expression(start + 3, end + 1),
          token(line[end + 6], '{'),
          ...action(end + 7, -1),
          token(line.at(-1), '}'),
        ];
      }
    }
  }
  return agdaExpression(line, arities);
}

function agdaMainStart(line) {
  if (line.length === 7 && matches(line, 2, 'run', '(', 'return', 'tt', ')')) {
    return line.length;
  }
  const start = matches(line, 2, 'run') ? 3 : 2;
  return matches(line, start, 'do') ? start + 1 : start;
}

function agda(tokens) {
  const bindings = new Set();
  const out = [];
  const arities = new Map([
    ['show', 1],
    ['showBool', 1],
    ['putStrLn', 1],
    ['putStr', 1],
  ]);
  let line = [];
  for (const t of tokens) {
    if (
      t.type === 'comment' &&
      t.value.trim() === '# OPTIONS --guardedness #'
    ) {
      continue;
    }
    if (!['newline', 'end', 'comment'].includes(t.type)) {
      line.push(t);
      continue;
    }
    const [head] = line;
    const eq = line.findIndex((x) => isCode(x) && x.value === '=');
    if (
      head &&
      !['module', 'open', 'import'].includes(head.value) &&
      !matches(line, 1, ':')
    ) {
      if (head.value === 'main' && eq === 1) {
        out.push(...agdaAction(line.slice(agdaMainStart(line)), arities));
      } else if (eq > 0) {
        if (head.value === 'let' && eq === 2) {
          // A second let shadows the previous value in Agda's main do block.
          if (!bindings.has(line[1].value)) {
            bindings.add(line[1].value);
            out.push(head);
          }
          out.push(line[1], line[2], ...agdaExpression(line.slice(3), arities));
          line = [];
          out.push(t);
          continue;
        }
        const args = line.slice(1, eq);
        arities.set(head.value, args.length);
        out.push(word(head, 'fn'), head, token(head, '('));
        args.forEach((arg, i) => {
          if (i) {
            out.push(token(arg, ','));
          }
          out.push(arg);
        });
        const op = line[eq];
        out.push(
          token(op, ')'),
          token(op, '{'),
          word(op, 'return'),
          ...agdaExpression(line.slice(eq + 1), arities),
          token(line.at(-1), '}')
        );
      } else {
        out.push(...agdaAction(line, arities));
      }
    }
    line = [];
    out.push(t);
  }
  return out;
}

// Drop only redundant literal annotations. A conversion such as i64(1.5)
// changes the value and must remain visible to the parser.
function kovaLiteral(tokens, i) {
  if (!matches(tokens, i, 'i64', '(') && !matches(tokens, i, 'f64', '(')) {
    return null;
  }
  if (matches(tokens, i - 1, '.') || matches(tokens, i - 1, '::')) {
    return null;
  }
  const n = matches(tokens, i + 2, '-') ? i + 3 : i + 2;
  const number = tokens[n];
  return number?.type === 'number' &&
    matches(tokens, n + 1, ')') &&
    (tokens[i].value === 'f64') === /[.eE]/u.test(number.value)
    ? n
    : null;
}

// An interpolation has its own token stream without the enclosing function
// declarations. Remove explicit propagation, I/O arguments and type hints.
function interpolationCalls(tokens, id) {
  const skip = new Set();
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const n = id === 'kova' ? kovaLiteral(tokens, i) : null;
    if (n !== null) {
      out.push(...tokens.slice(i + 2, n + 1));
      i = n + 1;
      continue;
    }
    if (id === 'blood' && matches(tokens, i - 1, ')', '?')) {
      continue;
    }
    if (id === 'kova' && matches(tokens, i, 'try')) {
      const method = attemptedMethod(tokens, i + 1, matches, closing);
      if (tokens[method]?.type === 'name' && matches(tokens, method + 1, '(')) {
        const end = closing(tokens, method + 1);
        if (matches(tokens, method + 2, 'io')) {
          skip.add(method + 2);
          if (matches(tokens, method + 3, ',')) {
            skip.add(method + 3);
          }
          continue;
        }
        if (matches(tokens, end - 2, ',', 'io')) {
          skip.add(end - 2);
          skip.add(end - 1);
          continue;
        }
      }
    }
    if (skip.has(i)) {
      continue;
    }
    out.push(tokens[i]);
  }
  return out;
}
function crystalTokens(tokens) {
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    // The size conversion widens the nonnegative Int32 result exactly.
    if (matches(tokens, i - 2, '.', 'size', '.', 'to_i64')) {
      i += 1;
      continue;
    }
    if (
      ['Int8', 'Int16', 'Int32', 'Int64'].includes(t.value) &&
      matches(tokens, i - 1, ':')
    ) {
      out.push(word(t, 'int'));
    } else {
      out.push(t);
    }
  }
  return out;
}
function surfaceTokens(tokens, id, inner) {
  if (id === 'rattle') {
    return rattleMacroCalls(tokens);
  }
  if (inner && ['blood', 'kova'].includes(id)) {
    tokens = interpolationCalls(tokens, id);
  }
  if (id === 'agda') {
    return agda(tokens);
  }
  if (id === 'elixir') {
    return elixir(elixirArithmetic(lowerState(earlyReturns(tokens, closing))));
  }
  if (id === 'crystal') {
    return crystalTokens(tokens);
  }
  return ['blood', 'kova'].includes(id) ? nativeTokens(tokens, id) : tokens;
}
function elixirRange(tokens, i, out) {
  if (!matches(tokens, i, '..', '(')) {
    return undefined;
  }
  const end = closing(tokens, i + 1);
  const one = (j) => tokens[j]?.type === 'number' && tokens[j].value === '1';
  if (
    matches(tokens, end - 2, '-') &&
    one(end - 1) &&
    matches(tokens, end + 1, '//') &&
    one(end + 2) &&
    matches(tokens, end + 3, 'do')
  ) {
    out.push(
      token(tokens[i], '..<'),
      ...tokens.slice(i + 1, end - 2),
      tokens[end]
    );
    return end + 2;
  }
  return undefined;
}

function elixirArithmetic(tokens) {
  const commas = new Map();
  const stops = new Set();
  const out = [];

  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    const at = (...v) => matches(tokens, i, ...v);
    if (
      (at('div', '(') || at('rem', '(')) &&
      !matches(tokens, i - 1, 'def') &&
      !matches(tokens, i - 1, '.')
    ) {
      const end = closing(tokens, i + 1);
      let comma = i + 2;
      while (comma < end && !matches(tokens, comma, ',')) {
        if (matches(tokens, comma, '(')) {
          comma = closing(tokens, comma);
        }
        comma++;
      }
      if (comma < end) {
        out.push(token(t, '('));
        commas.set(comma, t.value === 'div' ? '//' : '%');
        stops.add(end);
        continue;
      }
    }
    if (commas.has(i)) {
      out.push(token(t, ')'), token(t, commas.get(i)), token(t, '('));
      continue;
    }
    if (stops.has(i)) {
      out.push(t, token(t, ')'));
      continue;
    }
    out.push(t);
  }
  return out;
}

function isElixirOutput(tokens, i) {
  return (
    matches(tokens, i, 'IO', '.') &&
    ['puts', 'write'].includes(tokens[i + 2]?.value)
  );
}
function elixir(tokens) {
  const out = [];
  const after = [];
  let moduleName;
  let moduleEnd;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const at = (...v) => matches(tokens, i, ...v);
    const last = elixirRange(tokens, i, out);
    if (last !== undefined) {
      i = last;
      continue;
    }

    if (at('Regex', '.', 'match', '?', '(')) {
      out.push(word(t, 'Regex.match?'));
      i += 3;
      continue;
    }
    if (at('defmodule') && matches(tokens, i + 2, 'do')) {
      moduleName = tokens[i + 1].value;
      moduleEnd = tokens.findLastIndex((x) => isCode(x) && x.value === 'end');
      i += 2;
      continue;
    }
    if (i === moduleEnd) {
      continue;
    }
    if (at(moduleName, '.')) {
      i += 1;
      continue;
    }
    if (at('IO', '.', 'write', '(', ':', 'stderr', ',')) {
      out.push(word(t, 'IO.write'), tokens[i + 3], word(t, ':stderr'));
      i += 5;
      continue;
    }
    if (isElixirOutput(tokens, i)) {
      const call = `IO.${tokens[i + 2].value}`;
      out.push(word(t, call));
      i += 2;
      if (!matches(tokens, i + 1, '(')) {
        out.push(token(t, '('));
        after.push(')');
      }
      continue;
    }
    if (at(',', 'do', ':')) {
      out.push(word(t, 'do'), token(t, ';'));
      after.push('end');
      i += 2;
      continue;
    }
    if (['newline', 'end', 'comment'].includes(t.type)) {
      for (const value of after.reverse()) {
        out.push(token(out.at(-1), value, value === 'end' ? 'name' : 'symbol'));
      }
      after.length = 0;
    }
    out.push(t);
  }
  return out;
}
function nativeTokens(tokens, id) {
  if (id === 'kova') {
    tokens = taskTokens(tokens, matches);
  }
  tokens = capabilityTokens(
    handleTokens(tokens, id, matches, word),
    id,
    matches,
    closing
  );
  const out = [];
  const skip = new Set();
  for (let i = 0; i < tokens.length; i += 1) {
    if (skip.has(i)) {
      continue;
    }
    const at = (...v) => matches(tokens, i, ...v);
    if (matches(tokens, i - 1, ']', '.', 'clone', '(', ')')) {
      i += 3;
      continue;
    }

    if (
      (id === 'blood' && at('namespace')) ||
      (id === 'kova' && at('import') && !at('import', 'std', '::', 'math'))
    ) {
      while (tokens[i + 1] && isCode(tokens[i + 1])) {
        i += 1;
      }
      continue;
    }
    if (borrowToken(tokens, i, out)) {
      continue;
    }
    i =
      id === 'blood' ? blood(tokens, i, out, skip) : kova(tokens, i, out, skip);
  }
  return out;
}
function borrowToken(tokens, i, out) {
  const at = (...v) => matches(tokens, i, ...v);
  const previous = tokens[i - 1]?.value;
  if (at('mut') && ['(', ',', ':'].includes(previous)) {
    return true;
  }
  if (at('UtCollection') && [':', 'mut', '->', ')'].includes(previous)) {
    out.push(word(tokens[i], 'i64'));
    return true;
  }
  if (at('pub', 'fn')) {
    return true;
  }
  return false;
}
function bloodArray(tokens, i, out, skip) {
  const at = (...v) => matches(tokens, i, ...v);
  if (at('.', 'len', '(', ')', '.', 'to_i64', '(', ')')) {
    out.push(...tokens.slice(i, i + 4));
    return i + 7;
  }
  if (at('Vec', '.', 'filled', '(', '(')) {
    const end = closing(tokens, i + 4);
    if (matches(tokens, end + 1, '.', 'to_u64', '(', ')', ',')) {
      for (let j = 1; j <= 4; j++) {
        skip.add(end + j);
      }
    }
  }
  if (at('[', '(')) {
    const end = closing(tokens, i + 1);
    if (matches(tokens, end + 1, '.', 'to_u64', '(', ')', ']')) {
      for (let j = 1; j <= 4; j++) {
        skip.add(end + j);
      }
    }
  }
  return undefined;
}
function bloodRuntime(tokens, i, skip) {
  const t = tokens[i];
  if (
    (isPathBinding(t.value) ||
      /^ut_(?:process_arguments|read_byte|write_byte|read_character|read_line|read_file(?:_lines|_bytes)?|write_file(?:_bytes)?|random_below|thread_start|tcp_(?:listen|connect|accept|send|receive|local_port|close))[0-9]*$/u.test(
        t.value
      )) &&
    matches(tokens, i + 1, '(')
  ) {
    const after = closing(tokens, i + 1) + 1;
    if (matches(tokens, after, '?')) {
      skip.add(after);
    }
  }
}
function blood(tokens, i, out, skip) {
  const t = tokens[i];
  const at = (...v) => matches(tokens, i, ...v);
  const array = bloodArray(tokens, i, out, skip);
  if (array !== undefined) {
    return array;
  }
  bloodRuntime(tokens, i, skip);
  if (at('std', '.', 'sys', '.', 'Process', '.', 'exit', '(')) {
    out.push(word(t, 'std.sys.Process.exit'));
    return i + 6;
  }
  if (at('fails', '{') || at('provide', '{') || at('needs', '{')) {
    const end = closing(tokens, i + 1, '{', '}');
    if (at('provide') && matches(tokens, end + 1, '{')) {
      skip.add(closing(tokens, end + 1, '{', '}'));
      i = end + 1;
    } else {
      i = end;
    }
    return i;
  }
  if (
    at('std', '.', 'sys', '.', 'Stdio', '.') &&
    ['write_out', 'write_err_bytes'].includes(tokens[i + 6]?.value) &&
    matches(tokens, i + 7, '(')
  ) {
    out.push(word(t, `std.sys.Stdio.${tokens[i + 6].value}`));
    const end = closing(tokens, i + 7);
    if (matches(tokens, end + 1, '?')) {
      skip.add(end + 1);
    }
    i += 6;
    return i;
  }

  out.push(t);
  return i;
}
const listElements = ['i64', 'f64', 'String'];
function listOperation(tokens, i, out, skip) {
  const t = tokens[i];
  const at = (...v) => matches(tokens, i, ...v);

  const element = tokens[i + 2]?.value;
  if (at('List') && !listElements.includes(element)) {
    return undefined;
  }
  if (
    at('i64', '(') &&
    tokens[i + 2]?.type === 'name' &&
    matches(tokens, i + 3, '.', 'len', '(', ')', ')')
  ) {
    out.push(...tokens.slice(i + 2, i + 7));
    return i + 7;
  }
  if (at('List', '<', element, '>', '.', 'new', '(', ')')) {
    out.push(token(t, '['), token(tokens[i + 7], ']'));
    return i + 7;
  }
  if (at('List', '<', element, '>', '.', 'from', '(', '[')) {
    const end = closing(tokens, i + 7, '[', ']');
    if (matches(tokens, end + 1, ')')) {
      skip.add(end + 1);
      return i + 6;
    }
  }
  if (at('List', '<', element, '>', '.', 'filled', '(', 'usize', '(')) {
    out.push(t, ...tokens.slice(i + 4, i + 7));
    return i + 7;
  }
  if (
    at('[', 'usize', '(') &&
    matches(tokens, closing(tokens, i + 2) + 1, ']')
  ) {
    out.push(t);
    return i + 1;
  }
  return undefined;
}
function kovaMain(tokens, i, out) {
  const end = closing(tokens, i + 2);
  out.push(tokens[i], tokens[i + 1], tokens[i + 2], tokens[end]);
  const result = end + (matches(tokens, end + 1, 'u8') ? 1 : 0);
  const fails =
    matches(tokens, result + 1, '!', 'std', '::', 'IoError') ||
    matches(tokens, result + 1, 'u8!', 'std', '::', 'IoError');
  i = result + (fails ? 4 : 0);
  if (
    matches(tokens, i + 1, '{') &&
    tokens[i + 2]?.type === 'newline' &&
    matches(tokens, i + 3, 'let', 'ut_args', '=', 'args')
  ) {
    out.push(tokens[i + 1]);
    return i + 6;
  }
  return i;
}
function takesTrailingIo(binding) {
  return isPathBinding(binding) || /^ut_random_below[0-9]*$/u.test(binding);
}

function kovaIo(tokens, i, out, skip) {
  const t = tokens[i];
  const at = (...v) => matches(tokens, i, ...v);

  if (at('fn', 'main', '(')) {
    return kovaMain(tokens, i, out);
  }
  if (
    at('try') &&
    takesTrailingIo(tokens[i + 1]?.value) &&
    matches(tokens, i + 2, '(')
  ) {
    const end = closing(tokens, i + 2);
    if (matches(tokens, end - 2, ',', 'io')) {
      skip.add(end - 2);
      skip.add(end - 1);
      return i;
    }
  }
  if (
    /^ut_process_arguments[0-9]*$/u.test(t.value) &&
    matches(tokens, i + 1, '(', 'ut_args', ',')
  ) {
    out.push(t, tokens[i + 1]);
    return i + 3;
  }
  if (
    at('try') &&
    /^ut_(?:read_byte|write_byte|read_character|read_line|read_file(?:_lines|_bytes)?|write_file(?:_bytes)?|random_below|thread_start|tcp_(?:listen|connect|accept|send|receive|local_port|close))[0-9]*$/u.test(
      tokens[i + 1]?.value
    ) &&
    matches(tokens, i + 2, '(', 'io')
  ) {
    out.push(tokens[i + 1], tokens[i + 2]);
    return matches(tokens, i + 4, ',') ? i + 4 : i + 3;
  }
  return undefined;
}
// Keep the receiver operator on the name until all declarations and
// interpolations have been read. The shared parser sees positional parameters.
function attachedSignature(tokens, i, out) {
  const mutable = matches(tokens, i + 4, 'mut');
  const type = i + (mutable ? 5 : 4);
  const op = mutable ? '->' : '.';
  const method = tokens[type + 3];
  if (
    tokens[i + 2]?.type !== 'name' ||
    !matches(tokens, i + 3, ':') ||
    !matches(tokens, type, 'UtCollection', ')', op) ||
    method?.type !== 'name' ||
    !matches(tokens, type + 4, '(')
  ) {
    throw new SyntaxError(
      'Expected a Kova collection receiver',
      tokens[i].line
    );
  }
  out.push(
    tokens[i],
    word(method, op + method.value),
    tokens[type + 4],
    tokens[i + 2],
    tokens[i + 3],
    word(tokens[type], 'i64')
  );
  if (!matches(tokens, type + 5, ')')) {
    out.push(token(tokens[type + 1], ','));
  }
  return type + 4;
}

function collectionOperator(method) {
  const spelling = /^ut_collection[0-9]*_(.+)$/u.exec(method)?.[1];
  if (spelling) {
    const key = readCollectionName(
      'kova',
      method,
      spelling.replaceAll('_', '-'),
      true
    );
    const access = collectionOperations.get(key)?.access;
    if (access) {
      return access === 'write' ? '->' : '.';
    }
  }
}

function builtinReceiver(item, member, dot, appends, line) {
  if (member === '->append' && dot && item.arguments.length === 1) {
    appends.add(item);
  } else if (member === '->push') {
    item.callee = `${item.callee.slice(0, dot)}.push`;
  } else if (member.startsWith('->')) {
    throw new SyntaxError(`Invalid receiver for ${member.slice(2)}`, line);
  }
}

function attachedCalls(program, line) {
  const methods = new Map();
  for (const item of program.items) {
    if (
      item.kind === 'Function' &&
      (item.name.startsWith('.') || item.name.startsWith('->'))
    ) {
      const op = item.name.startsWith('.') ? '.' : '->';
      item.name = item.name.slice(op.length);
      methods.set(item.name, op);
    }
  }
  // Calls are visited before their enclosing statements. Only a standalone
  // append can be represented by an assignment.
  const appends = new Set();
  walk(program, (item) => {
    if (item.kind === 'Evaluate' && appends.delete(item.expression)) {
      const call = item.expression;
      const receiver = call.callee.slice(0, -'.->append'.length);
      delete item.expression;
      Object.assign(item, {
        kind: 'Assignment',
        name: receiver,
        operator: '=',
        value: inheritOrigin(
          node('Interpolation', { parts: [name(receiver), ...call.arguments] }),
          call
        ),
      });
      return;
    }
    if (item.kind !== 'Call' || !item.callee.includes('.')) {
      return;
    }
    // For a computed receiver, postfixCall already prepended the expression.
    const dot = item.callee.lastIndexOf('.');
    const member = item.callee.slice(dot + 1);
    const mutable = member.startsWith('->');
    const method = mutable ? member.slice(2) : member;
    const op = methods.get(method) ?? collectionOperator(method);
    if (!op) {
      builtinReceiver(item, member, dot, appends, line);
      return;
    }
    if (op !== (mutable ? '->' : '.') || (mutable && !dot)) {
      throw new SyntaxError(`Invalid receiver for ${method}`, line);
    }
    if (dot) {
      item.arguments.unshift(name(item.callee.slice(0, dot)));
    }
    item.callee = method;
  });
  if (appends.size) {
    throw new SyntaxError('Expected a standalone append statement', line);
  }
}

function attachedTokens(tokens, i, out) {
  if (matches(tokens, i, 'fn', '(')) {
    return attachedSignature(tokens, i, out);
  }
  if (
    matches(tokens, i, '->') &&
    tokens[i + 1]?.type === 'name' &&
    matches(tokens, i + 2, '(')
  ) {
    out.push(
      token(tokens[i], '.'),
      word(tokens[i + 1], `->${tokens[i + 1].value}`)
    );
    return i + 1;
  }
}

function kovaOperation(tokens, i, out, skip) {
  // The same hints appear in range bounds and ordinary arithmetic.
  const n = kovaLiteral(tokens, i);
  if (n !== null) {
    out.push(...tokens.slice(i + 2, n + 1));
    return n + 1;
  }
  return (
    attachedTokens(tokens, i, out) ??
    kovaIo(tokens, i, out, skip) ??
    listOperation(tokens, i, out, skip)
  );
}

function kova(tokens, i, out, skip) {
  const t = tokens[i];
  const at = (...v) => matches(tokens, i, ...v);
  const next = kovaOperation(tokens, i, out, skip);
  if (next !== undefined) {
    return next;
  }
  if (at('stderr', '::', 'print', '(')) {
    const end = closing(tokens, i + 3);
    if (matches(tokens, end - 2, ',', 'io')) {
      out.push(word(t, 'stderr::print'));
      skip.add(end - 2);
      skip.add(end - 1);
      return i + 2;
    }
  }
  if (at('try', 'stdout', '::', 'print', '(')) {
    const end = closing(tokens, i + 4);
    out.push(word(t, 'stdout::print'));
    if (matches(tokens, end - 2, ',') && tokens[end - 1]?.type === 'name') {
      skip.add(end - 2);
      skip.add(end - 1);
    }
    i += 3;
    return i;
  }
  if (
    at(')') &&
    tokens[i + 1]?.type === 'name' &&
    (matches(tokens, i + 2, '{') ||
      listElements.some((element) => at(')', 'List', '<', element, '>', '{')))
  ) {
    out.push(t, token(t, '->'));
    return i;
  }

  out.push(t);
  return i;
}
// Rattle's use trees may span lines and nest groups. Retain them in
// Program.imports, separately from ghost imports in the proof language.
function usePath(parser, depth = 0) {
  if (depth > 64) {
    throw new SyntaxError('Import group nesting too deep', parser.peek().line);
  }
  parser.skipNewlines();
  let path = parser.accept('::') ? '::' : '';
  for (;;) {
    parser.skipNewlines();
    if (parser.accept('*')) {
      return `${path}*`;
    }
    if (parser.accept('{')) {
      const members = [];
      parser.skipNewlines();
      while (!parser.is('}')) {
        members.push(usePath(parser, depth + 1));
        parser.skipNewlines();
        if (!parser.accept(',')) {
          break;
        }
        parser.skipNewlines();
      }
      parser.expect('}');
      return `${path}{${members.join(', ')}}`;
    }
    path += parser.expectName();
    parser.skipNewlines();
    if (!parser.accept('::')) {
      if (parser.accept('as')) {
        parser.skipNewlines();
        path += ` as ${parser.expectName()}`;
      }
      return path;
    }
    path += '::';
  }
}

export const scalarReader = (Base) =>
  class ScalarParser extends Base {
    constructor(tokens, syntax) {
      super(
        surfaceTokens(tokens, syntax.id, syntax.variableSigil === '$'),
        syntax
      );
    }
    recordFields(path) {
      return recordFields(this, path);
    }
    items(done) {
      const items = super.items(done);
      return this.syntax.id === 'kova' ? nameCounters(this, items) : items;
    }
    item() {
      const offset = this.is('pub') ? 1 : 0;
      if (
        this.syntax.id !== 'rattle' ||
        !(this.is('use', offset) || this.is('mod', offset))
      ) {
        return super.item();
      }
      const prefix = this.accept('pub') ? 'pub ' : '';
      const module = this.accept('mod');
      if (!module) {
        this.expect('use');
      }
      this.skipNewlines();
      const text = module
        ? `${prefix}mod ${this.expectName()}`
        : `${prefix}use ${usePath(this)}`;
      this.skipNewlines();
      this.expect(';');
      return node('Import', { text });
    }
    statement() {
      if (this.syntax.preserveBorrows) {
        const attributes = outerAttributes(this);
        if (attributes) {
          const value = this.statement();
          retainYield(this, value, this.position - 1);
          return node('RattleAttributed', { attributes, value });
        }
        if (this.peek().type === 'localItem') {
          return readLocalItem(this.next().value);
        }
        const loop = nativeLoop(this);
        if (loop) {
          return loop;
        }
      }
      if (this.syntax.preserveBorrows && patternAssignment(this)) {
        const pattern = readPattern(this);
        this.expect('=');
        const value = this.expression();
        this.expect(';');
        return node('RattlePatternStore', { pattern, value });
      }
      if (this.syntax.preserveBorrows && patternDeclaration(this)) {
        return readBinding(this);
      }
      // A tail fn expression would otherwise be read as a command call.
      if (this.syntax.id === 'elixir' && this.is('fn')) {
        const expression = this.expression();
        this.endStatement();
        return node('Evaluate', { expression });
      }
      return super.statement();
    }
    primary() {
      if (letCondition(this)) {
        this.next();
        const pattern = readPattern(this);
        this.expect('=');
        // Leave && to the condition so the binding scopes the next test.
        return node('RattleLet', { pattern, value: this.binary(2) });
      }
      if (this.syntax.preserveBorrows) {
        const qualifier = blockQualifier(this);
        if (qualifier) {
          return node('RattleBlock', { ...qualifier, body: valueBranch(this) });
        }
        if (recordStart(this)) {
          return recordValue(this);
        }
        if (this.is('match') || this.is('matches!')) {
          return this.next().value === 'match'
            ? matchValue(this)
            : matchesValue(this);
        }
        if (this.accept('if')) {
          return ifValue(this);
        }
        if (['move', '||', '|'].some((word) => this.is(word))) {
          return readClosure(this);
        }
      }
      if (this.syntax.id === 'elixir') {
        return elixirCallback(this) ?? super.primary();
      }
      return super.primary();
    }
    postfix() {
      const target = super.postfix();
      return this.syntax.id === 'elixir'
        ? elixirInvocation(this, target)
        : target;
    }
    program() {
      const program = super.program();
      if (this.syntax.id === 'kova') {
        attachedCalls(program, this.peek().line);
        const imported = (item) =>
          item.kind === 'Import' && item.text === 'import std::math';
        if (!program.items.some(imported)) {
          walk(program, (item) => {
            if (item.kind === 'Call' && item.callee === 'math::pow') {
              throw new SyntaxError(
                'Expected import std::math for math::pow',
                this.peek().line
              );
            }
          });
        }
        program.items = program.items.filter((item) => !imported(item));
      }
      return program;
    }
    functionDefinition() {
      const method = super.functionDefinition();
      if (
        (method.name !== 'main' || this.syntax.id === 'rattle') &&
        (this.syntax.id === 'elixir' || method.returnType) &&
        ['blood', 'elixir', 'rattle'].includes(this.syntax.id)
      ) {
        let procedure = false;
        walk(method.body, (item) => {
          procedure ||= item.kind === 'Return' && !item.value;
        });
        if (!procedure) {
          implicitResult(method.body);
        }
      }
      if (['kova', 'blood'].includes(this.syntax.id)) {
        method.body = borrowedValues(method, true);
      }
      return method;
    }
  };

// A final two-arm conditional yields the result of the selected branch.
function implicitResult(body) {
  if (body.kind === 'If') {
    if (body.otherwise) {
      implicitResult(body.then);
      implicitResult(body.otherwise);
    }
    return;
  }
  const { statements } = body;
  const i = statements.findLastIndex(
    (s) => !['Comment', 'Blank'].includes(s.kind)
  );
  const tail = statements[i];
  if (tail?.kind === 'If' && tail.otherwise) {
    implicitResult(tail);
  }
  if (
    tail?.kind === 'Evaluate' &&
    ![
      'puts',
      'print',
      'IO.puts',
      'IO.write',
      'println!',
      'print!',
      'std.sys.Stdio.write_out',
      'std.sys.Stdio.write_err_bytes',
      'eprint!',
      'eprintln!',
    ].includes(tail.expression.callee)
  ) {
    statements[i] = inheritOrigin(
      { kind: 'Return', value: tail.expression },
      tail
    );
  }
}

// Look ahead through the optional capture mode so async closures and
// declarations keep their own readers.
function labelled(parser) {
  return (
    parser.peek().type === 'name' &&
    parser.peek().value.startsWith("'") &&
    parser.is(':', 1)
  );
}

function blockQualifier(parser) {
  if (labelled(parser)) {
    const label = parser.next().value.slice(1);
    parser.next();
    return { label, loop: Boolean(parser.accept('loop')) };
  }
  if (parser.is('{')) {
    return {};
  }
  if (parser.is('async') && parser.is('move', 1) && parser.is('{', 2)) {
    parser.position += 2;
    return { async: true, move: true };
  }
  if (
    parser.is('{', 1) &&
    ['unsafe', 'async', 'const'].some((word) => parser.is(word))
  ) {
    return { [parser.next().value]: true };
  }
  return undefined;
}

// A cfg attribute can leave any one of several expressions in tail position.
function retainYield(parser, tail, end) {
  while (parser.tokens[end]?.type === 'newline') {
    end--;
  }
  if (parser.tokens[end]?.value !== ';' && tail?.kind === 'Evaluate') {
    tail.kind = 'RattleYield';
  }
}

function valueBranch(parser) {
  const body = parser.block();
  const tail = body.statements.findLast(
    (item) => !['Comment', 'Blank'].includes(item.kind)
  );
  retainYield(parser, tail, parser.position - 2);
  return body;
}

// An expression followed by a block can also start a condition or match.
// Only enter a record for a field list, an update, or an unambiguous value.
function recordStart(parser) {
  if (parser.peek().type !== 'name') {
    return false;
  }
  let pos = 1;
  while (parser.is('::', pos) && parser.peek(pos + 1).type === 'name') {
    pos += 2;
  }
  if (!parser.is('{', pos)) {
    return false;
  }
  const type = parser.peek(pos - 1).value;
  pos++;
  while (parser.peek(pos).type === 'newline') {
    pos++;
  }
  if (parser.is('..', pos)) {
    return true;
  }
  if (parser.peek(pos).type === 'name') {
    pos++;
    if (parser.is(':', pos) || parser.is(',', pos)) {
      return true;
    }
  }
  return (
    parser.is('}', pos) &&
    /^[A-Z]/u.test(type) &&
    !['if', 'while', 'match', 'in'].includes(parser.peek(-1)?.value)
  );
}

function recordValue(parser) {
  let path = parser.expectName();
  while (parser.accept('::')) {
    path += `::${parser.expectName()}`;
  }
  return parser.recordFields({ name: path });
}

function recordFields(parser, path) {
  parser.expect('{');
  const fields = [];
  const names = new Set();
  let base;
  parser.skipLineEnds();
  while (!parser.is('}')) {
    if (parser.accept('..')) {
      base = parser.expression();
      parser.skipLineEnds();
      break;
    }
    const field = parser.expectName();
    if (names.has(field)) {
      throw new SyntaxError('Duplicate record field', parser.peek().line);
    }
    names.add(field);
    const shorthand = !parser.accept(':');
    parser.skipLineEnds();
    const value = shorthand ? name(field) : parser.expression();
    fields.push(node('RattleRecordField', { name: field, value, shorthand }));
    parser.skipLineEnds();
    if (!parser.accept(',')) {
      break;
    }
    parser.skipLineEnds();
  }
  parser.expect('}');
  return node('RattleRecord', { ...path, fields, ...(base && { base }) });
}

function letCondition(parser) {
  return (
    parser.syntax.preserveBorrows &&
    parser.is('let') &&
    ['if', 'while', '&&'].includes(parser.peek(-1)?.value)
  );
}

function matchValue(parser) {
  const value = parser.expression();
  parser.expect('{');
  const arms = [];
  parser.skipLineEnds();
  while (!parser.accept('}')) {
    const attributes = outerAttributes(parser);
    const pattern = readPattern(parser);
    const guard = parser.accept('if') ? parser.expression() : undefined;
    parser.expect('=>');
    parser.skipLineEnds();
    const block = parser.is('{');
    const body = block ? valueBranch(parser) : parser.expression();
    arms.push(
      node('RattleArm', {
        pattern,
        ...(guard && { guard }),
        body,
        ...(attributes && { attributes }),
      })
    );
    parser.skipLineEnds();
    if (!parser.accept(',') && !block && !parser.is('}')) {
      parser.expect(',');
    }
    parser.skipLineEnds();
  }
  return node('RattleMatch', { value, arms });
}

function ifValue(parser) {
  const test = parser.expression();
  const then = valueBranch(parser);
  parser.skipLineEnds();
  parser.expect('else');
  parser.skipLineEnds();
  const otherwise = parser.accept('if') ? ifValue(parser) : valueBranch(parser);
  return node('RattleIfValue', { test, then, otherwise });
}

// A closure expression owns its body, including a possible assignment.
// Its terminator belongs to the enclosing call or statement.
function closureBody(parser) {
  if (parser.is('{')) {
    const body = parser.block();
    let end = parser.position - 2;
    while (parser.tokens[end]?.type === 'newline') {
      end--;
    }
    if (parser.tokens[end]?.value !== ';') {
      implicitResult(body);
    }
    return body;
  }
  return parser.expression();
}

function simpleBinding(pattern) {
  const mutable = pattern.mode === 'mut';
  const item = mutable ? pattern.patterns[0] : pattern;
  if (item.mode !== 'name' || item.name.includes('::')) {
    return undefined;
  }
  return node('RattlePatternName', { name: item.name, mutable });
}

// A tuple constructor followed by '=' is a pattern, not a call. Only
// inspect delimiters so ordinary function arguments need not be patterns.
// A tuple of places may write through pointers, projections or subscripts.
// Those targets have expression syntax and cannot bind a match pattern.
function tuplePlace(parser, value, index) {
  return (
    parser.is('(') &&
    (value === '*' ||
      value === '.' ||
      (value === '[' && parser.peek(index - 1).type === 'name'))
  );
}

function patternAssignment(parser) {
  if (parser.is('_') && parser.is('=', 1)) {
    return true;
  }
  let index = 0;
  if (parser.is('let')) {
    return false;
  }
  if (parser.peek().type === 'name') {
    index++;
    while (parser.is('::', index) && parser.peek(index + 1).type === 'name') {
      index += 2;
    }
  }
  if (!['(', index ? '{' : '['].some((token) => parser.is(token, index))) {
    return false;
  }
  return endsInAssignment(parser, index);
}

function endsInAssignment(parser, index) {
  let depth = 1;
  while (depth && parser.peek(++index).type !== 'end') {
    const { type, value } = parser.peek(index);
    if (type === 'symbol') {
      if (tuplePlace(parser, value, index)) {
        return false;
      }
      if (['(', '[', '{'].includes(value)) {
        depth++;
      } else if ([')', ']', '}'].includes(value)) {
        depth--;
      }
    }
  }
  return !depth && parser.is('=', index + 1);
}

function patternDeclaration(parser) {
  if (!parser.is('let')) {
    return false;
  }
  const name = parser.is('mut', 1) ? 2 : 1;
  return (
    (parser.peek(name).type === 'name' &&
      [';', ':'].includes(parser.peek(name + 1).value)) ||
    ['(', '[', '&', 'ref', '_'].some((token) => parser.is(token, 1)) ||
    (parser.peek(1).type === 'name' &&
      (parser.is('(', 2) || parser.is('::', 2) || parser.is('{', 2)))
  );
}

function readBinding(parser) {
  parser.expect('let');
  const discard = parser.is('_') && parser.is('=', 1);
  const binding = localPattern(readPattern(parser));
  if (parser.accept(':')) {
    binding.annotation = typeAnnotation(parser, 'binding');
  }
  if (parser.accept('=')) {
    parser.skipNewlines();
    binding.value = parser.expression();
    if (discard && !parser.is('else')) {
      parser.endStatement();
      return node('RattleDiscard', { value: binding.value });
    }
    if (parser.accept('else')) {
      if (!parser.is('{')) {
        throw new SyntaxError(
          'Expected block after let else',
          parser.peek().line
        );
      }
      binding.otherwise = parser.block();
    }
  }
  parser.expect(';');
  return binding;
}

// Keep the existing editable bindings for flat tuples.
function localPattern(pattern) {
  if (pattern.mode === 'tuple' && pattern.patterns.length) {
    const bindings = pattern.patterns.map(simpleBinding);
    if (bindings.every(Boolean)) {
      return node('RattleTupleBinding', { bindings });
    }
  }
  return node('RattlePatternBinding', { pattern });
}

function patternName(parser) {
  const byRef = parser.accept('&');
  return node('RattlePatternName', {
    mutable: Boolean(parser.accept('mut')),
    name: parser.expectName(),
    ...(byRef && { byRef: true }),
  });
}

function tupleBindings(parser) {
  parser.skipLineEnds();
  const first = patternName(parser);
  parser.skipLineEnds();
  parser.expect(',');
  return [first, ...parser.elementList(')', () => patternName(parser))];
}

// The iterator supplies the binding type. Adding a borrow or rewriting an
// inclusive endpoint as end + 1 can change the type or overflow the range.
function nativeLoop(parser) {
  if (
    (parser.is('continue') || parser.is('break')) &&
    parser.peek(1).type === 'name' &&
    parser.peek(1).value.startsWith("'")
  ) {
    const action = parser.next().value;
    const label = parser.next().value.slice(1);
    const value =
      action === 'break' && !parser.is(';') ? parser.expression() : undefined;
    parser.expect(';');
    return node('RattleJump', { action, label, ...(value && { value }) });
  }
  let label;
  if (labelled(parser) && parser.is('for', 2)) {
    label = parser.next().value.slice(1);
    parser.next();
    parser.expect('for');
  } else if (!parser.accept('for')) {
    return undefined;
  }
  return nativeFor(parser, label);
}

function nativeFor(parser, label) {
  const byRef = Boolean(parser.accept('&'));
  const tuple = Boolean(parser.accept('('));
  const bindings = tuple ? tupleBindings(parser) : [patternName(parser)];
  parser.expect('in');
  const source = parser.binary(0);
  const inclusive = Boolean(parser.accept('..='));
  const range = inclusive || parser.accept('..');
  const limit = range ? parser.expression() : undefined;
  return node('RattleFor', {
    ...(label && { label }),
    bindings,
    byRef,
    tuple,
    source,
    ...(range && { inclusive, limit }),
    body: parser.block(),
  });
}

function readClosure(parser) {
  const move = Boolean(parser.accept('move'));
  const parameters = closureParameters(parser);
  const result = parser.accept('->') ? typeAnnotation(parser, '{') : undefined;
  parser.skipLineEnds();
  const body = closureBody(parser);
  return node('RattleClosure', {
    move,
    parameters,
    ...(result && { result }),
    body,
  });
}
