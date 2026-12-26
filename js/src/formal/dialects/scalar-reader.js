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

function agdaExpression(tokens, arities, depth = 0) {
  if (depth > 64) {
    throw new SyntaxError('Too many nested applications', tokens[0]?.line ?? 1);
  }
  const out = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (!isCode(t)) {
      out.push(t);
      continue;
    }
    const arity = arities.get(t.value);
    if (arity === undefined) {
      out.push(t);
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

function agda(tokens) {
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
        let start = 2;
        if (matches(line, start, 'run')) {
          start += 1;
        }
        if (matches(line, start, 'do')) {
          start += 1;
        }
        out.push(...agdaExpression(line.slice(start), arities));
      } else if (eq > 0) {
        if (head.value === 'let' && eq === 2) {
          out.push(
            head,
            line[1],
            line[2],
            ...agdaExpression(line.slice(3), arities)
          );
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
        out.push(...agdaExpression(line, arities));
      }
    }
    line = [];
    out.push(t);
  }
  return out;
}

function surfaceTokens(tokens, id) {
  if (id === 'agda') {
    return agda(tokens);
  }
  if (id === 'elixir') {
    return elixir(tokens);
  }
  if (id === 'crystal') {
    return tokens.map((t, i) =>
      ['Int8', 'Int16', 'Int32', 'Int64'].includes(t.value) &&
      matches(tokens, i - 1, ':')
        ? word(t, 'int')
        : t
    );
  }
  return ['blood', 'kova'].includes(id) ? nativeTokens(tokens, id) : tokens;
}
function elixir(tokens) {
  const out = [];

  const after = [];
  let moduleName;
  let moduleEnd;
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    const at = (...v) => matches(tokens, i, ...v);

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
    if (at('IO', '.') && ['puts', 'write'].includes(tokens[i + 2]?.value)) {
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
    if (['newline', 'end', 'comment'].includes(t.type) && after.length) {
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
  const out = [];
  const skip = new Set();
  for (let i = 0; i < tokens.length; i += 1) {
    if (skip.has(i)) {
      continue;
    }
    const at = (...v) => matches(tokens, i, ...v);

    if (
      (id === 'blood' && at('namespace')) ||
      (id === 'kova' && at('import'))
    ) {
      while (tokens[i + 1] && isCode(tokens[i + 1])) {
        i += 1;
      }
      continue;
    }
    if (at('pub', 'fn')) {
      continue;
    }
    i =
      id === 'blood' ? blood(tokens, i, out, skip) : kova(tokens, i, out, skip);
  }
  return out;
}

function blood(tokens, i, out, skip) {
  const t = tokens[i];
  const at = (...v) => matches(tokens, i, ...v);
  if (at('fails', '{') || at('provide', '{')) {
    const end = closing(tokens, i + 1, '{', '}');
    if (at('provide') && matches(tokens, end + 1, '{')) {
      skip.add(closing(tokens, end + 1, '{', '}'));
      i = end + 1;
    } else {
      i = end;
    }
    return i;
  }
  if (at('std', '.', 'sys', '.', 'Stdio', '.', 'write_out', '(')) {
    out.push(word(t, 'std.sys.Stdio.write_out'));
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
function kova(tokens, i, out, skip) {
  const t = tokens[i];
  const at = (...v) => matches(tokens, i, ...v);

  if (at('fn', 'main', '(')) {
    const end = closing(tokens, i + 2);
    out.push(t, tokens[i + 1], tokens[i + 2], tokens[end]);
    i = end + (matches(tokens, end + 1, '!', 'std', '::', 'IoError') ? 4 : 0);
    return i;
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
    matches(tokens, i + 2, '{')
  ) {
    out.push(t, token(t, '->'));
    return i;
  }

  out.push(t);
  return i;
}
export const scalarReader = (Base) =>
  class ScalarParser extends Base {
    constructor(tokens, syntax) {
      super(surfaceTokens(tokens, syntax.id), syntax);
    }
    functionDefinition() {
      const method = super.functionDefinition();
      if (
        method.name !== 'main' &&
        ['blood', 'elixir', 'rattle'].includes(this.syntax.id)
      ) {
        implicitResult(method.body);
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
    ].includes(tail.expression.callee)
  ) {
    statements[i] = inheritOrigin(
      { kind: 'Return', value: tail.expression },
      tail
    );
  }
}
