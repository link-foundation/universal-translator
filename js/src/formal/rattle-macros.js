// Macro matchers and expansions are token trees. Whitespace between
// punctuation matters, and the caller can supply a different dialect.
import { blockCommentEnd } from '../translation/comment-syntax.js';

const tokenPattern =
  /"(?:\\[\s\S]|[^"\\])*"|'(?:\\(?:x[0-9a-fA-F]{2}|u\{[0-9a-fA-F_]+\}|.)|[^'\\])'|\/\/[^\n]*|\/\*|(?:r#)?[A-Za-z_]\w*|[0-9][0-9A-Za-z_]*|[^\s]/gu;

// AnTT uses its own delimiters within a braced proposition. A double
// dash inside a word belongs to that word. The outer Rattle reader
// still needs the positions of both braces to preserve the term verbatim.
const anttPattern =
  /"(?:\\[^\n]|[^"\\\n])*"|«[^»\n]*»|b'(?:\\.|[^'\\])'|\{-|--|[^\s]/gu;
const gap = /[ \n(){}.;,@"«»⦃⦄]/u;

function commentEnd(source, index, word) {
  if (word === '/*' || word === '{-') {
    const close = word === '/*' ? '*/' : '-}';
    const block = blockCommentEnd(source, index, [word, close], true);
    if (!block.closed) {
      throw new Error('Rattle contract: unclosed block comment');
    }
    return block.end;
  }
  if (word === '--' && (!index || gap.test(source[index - 1]))) {
    const newline = source.indexOf('\n', index + 2);
    return newline < 0 ? source.length : newline;
  }
  return undefined;
}

function proofHeader(source, offset, word, pending, afterTerm) {
  // An associated ghost can have a direct value or a typed default.
  if (word === '=') {
    return pending || afterTerm;
  }
  if (
    clauses.has(word) ||
    word === 'prove' ||
    (word === 'for' && source.slice(offset).trimStart().startsWith('"'))
  ) {
    return true;
  }
  return pending && /^(?:\w+|[!*:]|".*")$/u.test(word);
}

export function* sourceTokens(source, proof = false) {
  const rattle = new RegExp(tokenPattern);
  const antt = new RegExp(anttPattern);
  let depth = proof ? 1 : 0;
  let pending = false;
  let afterTerm = false;
  let offset = 0;
  while (offset < source.length) {
    const pattern = depth ? antt : rattle;
    pattern.lastIndex = offset;
    const match = pattern.exec(source);
    if (!match) {
      return;
    }
    const { index, 0: word } = match;
    offset = pattern.lastIndex;
    const end = commentEnd(source, index, word);
    if (end !== undefined) {
      offset = end;
      match[0] = source.slice(index, end);
    } else if (depth) {
      if (word === '{') {
        depth++;
      } else if (word === '}') {
        depth--;
        afterTerm = depth === 0;
      }
    } else if (!word.startsWith('//')) {
      if (word === '{') {
        depth = pending ? 1 : 0;
        pending = false;
      } else {
        pending = proofHeader(source, offset, word, pending, afterTerm);
      }
      afterTerm = false;
    }
    yield match;
  }
}

// A wrapper can pass the invocation site through many other macro calls.
// Comments between the name and the delimiter do not break an invocation.
export function readsPosition(source) {
  if (!source.includes('line') && !source.includes('column')) {
    return false;
  }
  let name = false;
  let bang = false;
  for (const [word] of sourceTokens(
    source.slice(readPreamble(source).length)
  )) {
    if (word.startsWith('//') || word.startsWith('/*')) {
      continue;
    }
    if (bang && ['(', '[', '{'].includes(word)) {
      return true;
    }
    bang = name && word === '!';
    name = /^(?:r#)?(?:line|column)$/u.test(word);
  }
  return false;
}

function emptyProof(text) {
  for (const [word] of sourceTokens(text, true)) {
    if (!word.startsWith('{-') && !word.startsWith('--')) {
      return false;
    }
  }
  return true;
}

export function commentFile(source) {
  if (!source.trimStart().startsWith('/')) {
    return false;
  }
  for (const [word] of sourceTokens(source)) {
    if (!word.startsWith('//') && !word.startsWith('/*')) {
      return false;
    }
  }
  return true;
}

export function closingComments(source, tokens, node, erase) {
  const start = tokens.at(-1)?.end ?? 0;
  const comments = Array.from(sourceTokens(source.slice(start)), ([word]) => ({
    word,
  }));
  if (comments.length) {
    node.closingComments = commentNodes(comments);
    erase?.(start, source.length);
  }
  return node;
}

export function writeClosing(node, indent = '    ') {
  return writeLeading({ leadingComments: node.closingComments }, indent);
}

// Take comments with declarations that are removed from executable input.
// Preserve spaces and the extra slash or bang that distinguishes doc comments.
export function attachLeading(node, { start, leading }) {
  if (!leading.length) {
    return start;
  }
  node.leadingComments = commentNodes(leading);
  return leading[0].start;
}

export const commentNodes = (entries) =>
  entries.map(({ word }) =>
    word.startsWith('/*')
      ? { kind: 'Comment', text: word.slice(2, -2), block: true }
      : { kind: 'Comment', text: word.slice(2) }
  );

export function writeLeading({ leadingComments = [] }, indent = '') {
  return leadingComments
    .map(
      ({ text, block }) => indent + (block ? `/*${text}*/\n` : `//${text}\n`)
    )
    .join('');
}

const close = new Map([
  ['(', ')'],
  ['[', ']'],
  ['{', '}'],
]);

// Join macro names to their argument trees in the parsing view only.
// Keep intervening comments on the statement, outside the macro input.
function argumentStart(tokens, i) {
  const name = tokens[i];
  if (name.type !== 'name' || !name.value.endsWith('!')) {
    return i + 1;
  }
  let open = i + 1;
  while (['newline', 'comment'].includes(tokens[open]?.type)) {
    open++;
  }
  const next = tokens[open];
  return next?.type === 'symbol' && close.has(next.value) ? open : i + 1;
}

function statementBoundary(t, depth) {
  return (
    t.type === 'end' ||
    (depth === 0 &&
      (t.type === 'newline' ||
        (t.type === 'symbol' && [';', '}'].includes(t.value))))
  );
}

export function rattleMacroCalls(tokens) {
  const out = [];
  const comments = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const flush = comments.length && statementBoundary(t, depth);
    if (flush && t.value !== ';') {
      out.push(...comments);
      comments.length = 0;
    }
    out.push(t);
    if (flush && comments.length) {
      out.push(...comments);
      comments.length = 0;
    }
    if (t.type === 'symbol') {
      depth += Number(['(', '['].includes(t.value));
      depth = Math.max(0, depth - Number([')', ']'].includes(t.value)));
    }
    const open = argumentStart(tokens, i);
    while (i + 1 < open) {
      const trivia = tokens[++i];
      if (trivia.type === 'comment') {
        comments.push(trivia);
      }
    }
  }
  return out;
}

function invalid() {
  throw new Error('Rattle contract: invalid macro rule or token tree');
}

// Use a stack for nested repetitions. A quoted close or a comment
// containing punctuation cannot end the current group.
function group(tokens, cursor) {
  const start = cursor.pos;
  const ends = [];
  if (!close.has(tokens[start])) {
    invalid();
  }
  do {
    const token = tokens[cursor.pos++];
    if (token === undefined) {
      invalid();
    }
    if (close.has(token)) {
      ends.push(close.get(token));
    } else if ([')', ']', '}'].includes(token) && ends.pop() !== token) {
      invalid();
    }
  } while (ends.length);
  return tokens.slice(start, cursor.pos);
}

// Built-ins have expression readers. A user-defined matcher can consume
// arbitrary punctuation and distinguish joint tokens from separated ones.
const expressionMacros = new Set(
  'assert! assert_eq! assert_ne! debug_assert! debug_assert_eq! debug_assert_ne! cfg! format! format_args! panic! todo! unreachable! unimplemented! vec! matches! print! println! eprint! eprintln! write! writeln!'.split(
    ' '
  )
);

function treeEnd(tokens, start) {
  const ends = [];
  for (let i = start; i < tokens.length; i++) {
    const { type, value } = tokens[i];
    if (type !== 'symbol') {
      continue;
    }
    if (close.has(value)) {
      ends.push(close.get(value));
    } else if ([')', ']', '}'].includes(value) && ends.pop() !== value) {
      invalid();
    }
    if (!ends.length) {
      return i;
    }
  }
  return invalid();
}

// Keep outer attributes with the statement, argument or pattern they govern.
// Their token trees can contain arbitrary nested tool syntax.
export function outerAttributes(parser) {
  const items = [];
  while (parser.peek().type === 'attribute') {
    items.push(parser.next().value);
    parser.skipNewlines();
  }
  return items.join(' ');
}

function attributeStart(t, tokens, i) {
  return (
    t.type === 'symbol' &&
    t.value === '#' &&
    tokens[i + 1]?.type === 'symbol' &&
    tokens[i + 1].value === '['
  );
}

// Keep a path-qualified call in a single token tree. The last component
// alone cannot identify a built-in macro in a different namespace.
function macroStart(result, call) {
  let first = call;
  while (result.at(-1)?.type === 'symbol' && result.at(-1).value === '::') {
    first = result.pop();
    if (
      result.at(-1)?.type !== 'name' ||
      ['return', 'break', 'as'].includes(result.at(-1).value)
    ) {
      break;
    }
    first = result.pop();
  }
  return first;
}

export function macroValues(tokens, source) {
  const result = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const attribute = attributeStart(t, tokens, i);
    if (
      attribute ||
      (t.type === 'name' &&
        t.value.endsWith('!') &&
        (!expressionMacros.has(t.value) || tokens[i - 1]?.value === '::') &&
        tokens[i + 1]?.type === 'symbol' &&
        close.has(tokens[i + 1].value))
    ) {
      const end = treeEnd(tokens, i + 1);
      const first = attribute ? t : macroStart(result, t);
      const rawSpan = [first.rawSpan[0], tokens[end].rawSpan[1]];
      result.push({
        type: attribute ? 'attribute' : 'macroTree',
        value: source.slice(...rawSpan),
        line: first.line,
        rawSpan,
      });
      i = end;
    } else {
      result.push(t);
    }
  }
  return localItems(result, source);
}

const itemKeywords = new Set([
  'macro_rules!',
  'fn',
  'impl',
  'mod',
  'use',
  'struct',
  'union',
  'enum',
  'trait',
  'type',
  'const',
  'static',
]);
function localKeyword(word, next = {}) {
  if (word === 'async' || word === 'unsafe') {
    return (
      next.value === 'fn' || (word === 'unsafe' && next.value === 'extern')
    );
  }
  if (word === 'extern') {
    return next.type === 'text' || ['{', 'crate'].includes(next.value);
  }
  return (
    itemKeywords.has(word) &&
    (next.type === 'name' || (word === 'impl' && next.value === '<'))
  );
}

function localStart(tokens, i) {
  const t = tokens[i];
  if (t.type !== 'name' || !localKeyword(t.value, tokens[i + 1])) {
    return false;
  }
  const prev = tokens[i - 1];
  return (
    ['attribute', 'newline', 'comment'].includes(prev?.type) ||
    (prev?.type === 'symbol' && [';', '{', '}'].includes(prev.value))
  );
}

// The module parser owns item syntax, including balanced bodies and
// semicolons inside array types. Keep each declaration in its lexical block.
function localEnd(tokens, i) {
  const storage =
    ['const', 'static', 'type', 'use'].includes(tokens[i].value) &&
    tokens[i + 1]?.value !== 'fn';
  for (let j = i + 1; j < tokens.length; j++) {
    const token = tokens[j];
    if (token.type !== 'symbol') {
      continue;
    }
    if (token.value === ';') {
      return j;
    }
    if (close.has(token.value)) {
      j = treeEnd(tokens, j);
      if (token.value === '{' && !storage) {
        return j;
      }
    } else if (token.value === '}') {
      break;
    }
  }
  return invalid();
}

function localItems(tokens, source) {
  const result = [];
  let depth = 0;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (depth > 0 && localStart(tokens, i)) {
      const end = localEnd(tokens, i);
      const rawSpan = [t.rawSpan[0], tokens[end].rawSpan[1]];
      result.push({
        type: 'localItem',
        value: source.slice(...rawSpan),
        line: t.line,
        rawSpan,
      });
      i = end;
    } else {
      if (t.type === 'symbol') {
        depth += Number(t.value === '{') - Number(t.value === '}');
      }
      result.push(t);
    }
  }
  return result;
}

// A braced macro can expand to the value of its enclosing block.
// Do not synthesize a semicolon, even if another macro follows it.
export function bracedMacroStatement(parser) {
  const t = parser.peek();
  if (
    t.type === 'macroTree' &&
    t.value.endsWith('}') &&
    ![';', '.', '?'].some((word) => parser.is(word, 1))
  ) {
    return {
      kind: 'RattleYield',
      expression: macroInvocation(parser.next().value),
    };
  }
}

// The type reader uses the same token trees as expression macros.
// Keep adjacent punctuation joint, including path and lifetime tokens.
export function typeTokenText(tokens) {
  return tokens
    .map(
      ({ word, start }, i) => (i && tokens[i - 1].end < start ? ' ' : '') + word
    )
    .join('');
}

export function typeMacro(name, tokens, cursor) {
  const start = ++cursor.pos;
  const ends = [];
  do {
    const word = tokens[cursor.pos++]?.word;
    if (!word || word === '{') {
      invalid();
    }
    if (close.has(word)) {
      ends.push(close.get(word));
    } else if ([')', ']'].includes(word) && ends.pop() !== word) {
      invalid();
    }
  } while (ends.length);
  const text = typeTokenText(tokens.slice(start, cursor.pos));
  return macroInvocation(`${name}!${text}`);
}

export function macroInvocation(text) {
  const bang = text.indexOf('!');
  const tokens = lex(text.slice(bang + 1).trimStart());
  return {
    kind: 'RattleInvocation',
    macro: true,
    name: text.slice(0, bang),
    tokens,
  };
}

export function macroText(expr) {
  return `${expr.name}!${treeText(expr.tokens)}`;
}

function layout(token) {
  return /^\s|^\/[/*]/u.test(token);
}

function skip(tokens, cursor) {
  while (layout(tokens[cursor.pos])) {
    cursor.pos++;
  }
}

function lex(source) {
  let offset = 0;
  const tokens = [];
  for (const { index, 0: token } of sourceTokens(source)) {
    if (index > offset) {
      tokens.push(source.slice(offset, index));
    }
    tokens.push(token);
    offset = index + token.length;
  }
  return tokens;
}

function rules(source) {
  const tokens = lex(source);
  const cursor = { pos: 0 };
  const arms = [];
  while (cursor.pos < tokens.length) {
    const start = cursor.pos;
    skip(tokens, cursor);
    if (cursor.pos === tokens.length) {
      break;
    }
    const leading = tokens
      .slice(start, cursor.pos)
      .filter((word) => word.startsWith('/'))
      .map((word) => ({ word }));
    let derive;
    if (tokens[cursor.pos] === 'derive') {
      cursor.pos++;
      skip(tokens, cursor);
      if (tokens[cursor.pos] !== '(') {
        invalid();
      }
      derive = group(tokens, cursor);
      skip(tokens, cursor);
    }
    const matcher = group(tokens, cursor);
    skip(tokens, cursor);
    if (tokens[cursor.pos++] !== '=' || tokens[cursor.pos++] !== '>') {
      invalid();
    }
    skip(tokens, cursor);
    const expansion = group(tokens, cursor);
    arms.push({
      kind: 'RattleMacroRule',
      ...(derive && { derive }),
      matcher,
      expansion,
    });
    attachLeading(arms.at(-1), { leading });
    skip(tokens, cursor);
    if (cursor.pos < tokens.length && tokens[cursor.pos++] !== ';') {
      invalid();
    }
  }
  if (!arms.length) {
    invalid();
  }
  return arms;
}

export function readMacro(source, tokens, pos, start) {
  const word = (i) => tokens[i]?.word;
  const attributes = source.slice(start, tokens[pos].start).trim();
  if (word(pos) === 'macro_rules') {
    const name = word(pos + 2);
    const body = tokens[pos + 3];
    if (
      word(pos + 1) !== '!' ||
      !name ||
      !/^(?:r#)?[A-Za-z_]\w*$/u.test(name) ||
      body?.word !== '{'
    ) {
      invalid();
    }
    const arms = rules(source.slice(body.start + 1, body.end - 1));
    return {
      node: { kind: 'RattleMacro', name, attributes, arms },
      index: pos + 3,
    };
  }
  return macroItem(source, tokens, pos, attributes);
}

// The scalar reader handles these unqualified macros. A namespaced
// macro with the same name can have a completely different expansion.
const portable = new Set([
  'print',
  'println',
  'eprint',
  'eprintln',
  'vec',
  'format',
]);
// In fragment mode a bare print can be a statement. Keep any surrounding
// declarations and attributed or qualified items in their crate instead.
export function standaloneMacros(meta) {
  const unit = meta.rattle;
  return Boolean(
    unit &&
    meta.rattleLibrary &&
    !meta.imports.length &&
    !unit.crateAttributes.length &&
    !unit.ghosts.length &&
    !unit.routines.length &&
    unit.structures.length &&
    unit.structures.every(
      (item) =>
        item.kind === 'RattleMacroItem' &&
        !item.attributes &&
        portable.has(item.name)
    )
  );
}

const operators = new Set([
  'return',
  'if',
  'while',
  'else',
  'break',
  'match',
  'for',
  'in',
]);

export function nativeMacro(tokens, i, item = false) {
  const name = tokens[i]?.word;
  return (
    tokens[i + 1]?.word === '!' &&
    close.has(tokens[i + 2]?.word) &&
    /^(?:r#)?[A-Za-z_]\w*$/u.test(name) &&
    !operators.has(name) &&
    (item || tokens[i - 1]?.word === ':' || !portable.has(name))
  );
}

// A let or prove! inside a macro belongs to its token tree. Keep the
// delimiters as statement boundaries, and skip pre-grouped proof terms.
export function executableTokens(tokens) {
  let depth = 0;
  return tokens.filter(({ word, contents }, i) => {
    if (!depth) {
      if (
        i >= 2 &&
        tokens[i - 2].word !== 'prove' &&
        nativeMacro(tokens, i - 2)
      ) {
        depth = 1;
      }
      return true;
    }
    if (!contents && close.has(word)) {
      depth++;
    } else if (['}', ']', ')'].includes(word)) {
      depth--;
    }
    return depth === 0;
  });
}

function macroItem(source, tokens, pos, attributes) {
  const word = (i) => tokens[i]?.word;
  if (!word(pos) || !/^(?:r#)?[A-Za-z_]\w*$/u.test(word(pos))) {
    return undefined;
  }
  let i = pos + 1;
  while (
    word(i) === ':' &&
    word(i + 1) === ':' &&
    tokens[i + 2] &&
    /^(?:r#)?[A-Za-z_]\w*$/u.test(word(i + 2))
  ) {
    i += 3;
  }
  // Item macros cannot be rewritten as statements in main.
  if (!nativeMacro(tokens, i - 1, true)) {
    return undefined;
  }
  const name = tokens
    .slice(pos, i)
    .map((token) => token.word)
    .join('');
  return macroArguments(source, tokens, i + 1, name, attributes);
}

function macroArguments(source, tokens, i, name, attributes) {
  const word = (n) => tokens[n]?.word;
  const open = tokens[i];
  // Top-level braces are already grouped by the contract reader.
  let depth = open.word === '{' ? 0 : 1;
  while (depth && tokens[++i]) {
    if (word(i) === open.word) {
      depth++;
    } else if (word(i) === close.get(open.word)) {
      depth--;
    }
  }
  const terminated = word(i + 1) === ';';
  if (depth || (!terminated && open.word !== '{')) {
    invalid();
  }
  const args = lex(source.slice(open.start, tokens[i].end));
  group(args, { pos: 0 });
  return {
    node: {
      kind: 'RattleMacroItem',
      name,
      attributes,
      tokens: args,
      terminated,
    },
    index: terminated ? i + 1 : i,
  };
}

function treeText(tokens) {
  const text = tokens.join('');
  const words = lex(text);
  const cursor = { pos: 0 };
  group(words, cursor);
  if (cursor.pos !== words.length) {
    invalid();
  }
  return text;
}

export function writeMacro(node) {
  const prefix = node.attributes ? `${node.attributes} ` : '';
  if (node.kind === 'RattleMacroItem') {
    const args = treeText(node.tokens);
    const suffix = args.startsWith('{') && node.terminated === false ? '' : ';';
    return `${prefix}${node.name}!${args}${suffix}\n`;
  }
  const body = node.arms
    .map((arm) => {
      const derive = arm.derive ? `derive${treeText(arm.derive)} ` : '';
      if (derive && !derive.startsWith('derive(')) {
        invalid();
      }
      return `${writeLeading(arm, '    ')}    ${derive}${treeText(arm.matcher)} => ${treeText(arm.expansion)};\n`;
    })
    .join('');
  return `${prefix}macro_rules! ${node.name} {\n${body}}\n`;
}

export const clauses = new Set([
  'requires',
  'ensures',
  'total_if',
  'always',
  'panics_only_if',
  'canceled',
  'spec',
  'ghost',
]);

// Multi-line AnTT blocks use layout, including the first line's indent.
export function bracedTerm(term) {
  return term.includes('\n') ? `{${term}}` : `{ ${term} }`;
}

export function writeClauses(conditions, indent) {
  return conditions
    .map(
      (clause) =>
        `\n${writeLeading(clause, indent)}${indent}${clauseText(clause)}`
    )
    .join('');
}

export function clauseText({ keyword, starred, binder, term }) {
  const label = binder ? ` ${binder}` : '';
  const colon = keyword === 'ghost' ? ':' : '';
  return `${keyword}${starred ? '*' : ''}${label}${colon} ${bracedTerm(term)}`;
}

// A clause can follow async [move], the parameter bars, a return type or
// another clause. Ordinary calls such as |x| ensures(x) stay executable.
function asyncHeader(tokens) {
  let end = tokens.length - 1;
  while (tokens[end]?.type === 'newline') {
    end--;
  }
  if (tokens[end]?.value === 'move') {
    end--;
    while (tokens[end]?.type === 'newline') {
      end--;
    }
  }
  return tokens[end]?.value === 'async';
}

function closureHeader(tokens) {
  if (asyncHeader(tokens)) {
    return true;
  }
  for (let i = tokens.length - 1; i >= 0; i--) {
    const { value, type: kind } = tokens[i];
    if (kind === 'newline') {
      continue;
    }
    if (
      kind === 'rattleClause' ||
      (kind === 'name' && value === 'fn') ||
      (kind === 'symbol' && ['|', '||'].includes(value))
    ) {
      return true;
    }
    if (kind === 'symbol' && ['{', '}', ';', '='].includes(value)) {
      return false;
    }
  }
  return false;
}

function startsClause(word, source) {
  return clauses.has(word) || (word === 'for' && /^for\s+"/u.test(source));
}

// A standalone proof inside a native method is a local statement. Its
// proposition can use AnTT operators that have no executable token.
function proofStatement(source) {
  let depth = 0;
  for (const { 0: part, index } of sourceTokens(source)) {
    if (part === '{') {
      depth++;
    } else if (part === '}' && --depth === 0) {
      return source.slice(0, index + 1);
    }
  }
  return invalid();
}

export function closureClause(word, tokens, source) {
  if (word === 'prove!' && /^prove!\s*\{/u.test(source)) {
    return proofStatement(source);
  }
  return startsClause(word, source) && closureHeader(tokens)
    ? headerClause(source)
    : undefined;
}

function headerClause(source) {
  let depth = 0;
  let end;
  for (const { 0: part, index } of sourceTokens(source)) {
    if (part.startsWith('//') || part.startsWith('/*')) {
      continue;
    }
    // The body must still follow. In |x| requires * { x } the entire
    // product is the body, even though its prefix looks like a clause.
    if (end) {
      return part === '{' || clauses.has(part) || part === 'for'
        ? source.slice(0, end)
        : undefined;
    }
    if (part === '{') {
      depth++;
    } else if (!depth && !/^(?:\w+|\*|:|".*")$/u.test(part)) {
      break;
    } else if (part === '}' && --depth === 0) {
      end = index + 1;
    }
  }
  return undefined;
}

export function proofTerm(text) {
  if (commentFile(text) || emptyProof(text)) {
    throw new Error('Rattle contract: empty AnTT proposition');
  }
  return text.includes('\n') ? text : text.trim();
}

export function readProofStatement(parser) {
  const code = parser.next().value;
  const term = proofTerm(code.slice(code.indexOf('{') + 1, -1));
  parser.skipNewlines();
  parser.expect(';');
  return { kind: 'RattleProof', after: '', term };
}

// Dots also separate tuple fields. Join only adjacent numeric tokens in
// operand position, preserving the significand and any exponent verbatim.
const floatPattern =
  /^[0-9][0-9_]*(?:\.[0-9][0-9_]*(?:[eE][+-]?[0-9][0-9_]*)?(?:f32|f64)?|[eE][+-]?[0-9][0-9_]*(?:f32|f64)?|f32|f64)$/u;
export function readFloat(tokens, cursor) {
  const start = cursor.pos;
  if (!/^[0-9]/u.test(tokens[start]?.word)) {
    return undefined;
  }
  let text = '';
  let value;
  // At most five tokens, for example 1 . 2e - 3f32.
  for (let i = start; i < tokens.length && i < start + 5; i++) {
    if (i > start && tokens[i - 1].end !== tokens[i].start) {
      break;
    }
    text += tokens[i].word;
    if (
      floatPattern.test(text) ||
      (/^[0-9][0-9_]*\.$/u.test(text) &&
        !/^[.A-Za-z_]/u.test(tokens[i + 1]?.word ?? ''))
    ) {
      cursor.pos = i + 1;
      value = text;
    }
  }
  return value;
}

export function startsTypeMacro(tokens, cursor) {
  return (
    tokens[cursor.pos]?.word === '!' && tokens[cursor.pos + 1]?.word === '('
  );
}
export function readPreamble(source) {
  return (
    source.match(
      /^\uFEFF?#!(?!\[)[^\n]*(?:\n(?:[ \t]*(?:\/\/[^\n]*)?\r?\n)*|$)/u
    )?.[0] ?? ''
  );
}
export function writePreamble({ preamble = '' }) {
  if (readPreamble(preamble) !== preamble) {
    throw new Error('Invalid Rattle preamble');
  }
  return preamble;
}
export function preambleFields(preamble) {
  return preamble ? { preamble } : {};
}

export function labelled(parser) {
  return (
    parser.syntax.preserveBorrows &&
    parser.peek().type === 'name' &&
    parser.peek().value.startsWith("'") &&
    parser.is(':', 1)
  );
}
