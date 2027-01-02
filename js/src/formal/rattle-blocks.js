// Bridge native method blocks to the statement parser and emitter.
import {
  clauses,
  sourceTokens,
  nativeMacro,
  attachLeading,
  writeLeading,
  closingComments,
  writeClosing,
} from './rattle-macros.js';
import { tokenize } from './lexer.js';
import { parserFor } from './parser.js';
import { languageSyntax } from './languages.js';
import { emitterFor } from './emitter.js';
import {
  methodValue,
  resultValue,
  methodTokens,
  methodState,
  methodStep,
  unitValue,
  methodStatement,
  writeBody,
} from './rattle-values.js';
import {
  invalid,
  afterAttributes,
  identifier,
  expectToken,
  readType,
  readBounds,
  writeBounds,
  typeText,
} from './rattle-types.js';

export function structuredPattern(tokens, i) {
  const start = i + (tokens[i + 1]?.word === '&' ? 2 : 1);
  return (
    ['(', '['].includes(tokens[start]?.word) ||
    (tokens[start]?.word === 'pin' && tokens[start + 1]?.word === 'mut') ||
    ['(', '{', '@'].includes(tokens[start + 1]?.word) ||
    (tokens[start + 1]?.word === ':' && tokens[start + 2]?.word === ':')
  );
}

function recordSequence(tokens, i) {
  return (
    tokens[i + 1]?.word === '{' &&
    /^[A-Z]/u.test(tokens[i].word) &&
    [':', ',', '.', '}'].includes(tokens[i + 3]?.word)
  );
}

function startsAttributeOrBlock(word, next) {
  return (
    (['#', ']'].includes(word) && next === '[') ||
    (['{', ';', '}'].includes(word) && next === '{')
  );
}

function parameterPattern(tokens, i) {
  const first = tokens[i + 3]?.word;
  return (
    tokens[i + 2]?.word === '(' &&
    first !== ')' &&
    (structuredPattern(tokens, i + 2) ||
      ['ref', '&'].includes(first) ||
      (first === 'pin' && tokens[i + 4]?.word !== ':'))
  );
}

function nativeFunction(tokens, i, word, next) {
  if (word === '.' && next === '.') {
    return tokens[i - 1]?.word === 'in' || tokens[i + 2]?.word === '{';
  }
  if (next === 'mut' && ['(', ','].includes(word)) {
    return true;
  }
  return (
    (word === 'fn' && parameterPattern(tokens, i)) ||
    (['async', 'unsafe', 'const'].includes(word) && next === 'fn')
  );
}

export function nativeSequence(source, tokens, i) {
  const { word, end } = tokens[i];
  const next = tokens[i + 1]?.word;
  return (
    (['[', ','].includes(word) && tokens[i + 1]?.leading?.length) ||
    (word === 'do' && next === '{') ||
    (word === 'break' && ![';', '}', ','].includes(next)) ||
    recordSequence(tokens, i) ||
    (word === 'let' && next === '_') ||
    nativeFunction(tokens, i, word, next) ||
    startsAttributeOrBlock(word, next) ||
    nativeLiteral(source, word, end)
  );
}

export function qualifiedBorrow(tokens, i) {
  const { word } = tokens[i];
  return (
    word === '&' &&
    ['pin', 'raw'].includes(tokens[i + 1]?.word) &&
    ['mut', 'const'].includes(tokens[i + 2]?.word)
  );
}

function nativeLiteral(source, word, end) {
  return (
    (word === 'b' && ['"', "'"].includes(source[end])) ||
    (word === 'c' && source[end] === '"') ||
    (['br', 'cr'].includes(word) && ['"', '#'].includes(source[end]))
  );
}

// A control-flow block flattens the method's braces. In that case, and
// for fields with their own blocks, use the record expression grammar.
function nestedRecord(code, tokens, i) {
  const body = tokens[i + 1];
  if (body?.word !== '{' || !/^[A-Z]/u.test(tokens[i].word)) {
    return false;
  }
  const fields = code.slice(body.start + 1, body.end);
  return (
    body.end === body.start + 1 ||
    (fields.includes('{') &&
      body.contents().some(({ word }, i) => i > 0 && word === '{')) ||
    fields.includes('..') ||
    fields.includes('::<') ||
    (fields.includes('!') &&
      body.contents?.().some((_, index, inner) => nativeMacro(inner, index)))
  );
}

function nativeClosure(word, next) {
  return (
    (word === 'async' && (['move', '{'].includes(next) || clauses.has(next))) ||
    (word === '|' && clauses.has(next)) ||
    (word === 'move' && next === '|')
  );
}

// The compact choice reader handles single values and let bindings.
// A call or a nested guard can precede the value in a full branch.
function branchStatements(tokens) {
  let depth = 0;
  if (!tokens.some(({ word }) => word === 'else')) {
    return false;
  }
  for (const [i, { word }] of tokens.entries()) {
    if (word === '{') {
      depth++;
    } else if (word === '}') {
      depth--;
    } else if (
      depth &&
      word === ';' &&
      tokens[i + 1]?.word !== '}' &&
      (tokens[i - 1]?.word === ')' || tokens[i + 1]?.word === 'if')
    ) {
      return true;
    }
  }
  return false;
}

function nativeBranch(word, next, after) {
  return (
    (word === '}' && next === '}' && after === 'else') ||
    (word === '(' && next === 'if') ||
    (['&', '|'].includes(word) && next === word && after === 'if')
  );
}

function nativeArgument(word, next, after) {
  return (
    nativeBranch(word, next, after) ||
    (word === '>' && next === ':' && after === ':') ||
    (word === '&' && ['raw', '|'].includes(next)) ||
    nativeClosure(word, next) ||
    (word === '&' && next === 'mut' && after === '|')
  );
}

// cfg predicates and simple zero- or one-value calls have editable
// method nodes. A larger token tree may contain arbitrary punctuation.
function methodMacro(tokens, i) {
  return (
    nativeMacro(tokens, i) &&
    tokens[i].word !== 'cfg' &&
    (tokens[i].word === 'matches' ||
      (tokens[i + 3]?.word !== ')' && tokens[i + 4]?.word !== ')'))
  );
}

function nativeStatementStart(tokens, i, next, after) {
  const { word } = tokens[i];
  return (
    ['for', 'match', 'fn', 'continue', 'break', 'use'].includes(word) ||
    (word === 'const' && (next === '{' || after === ':')) ||
    (word === 'static' && (next === 'mut' || after === ':')) ||
    (word === '_' && next === '=' && tokens[i - 1]?.word !== 'let')
  );
}

function nativeMethodSyntax(tokens, i) {
  const next = tokens[i + 1]?.word;
  const after = tokens[i + 2]?.word;
  if (
    nativeStatementStart(tokens, i, next, after) ||
    methodMacro(tokens, i) ||
    nativeArgument(tokens[i].word, next, after) ||
    (tokens[i].word === '<' && next === 'dyn') ||
    (tokens[i].word === "'" &&
      after === ':' &&
      ['while', 'loop', '{'].includes(tokens[i + 3]?.word))
  ) {
    return true;
  }
  return bindingOrRecord(tokens, i, next, after);
}

function bindingOrRecord(tokens, i, next, after) {
  if (tokens[i].word === 'let') {
    return (
      ['&', 'ref'].includes(next) ||
      (/^[A-Z]/u.test(next) && after === '=') ||
      structuredPattern(tokens, i)
    );
  }
  const previous = tokens[i - 1]?.word;
  return (
    (['(', '=', ',', '&', '|'].includes(tokens[i].word) ||
      (tokens[i].word === 'mut' && previous === '&') ||
      (tokens[i].word === ':' && previous === ':')) &&
    /^[A-Z]/u.test(next) &&
    after === '{'
  );
}

// A single unsafe value has a compact contract representation. Writes,
// statements and unsafe operands need the full block reader.
function unsafeStatements(tokens) {
  if (tokens[0]?.word === 'unsafe' && tokens.at(-1)?.word === '}') {
    return tokens.some(({ word }) =>
      ['=', ';', 'if', 'while', 'loop'].includes(word)
    );
  }
  return tokens.some(({ word }) => word === 'unsafe');
}

// The statement reader already understands pattern bindings, loops and match
// arms. Use it for complete method blocks with these forms, keeping the
// specialized contract checks on ordinary receiver updates and constructors.
function nativeMethodBlock(tokens, source, body) {
  const code = source.slice(body.start + 1, body.end - 1);
  if (
    !unsafeStatements(tokens) &&
    !branchStatements(tokens) &&
    !tokens.some(
      ({ word }, i) =>
        (word === '?' && tokens[i + 1]?.word === ';') ||
        (['|', '=', '+', '-', '*', '/', '%', '&', '^'].includes(word) &&
          tokens[i + 1]?.word === '{') ||
        nativeMethodSyntax(tokens, i) ||
        nestedRecord(code, tokens, i) ||
        (word === '|' &&
          tokens[i + 1]?.word === '-' &&
          tokens[i + 2]?.word === '>') ||
        nativeSequence(code, tokens, i)
    )
  ) {
    return undefined;
  }
  return parseNative(source, body).body;
}

// Functions can be passed by name, including in initializers above
// their declaration. Only the final name of each use path is in scope.
// Only the last component of an explicit use path binds a local name.
// A renamed import binds its alias, a wildcard does not resolve a cast.
export function importedNames(tokens) {
  const names = new Set();
  let importing = false;
  function collect(items) {
    for (const [i, { word }] of items.entries()) {
      if (
        /^[A-Za-z_]\w*$/u.test(word) &&
        !['_', 'self'].includes(word) &&
        [',', '}', ';'].includes(items[i + 1]?.word)
      ) {
        names.add(word);
      }
    }
  }
  for (const [i, token] of tokens.entries()) {
    if (token.word === 'use') {
      importing = true;
    } else if (token.word === ';') {
      if (importing) {
        collect(tokens.slice(i - 1, i + 1));
      }
      importing = false;
    } else if (importing && token.contents) {
      collect(token.contents());
    }
  }
  return names;
}

export function castsImportedName(tokens, imports) {
  if (!imports.size) {
    return false;
  }
  let importing = false;
  for (const [i, { word }] of tokens.entries()) {
    if (word === 'use' || word === ';') {
      importing = word === 'use';
    } else if (
      !importing &&
      word === 'as' &&
      imports.has(tokens[i + 1]?.word)
    ) {
      return true;
    }
  }
  return false;
}

function addModuleNames(scope, tokens) {
  let importing = false;
  for (const [i, token] of tokens.entries()) {
    if (token.word === 'use') {
      importing = true;
    } else if (token.word === ';') {
      importing = false;
    } else if (foreignNames(scope, tokens, i)) {
      continue;
    } else if (importing && token.contents) {
      addImportNames(scope, token.contents());
    } else if (
      tokens[i - 1]?.word === 'fn' ||
      (importing && tokens[i + 1]?.word === ';')
    ) {
      scope.add(token.word);
    }
  }
  return scope;
}

// Follow only projections of the receiver. A call or pointer dereference
// can provide independent mutable storage, even inside a shared method.
function receiverPlace(target) {
  switch (target?.kind) {
    case 'Name':
      return target.name === 'self' || target.name.startsWith('self.');
    case 'RattleProjection':
      return receiverPlace(target.object);
    case 'Index':
      return receiverPlace(target.array);
    case 'RattleTuple':
      return target.elements.some(receiverPlace);
    case 'RattleDeref':
      return target.operand.kind === 'Name' && target.operand.name === 'self';
    default:
      return false;
  }
}

function sharedReceiver(method, owner) {
  const { receiver } = method;
  const receiverType =
    method.receiverType ??
    (['self', 'mut self'].includes(receiver) ? owner : undefined);
  const type =
    receiverType?.name === 'Pin' ? receiverType.arguments[0] : receiverType;
  if (type?.kind === 'RattleReferenceType') {
    return ['&', '&pin const'].includes(type.mode);
  }
  return receiver.startsWith('&') && !receiver.endsWith('mut self');
}

function writesReceiver(node, canRebind) {
  if (!node || typeof node !== 'object' || node.kind === 'RattleMethod') {
    return false;
  }
  if (!canRebind && node.kind === 'Assignment' && node.name === 'self') {
    return true;
  }
  if (
    ['RattleStore', 'RattleUpdate'].includes(node.kind) &&
    receiverPlace(node.target)
  ) {
    return true;
  }
  return Object.values(node).some((child) => writesReceiver(child, canRebind));
}

export function methodBody(
  source,
  body,
  method,
  topLevel,
  constructorFields,
  { moduleTokens, owner }
) {
  if (body?.word !== '{') {
    invalid('expected method body');
  }
  const code = source.slice(body.start + 1, body.end - 1);
  const tokens = methodTokens(code, topLevel);
  const block = nativeMethodBlock(tokens, source, body);
  if (block) {
    if (
      sharedReceiver(method, owner) &&
      writesReceiver(block, method.receiver === 'mut self')
    ) {
      invalid('field update requires a mutable receiver place');
    }
    return block;
  }
  const state = methodState(method, tokens, owner);
  const { scope } = state;
  addModuleNames(scope, moduleTokens);
  const cursor = { pos: 0 };
  method.updates = [];
  while (cursor.pos < tokens.length) {
    const first = tokens[cursor.pos];
    const step = methodStep(tokens, cursor, state, 0);
    if (step) {
      attachLeading(step, first);
      method.updates.push(step);
      continue;
    }
    const expression = resultValue(
      code,
      tokens,
      cursor,
      scope,
      constructorFields
    );
    if (cursor.pos === tokens.length) {
      if (!method.result && !unitValue(expression)) {
        invalid('expected unit method body');
      }
      attachLeading(expression, first);
      return expression;
    }
    const statement = methodStatement(tokens, cursor, state, expression);
    attachLeading(statement, first);
    method.updates.push(statement);
  }
  if (
    method.result &&
    !['Return', 'RattleLoop'].includes(method.updates.at(-1)?.kind)
  ) {
    invalid('missing method result');
  }
  return { kind: 'RattleUnit' };
}

function parseNative(source, body, kinds = ['RattleBlock']) {
  const syntax = { ...languageSyntax('rattle'), preserveBorrows: true };
  const Reader = parserFor(syntax);
  const parser = new Reader(
    tokenize(source.slice(body.start, body.end), syntax),
    syntax
  );
  parser.rattleNative = true;
  const value = parser.expression();
  parser.skipNewlines();
  if (!kinds.includes(value.kind) || parser.peek().type !== 'end') {
    if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
      console.error(
        'Rattle native expression',
        value.kind,
        parser.peek().value,
        source.slice(body.start, Math.min(body.end, body.start + 120))
      );
    }
    invalid('expected a complete native expression');
  }
  return value;
}

function needsNativeStorage(source, tokens, start, i, depth) {
  if (tokens[i].word === '&') {
    return tokens[i + 1]?.word === '|';
  }
  return (
    tokens[i].word === '{' &&
    (depth > 0 ||
      (['&', 'unsafe', 'const'].includes(tokens[start].word) &&
        i === start + 1) ||
      (i >= start + 3 &&
        tokens[i - 2].word === ':' &&
        tokens[i - 3].word === ':') ||
      (i > start && nestedRecord(source, tokens, i - 1)))
  );
}

// A semicolon inside a repeat expression does not terminate storage.
// Leave simple constructors with the compact, editable field reader.
function nativeInitializer(source, tokens, start, storage) {
  const first = tokens[start]?.word;
  if (first !== '[' && !storage) {
    return undefined;
  }
  let depth = 0;
  let native = ['|', 'move', 'match', 'if', '<', "'"].includes(first);
  for (let i = start; i < tokens.length; i++) {
    const { word } = tokens[i];
    if (['(', '['].includes(word)) {
      depth++;
    } else if ([')', ']'].includes(word)) {
      if (!--depth && first === '[') {
        return native ? i + 1 : undefined;
      }
    } else if (word === ';' && !depth) {
      return native ? i : undefined;
    } else if (
      needsNativeStorage(source, tokens, start, i, depth) ||
      qualifiedInitializer(tokens, i)
    ) {
      native = true;
    }
  }
  invalid('unterminated initializer');
}

const nativeKinds = [
  'RattleTuple',
  'ArrayLiteral',
  'NewArray',
  'RustBorrow',
  'Call',
  'Invoke',
  'RattleGenericCall',
  'RattleRecord',
  'RattleBlock',
  'RattleClosure',
  'RattleRepeat',
  'RattleMatch',
  'RattleIfValue',
  'RattleInvocation',
  'RattleQualifiedValue',
  'RattleMethodCall',
  'Binary',
];

export function constantValue(source, tokens, cursor, constructorFields) {
  const block = tokens[cursor.pos];
  if (block?.word === '{') {
    cursor.pos++;
    return parseNative(source, block);
  }
  const end = nativeInitializer(source, tokens, cursor.pos, constructorFields);
  if (end) {
    cursor.pos = end;
    return {
      ...parseNative(
        source,
        { start: block.start, end: tokens[end - 1].end },
        nativeKinds
      ),
      rattleNative: true,
    };
  }
  return constructorFields
    ? resultValue(
        source,
        tokens,
        cursor,
        addModuleNames(new Set(), tokens),
        constructorFields
      )
    : methodValue(tokens, cursor, new Set());
}

export function writeConstant(value, depth) {
  if (
    (value.kind === 'RattleBlock' && !value.unsafe) ||
    (value.rattleNative && nativeKinds.includes(value.kind))
  ) {
    return nativeValue(value, depth);
  }
  return writeBody(value);
}

export function writeMethodBlock(body, depth = 1) {
  return nativeValue({ kind: 'RattleBlock', body }, depth);
}

function nativeValue(value, depth) {
  const Writer = emitterFor('rattle');
  const writer = new Writer({
    ...languageSyntax('rattle'),
    preserveBorrows: true,
  });
  writer.depth = depth;
  return writer.expression(value);
}

// The foreign ABI is a string literal. Keep it separate from the safety
// qualifier on the block and those on individual declarations.
export function externItem(
  source,
  tokens,
  pos,
  start,
  { topLevel, readMethod, constructorFields }
) {
  let index = pos + 1;
  if (tokens[index]?.word === 'crate') {
    return externCrate(source, tokens, pos, start);
  }
  const attributes = source.slice(start, tokens[pos].start).trim();
  const node = { kind: 'RattleExtern', attributes, members: [] };
  if (tokens[index]?.word.startsWith('"')) {
    node.abi = tokens[index++].word;
  }
  const block = tokens[index];
  if (block?.word !== '{') {
    invalid('expected foreign declarations');
  }
  const code = source.slice(block.start + 1, block.end - 1);
  const items = topLevel(code);
  closingComments(code, items, node);
  const cursor = { pos: 0 };
  while (cursor.pos < items.length) {
    const first = items[cursor.pos];
    const keyword = afterAttributes(items, cursor.pos);
    const { word, start: offset } = items[keyword];
    let member;
    if (word === 'type') {
      cursor.pos = keyword + 1;
      member = {
        kind: 'RattleForeignType',
        attributes: code.slice(first.start, offset).trim(),
        name: identifier(items[cursor.pos++]),
      };
      readBounds(items, cursor, member);
      expectToken(items, cursor, ';');
    } else if (word === 'static') {
      cursor.pos = keyword;
      member = readStorage(
        code,
        items,
        cursor,
        first.start,
        true,
        constructorFields
      );
    } else {
      member = readMethod(code, items, cursor, true, tokens);
    }
    validateForeign(member);
    attachLeading(member, first);
    node.members.push(member);
  }
  return { node, index };
}

function validateForeign(member) {
  if (
    (member.kind === 'RattleMethod' && !member.body && !member.receiver) ||
    (member.kind === 'RattleStorage' &&
      member.mode !== 'const' &&
      !member.value) ||
    member.kind === 'RattleForeignType'
  ) {
    return;
  }
  invalid(
    'expected foreign declaration without a body, receiver or initializer'
  );
}

export function writeExtern(node, writeMember) {
  const prefix = node.attributes ? `${node.attributes} ` : '';
  const abi = node.abi ? ` ${node.abi}` : '';
  let text = `${prefix}extern${abi} {\n`;
  for (const item of node.members) {
    validateForeign(item);
    text += writeLeading(item, '    ');
    if (item.kind === 'RattleForeignType') {
      const attrs = item.attributes ? `${item.attributes} ` : '';
      text += `    ${attrs}type ${identifier({ word: item.name })}${writeBounds(item)};\n`;
    } else {
      text += writeMember(item, item.kind === 'RattleMethod');
    }
  }
  return `${text}${writeClosing(node)}}\n`;
}

function externCrate(source, tokens, pos, start) {
  const cursor = { pos: pos + 1 };
  expectToken(tokens, cursor, 'crate');
  identifier(tokens[cursor.pos++]);
  if (tokens[cursor.pos]?.word === 'as') {
    cursor.pos++;
    identifier(tokens[cursor.pos++]);
  }
  const index = cursor.pos;
  expectToken(tokens, cursor, ';');
  const text = source.slice(start, tokens[index].start).trimEnd();
  return { node: { kind: 'Import', text }, index };
}

// Libraries can export a parameterized main or call their own builder named main.
export function libraryMain(name, tokens, close, body, attributes, inputs) {
  if (name === 'main' && attributes === 'pub' && inputs.trim() !== '(') {
    return true;
  }
  if (
    name !== 'main' ||
    tokens[close + 1]?.word !== '-' ||
    ['u8', 'ExitCode', 'Result', 'std'].includes(tokens[close + 3]?.word)
  ) {
    return false;
  }
  return tokens.some(
    (token, i) =>
      i !== body &&
      token
        .contents?.()
        .some(
          ({ word }, j, group) =>
            word === 'main' &&
            group[j + 1]?.word === '(' &&
            !['fn', '.', ':'].includes(group[j - 1]?.word)
        )
  );
}

// Ignore decimal separators in array extents and the optional comma
// of multi-element tuples. The comma in (T,) remains significant.
export function signatureKey(signature) {
  let key = '';
  const commas = [];
  for (const [word] of sourceTokens(signature ?? '')) {
    if (['(', '[', '<'].includes(word)) {
      // In fn(T,) the comma delimits parameters. In (T,) it creates a tuple.
      commas.push(Number(word === '(' && key.endsWith('fn')));
    } else if (word === ',' && commas.length) {
      commas[commas.length - 1]++;
    } else if (word === ')' && commas.pop() > 1 && key.endsWith(',')) {
      key = key.slice(0, -1);
    } else if (word === ']' || (word === '>' && !key.endsWith('-'))) {
      commas.pop();
    }
    key +=
      key.endsWith(';') && /^[0-9][0-9_]*$/u.test(word)
        ? word.replaceAll('_', '')
        : word;
  }
  return key;
}

export function routineGroups(routines) {
  // Mutually exclusive cfg branches may define the same routine.
  // Match each emitted definition to its own declaration in source order.
  const remaining = new Map();
  for (const routine of [...routines].reverse()) {
    if (!remaining.has(routine.name)) {
      remaining.set(routine.name, []);
    }
    remaining.get(routine.name).push(routine);
  }
  return remaining;
}

// Macro definitions take effect from their declaration onward. Restore
// declaration order when the scalar writer places main last.
export function orderedItems(contracts, parts, emit) {
  const structures = contracts.structures ?? [];
  const ordered =
    structures.some((n) => n.afterRoutines) ||
    contracts.routines.some(
      (n, i) => n.name === 'main' && i + 1 < contracts.routines.length
    );
  if (!ordered) {
    for (const item of structures) {
      parts.push(emit(item));
    }
  }
  const rendered = new Map();
  return {
    capture(node, initial) {
      if (ordered) {
        rendered.set(node, `${parts.splice(initial).join('').trim()}\n`);
      }
    },
    finish() {
      if (ordered) {
        parts.push(interleave(contracts, rendered, emit));
      }
    },
  };
}

function interleave(contracts, rendered, emit) {
  let index = 0;
  const items = [];
  for (const item of contracts.structures ?? []) {
    while (index < (item.afterRoutines ?? 0)) {
      if (index >= contracts.routines.length) {
        invalid('invalid macro scope');
      }
      items.push(rendered.get(contracts.routines[index++]));
    }
    items.push(emit(item));
  }
  return items
    .concat(contracts.routines.slice(index).map((r) => rendered.get(r)))
    .join('');
}

// Plain imports normally belong to the portable prelude. In a mixed
// module list they must stay beside their attributed or restricted peers.
export function orderedImports(tokens) {
  let prelude = true;
  for (const [i, token] of tokens.entries()) {
    if (['macro_rules', 'macro_use', 'extern'].includes(token.word)) {
      return true;
    }
    if (
      (i > 0 && token.leading.length) ||
      [
        '#',
        '(',
        '{',
        'struct',
        'union',
        'fn',
        'type',
        'const',
        'static',
      ].includes(token.word)
    ) {
      prelude = false;
    }
    if (
      !prelude &&
      (token.word === 'use' ||
        (token.word === 'mod' && tokens[i + 1]?.word !== 'common_library'))
    ) {
      return true;
    }
  }
  return false;
}

export function itemDocs(declaration, prelude, { leading, start }) {
  const split = prelude
    ? leading.findLastIndex(
        ({ word }) => word.startsWith('//!') || word.startsWith('/*!')
      ) + 1
    : 0;
  if (split) {
    attachLeading(prelude, { start, leading: leading.slice(0, split) });
  }
  attachLeading(declaration, { start, leading: leading.slice(split) });
  return leading[0]?.start ?? start;
}

export function isRoutine(tokens, pos, start) {
  const word = tokens[pos]?.word;
  if (word !== 'fn') {
    if (
      start !== tokens[pos]?.start &&
      !['struct', 'union', 'use', 'mod'].includes(word)
    ) {
      invalid('expected function');
    }
    return false;
  }
  return true;
}

export function importComments(tokens, erase) {
  const prelude = {};
  const pos = tokens[0]?.word === 'pub' ? 1 : 0;
  const word = tokens[pos]?.word;
  // External modules are emitted with imports. Inline modules already own
  // their documentation and erase the entire declaration in readStructure.
  if (
    tokens[0]?.leading.length &&
    (word === 'use' || (word === 'mod' && tokens[pos + 2]?.word === ';'))
  ) {
    erase(attachLeading(prelude, tokens[0]), tokens[0].start);
  }
  return prelude;
}

export function scopedItem(node, routines) {
  if (routines.length) {
    node.afterRoutines = routines.length;
  }
  return node;
}

export function documentedItem(first, tokens, scoped) {
  return scoped || (first !== tokens[0] && first.leading.length > 0);
}

let localDepth = 0;
export function localItem(code, parse) {
  if (localDepth >= 16) {
    invalid('local item nesting limit');
  }
  localDepth++;
  try {
    const { members } = parse(code, 0);
    if (members.length !== 1) {
      invalid('expected one local item');
    }
    return { kind: 'RattleLocalItem', item: members[0] };
  } finally {
    localDepth--;
  }
}

export function readStorage(
  source,
  tokens,
  cursor,
  start,
  trait,
  constructorFields
) {
  const keyword = tokens[cursor.pos++];
  const attributes = source.slice(start, keyword.start).trim();
  let mode = keyword.word;
  if (mode === 'static' && tokens[cursor.pos]?.word === 'mut') {
    cursor.pos++;
    mode = 'static mut';
  }
  const name = identifier(tokens[cursor.pos++]);
  expectToken(tokens, cursor, ':');
  const fieldType = readType(tokens, cursor);
  const item = { kind: 'RattleStorage', attributes, mode, name, fieldType };
  if ((!trait && mode === 'const') || tokens[cursor.pos]?.word === '=') {
    expectToken(tokens, cursor, '=');
    // A bare function item coerces to the declared pointer. It can also
    // come from an import outside the local expression scope.
    if (
      fieldType.kind === 'RattleCallableType' &&
      fieldType.name === 'fn' &&
      tokens[cursor.pos + 1]?.word === ';'
    ) {
      item.value = { kind: 'Name', name: identifier(tokens[cursor.pos++]) };
    } else {
      item.value = constantValue(source, tokens, cursor, constructorFields);
    }
  }
  expectToken(tokens, cursor, ';');
  return item;
}

export function writeStorage(item, trait) {
  if (
    !['const', 'static', 'static mut'].includes(item.mode) ||
    (trait && item.mode !== 'const') ||
    (!trait && item.mode === 'const' && !item.value)
  ) {
    invalid('invalid storage declaration');
  }
  const prefix = item.attributes ? `${item.attributes} ` : '';
  const value = item.value ? ` = ${writeConstant(item.value, 0)}` : '';
  return `${prefix}${item.mode} ${item.name}: ${typeText(item.fieldType)}${value};\n`;
}

// A let-else binding ends in a value. An if block ends with a brace.
export function letElse(tokens, i) {
  return tokens[i].word === 'else' && tokens[i - 1]?.word !== '}';
}

export function closureStart(tokens, i) {
  // Inferred nullary block closures must keep their native capture syntax.
  // A returned "move |x| expr" can still be a portable function value.
  if (tokens[i - 1]?.word === 'move') {
    return (
      tokens[i].word === '|' &&
      tokens[i + 1]?.word === '|' &&
      tokens[i + 2]?.word === '{'
    );
  }
  return (
    tokens[i].word === '|' &&
    ['return', '(', '[', '{', ',', ';', '=', '&', '>'].includes(
      tokens[i - 1]?.word
    )
  );
}

export function genericPath(tokens, i) {
  const { word } = tokens[i];
  if (word === 'Result') {
    return tokens[i + 1]?.word === '<';
  }
  return (
    tokens[i + 1]?.word === ':' &&
    ((word === ':' && tokens[i + 2]?.word === '<') ||
      (word === '>' && tokens[i + 2]?.word === ':'))
  );
}

export function tupleProjection(tokens, i) {
  return (
    tokens[i].word === '.' &&
    /^[0-9]/u.test(tokens[i + 1]?.word) &&
    /^(?:[A-Za-z_]|\)|\])/u.test(tokens[i - 1]?.word ?? '')
  );
}

export function blockValueStart(tokens, i) {
  if (['if', 'loop'].includes(tokens[i].word)) {
    return ['=', '(', '[', ',', 'return'].includes(tokens[i - 1]?.word);
  }
  if (tokens[i].word === "'" && tokens[i + 2]?.word === ':') {
    return ['loop', 'for', 'while', '{'].includes(tokens[i + 3]?.word);
  }
  return (
    tokens[i].word === '{' &&
    ['unsafe', 'async', 'move', 'const', '=', '(', '[', ','].includes(
      tokens[i - 1]?.word
    )
  );
}

function foreignNames(scope, tokens, i) {
  const token = tokens[i];
  if (
    token.contents &&
    (tokens[i - 1]?.word === 'extern' || tokens[i - 2]?.word === 'extern')
  ) {
    const foreign = token.contents();
    for (const [k, member] of foreign.entries()) {
      if (foreign[k - 1]?.word === 'fn') {
        scope.add(member.word);
      }
    }
    return true;
  }
  return false;
}
function qualifiedInitializer(tokens, i) {
  const word = tokens[i].word;
  return (
    (word === '<' && ['+', '-', '*', '/', '%'].includes(tokens[i - 1]?.word)) ||
    (word === 'offset_of' && nativeMacro(tokens, i))
  );
}

function addImportNames(scope, group) {
  for (const [k, item] of group.entries()) {
    if ([',', '}'].includes(group[k + 1]?.word) && /^[a-z_]/u.test(item.word)) {
      scope.add(item.word);
    }
  }
}
