// Bridge native method blocks to the statement parser and emitter.
import { tokenize } from './lexer.js';
import { parserFor } from './parser.js';
import { languageSyntax } from './languages.js';
import { emitterFor } from './emitter.js';
import { methodValue, resultValue, writeBody } from './rattle-values.js';
import {
  invalid,
  identifier,
  expectToken,
  readType,
  typeText,
} from './rattle-types.js';

export function nativeSequence(source, tokens, i) {
  const { word, end } = tokens[i];
  return (
    (['#', ']'].includes(word) && tokens[i + 1]?.word === '[') ||
    (word === 'b' && ['"', "'"].includes(source[end])) ||
    (word === 'c' && source[end] === '"') ||
    (['br', 'cr'].includes(word) && ['"', '#'].includes(source[end]))
  );
}

function nestedConstructor(tokens, i) {
  return (
    tokens[i].word === '(' &&
    /^[A-Z]/u.test(tokens[i + 1]?.word) &&
    tokens[i + 2]?.word === '{'
  );
}

// The statement reader already understands pattern bindings, loops and match
// arms. Use it for complete method blocks with these forms, keeping the
// specialized contract checks on ordinary receiver updates and constructors.
export function nativeMethodBlock(tokens, source, body) {
  const code = source.slice(body.start + 1, body.end - 1);
  if (
    !tokens.some(
      ({ word }, i) =>
        word === 'for' ||
        word === 'match' ||
        (word === '?' && tokens[i + 1]?.word === ';') ||
        (['|', '=', '+', '-', '*', '/', '%', '&', '^'].includes(word) &&
          tokens[i + 1]?.word === '{') ||
        nestedConstructor(tokens, i) ||
        (word === '|' &&
          tokens[i + 1]?.word === '-' &&
          tokens[i + 2]?.word === '>') ||
        nativeSequence(code, tokens, i)
    )
  ) {
    return undefined;
  }
  return parseBlock(source, body).body;
}

function parseBlock(source, body) {
  const syntax = { ...languageSyntax('rattle'), preserveBorrows: true };
  const Reader = parserFor(syntax);
  const parser = new Reader(
    tokenize(source.slice(body.start, body.end), syntax),
    syntax
  );
  const value = parser.expression();
  parser.skipNewlines();
  if (value.kind !== 'RattleBlock' || parser.peek().type !== 'end') {
    invalid('expected a complete method block');
  }
  return value;
}

export function constantValue(source, tokens, cursor, constructorFields) {
  const block = tokens[cursor.pos];
  if (block?.word === '{') {
    cursor.pos++;
    return parseBlock(source, block);
  }
  return constructorFields
    ? resultValue(source, tokens, cursor, new Set(), constructorFields)
    : methodValue(tokens, cursor, new Set());
}

export function writeConstant(value, depth) {
  return value.kind === 'RattleBlock' && !value.unsafe
    ? writeMethodBlock(value.body, depth)
    : writeBody(value);
}

export function writeMethodBlock(body, depth = 1) {
  const Writer = emitterFor('rattle');
  const writer = new Writer(languageSyntax('rattle'));
  writer.depth = depth;
  return writer.expression({ kind: 'RattleBlock', body });
}

export function externCrate(source, tokens, pos, start) {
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
  const ordered = structures.some((n) => n.afterRoutines);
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

export function scopedItem(node, scoped, routines) {
  if (scoped && routines.length) {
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
  if (!trait || tokens[cursor.pos]?.word === '=') {
    expectToken(tokens, cursor, '=');
    item.value = constantValue(source, tokens, cursor, constructorFields);
  }
  expectToken(tokens, cursor, ';');
  return item;
}

export function writeStorage(item, trait) {
  if (
    !['const', 'static', 'static mut'].includes(item.mode) ||
    (trait && item.mode !== 'const') ||
    (!trait && !item.value)
  ) {
    invalid('invalid storage declaration');
  }
  const prefix = item.attributes ? `${item.attributes} ` : '';
  const value = item.value ? ` = ${writeConstant(item.value, 0)}` : '';
  return `${prefix}${item.mode} ${item.name}: ${typeText(item.fieldType)}${value};\n`;
}
