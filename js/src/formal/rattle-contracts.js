// Proof clauses contain AnTT terms, not executable Rattle expressions. Keep
// their binders and propositions apart from the code sent to the scalar reader.
import {
  nativeMacro,
  readMacro,
  sourceTokens,
  writeMacro,
} from './rattle-macros.js';
import {
  invalid,
  identifier,
  expectToken,
  readType,
  typeText,
  typeParameters,
  writeTypeParameters,
  readWhere,
  writeWhere,
  readBounds,
  writeBounds,
} from './rattle-types.js';
import { readScalarSelection } from '../meta/scalar-selections.js';
import {
  methodValue,
  methodLocal,
  writeMethodStatement,
  writeBody,
  readStorage,
  writeStorage,
} from './rattle-values.js';
import { runtimeOperationSource } from './runtime-operations.js';
import {
  rattleCastType,
  rustIntegerType as integerType,
} from './type-metadata.js';

const clauses = new Set([
  'requires',
  'ensures',
  'total_if',
  'always',
  'panics_only_if',
  'canceled',
  'spec',
  'ghost',
]);
const tupleField = /\.\s*\d/u;
const typedNumber =
  /\b[0-9][0-9xobA-Fa-f_]*(?:[iu](?:8|16|32|64|128|size)|f(?:32|64))\b/u;
export const hasContracts = (source, language) =>
  language === 'rattle' &&
  (source.includes('|') ||
    tupleField.test(source) ||
    typedNumber.test(source) ||
    /(?:^|\n)\s*\/[/*][!/*]|::\s*<|>\s*::|\bfn\s+[A-Za-z_]\w*\s*<|!\s*[([{]|\bfor\s+["']|#\s*!?\s*\[|\b(?:pub\s+(?:fn|use)|unsafe|macro_rules|mod|struct|enum|type|static|const|trait|impl|where|prove|ghost|requires|ensures|total_if|always|panics_only_if|canceled|spec)\b/u.test(
      source
    )) &&
  // The query reader owns collect::<Vec<_>>() in standalone projections.
  !readScalarSelection(source, language);

const startsProof = (word, tokens) =>
  word === '{' &&
  tokens.at(-1)?.word === '!' &&
  tokens.at(-2)?.word === 'prove';

// Work in source offsets so the executable reader retains its line numbers.
// Braces in strings and comments never delimit an AnTT term or routine.
function topLevel(source, body = false) {
  const tokens = [];
  let leading = [];
  let depth = 0;
  for (const { 0: word, index: start } of sourceTokens(source)) {
    if (word.startsWith('//') || word.startsWith('/*')) {
      if (!depth && !body) {
        leading.push({ start, word });
      }
      continue;
    }
    // In a body, keep executable block boundaries but group each proof.
    if (!depth) {
      const separate = body && !startsProof(word, tokens);
      tokens.push({ word, start, end: start + word.length, leading });
      leading = [];
      if (separate) {
        continue;
      }
    }
    if (word === '{') {
      depth++;
    } else if (word === '}') {
      if (!depth) {
        invalid('unexpected closing brace');
      }
      if (!--depth) {
        tokens.at(-1).end = start + 1;
      }
    }
  }
  if (depth) {
    invalid('unclosed brace');
  }
  return tokens;
}

function proposition(source, token) {
  if (token?.word !== '{') {
    invalid('expected a braced AnTT proposition');
  }
  const term = source.slice(token.start + 1, token.end - 1).trim();
  if (!term) {
    invalid('empty AnTT proposition');
  }
  return term;
}

const quoted = (word) => /^(?:"[\s\S]*"|'[\s\S]*')$/u.test(word);

function isClause(tokens, pos) {
  const word = tokens[pos]?.word;
  return clauses.has(word) || (word === 'for' && quoted(tokens[pos + 1]?.word));
}

function readClause(source, tokens, pos) {
  const keyword = tokens[pos].word;
  const starred = tokens[pos + 1]?.word === '*';
  if (starred && keyword !== 'requires' && keyword !== 'ensures') {
    invalid('unexpected starred clause');
  }
  let index = pos + (starred ? 2 : 1);
  let binder = '';
  if (keyword === 'for') {
    binder = tokens[index++].word;
  } else if (tokens[index]?.word !== '{') {
    binder = identifier(tokens[index++]);
  }
  if (keyword === 'ghost') {
    if (!binder || tokens[index++]?.word !== ':') {
      invalid('expected ghost parameter name and colon');
    }
  }
  const term = proposition(source, tokens[index]);
  return {
    clause: { kind: 'RattleClause', keyword, starred, binder, term },
    index,
  };
}

function clauseText({ keyword, starred, binder, term }) {
  const label = binder ? ` ${binder}` : '';
  const colon = keyword === 'ghost' ? ':' : '';
  return `${keyword}${starred ? '*' : ''}${label}${colon} { ${term} }`;
}

// The scalar emitter uses i64 and f64. Retain the declared widths
// of parameters and results since an AnTT contract depends on their range.
function numericSlots(header) {
  return header.filter(
    ({ word }, i) =>
      rattleCastType(word) &&
      (header[i - 1]?.word === ':' ||
        (header[i - 1]?.word === '>' && header[i - 2]?.word === '-'))
  );
}

function checkedHeader(text, tokens, node) {
  const integers = (node.integerTypes ?? []).values();
  const reals = (node.realTypes ?? []).values();
  let cursor = tokens[1].end;
  let header =
    text.slice(tokens[0].start, cursor) +
    writeTypeParameters(node.typeParameters);
  for (const slot of numericSlots(tokens)) {
    const type = rattleCastType(slot.word);
    const expected = (type === 'integer' ? integers : reals).next().value;
    if (
      ['i64', 'f64'].includes(slot.word) &&
      rattleCastType(expected) === type
    ) {
      header += text.slice(cursor, slot.start) + expected;
      cursor = slot.end;
    }
  }
  header += text.slice(cursor, tokens.at(-1).end);
  if (node.signature !== header.replaceAll(/\s/gu, '')) {
    if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
      console.error('Rattle signature', node.signature, 'emitted', header);
    }
    invalid('signature changed during emission');
  }
  return header;
}

function routine(source, tokens, pos, start) {
  const name = identifier(tokens[pos + 1]);
  const conditions = [];
  const attributes = source.slice(start, tokens[pos].start).trim();
  const cursor = { pos: pos + 2 };
  const generics = typeParameters(tokens, cursor);
  const paramsEnd = tokens[cursor.pos - 1].end;
  let index = cursor.pos;
  while (tokens[index] && tokens[index].word !== ')') {
    index++;
  }
  index++;
  while (
    tokens[index] &&
    !['{', 'where'].includes(tokens[index].word) &&
    !isClause(tokens, index)
  ) {
    index++;
  }
  const headerEnd = tokens[index]?.start;
  const types = numericSlots(tokens.slice(cursor.pos, index)).map(
    ({ word }) => word
  );
  const integerTypes = types.filter((word) => integerType.test(word));
  const realTypes = types.filter((word) => rattleCastType(word) === 'real');
  cursor.pos = index;
  const constraints = readWhere(tokens, cursor, isClause);
  index = cursor.pos;
  while (isClause(tokens, index)) {
    const result = readClause(source, tokens, index);
    conditions.push(result.clause);
    index = result.index + 1;
  }
  if (tokens[index]?.word !== '{') {
    invalid(`expected body for ${name}`);
  }
  return {
    declaration: {
      kind: 'RattleRoutine',
      name,
      attributes,
      ...constraints,
      conditions,
      integerTypes,
      ...(realTypes.length && { realTypes }),
      ...(generics.length && { typeParameters: generics }),
      signature:
        `fn${name}${writeTypeParameters(generics)}${source.slice(paramsEnd, headerEnd)}`.replaceAll(
          /\s/gu,
          ''
        ),
    },
    paramsEnd,
    headerEnd,
    index,
  };
}

// A contracted result (e.g. usize) may determine the width of an
// unannotated counter. Keep let bindings in order, including shadowed names.
function localSlots(tokens) {
  const slots = [];
  for (const [i, token] of tokens.entries()) {
    if (token.word !== 'let' || tokens[i + 1]?.word === '(') {
      continue;
    }
    const index = i + (tokens[i + 1]?.word === 'mut' ? 2 : 1);
    const name = tokens[index];
    const type = tokens[index + 2];
    let width = 'other';
    if (tokens[index + 1]?.word === '=') {
      width = 'infer';
    } else if (
      tokens[index + 1]?.word === ':' &&
      integerType.test(type?.word) &&
      tokens[index + 3]?.word === '='
    ) {
      width = type.word;
    }
    slots.push({
      name,
      type,
      typeIndex: index + 2,
      width,
      mutable: index === i + 2,
    });
  }
  return slots;
}

function localAnnotation(tokens, pos) {
  if (tokens[pos - 1]?.word !== ':' || integerType.test(tokens[pos]?.word)) {
    return {};
  }
  const cursor = { pos };
  const fieldType = readType(tokens, cursor);
  expectToken(tokens, cursor, '=');
  return { fieldType };
}

function traceLocals(locals, slots) {
  if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
    console.error(
      'Rattle locals',
      locals.map((local) => local.name),
      'emitted',
      slots.map(({ name }) => name.word)
    );
  }
}

function writeLocals(code, locals) {
  const slots = localSlots(topLevel(code, true));
  traceLocals(locals, slots);
  if (slots.length !== locals.length) {
    invalid('local binding count changed during emission');
  }
  let result = '';
  let cursor = 0;
  for (const [index, { name, type, width }] of slots.entries()) {
    const local = locals[index];
    if (name.word !== local.name) {
      invalid('local binding renamed during emission');
    }
    if (local.mutable && !slots[index].mutable) {
      result += `${code.slice(cursor, name.start)}mut `;
      cursor = name.start;
    }
    if (width === 'infer' && local.fieldType) {
      result += `${code.slice(cursor, name.end)}: ${typeText(local.fieldType)}`;
      cursor = name.end;
    }
    if (width === 'i64' && local.width !== 'other') {
      if (local.width !== 'infer' && !integerType.test(local.width)) {
        invalid('invalid local integer width');
      }
      result += code.slice(cursor, name.end);
      if (local.width !== 'infer') {
        result += `: ${local.width}`;
      }
      cursor = type.end;
    }
  }
  return result + code.slice(cursor);
}

// Attach each claim to the executable boundaries since the preceding claim.
// This distinguishes a proof before a branch from one inside the branch.
const boundary = (word) => ['{', '}', ';'].includes(word);

function readProofs(source, body, declaration, erase) {
  const code = source.slice(body.start, body.end);
  if (!code.includes('prove') && !code.includes('let')) {
    return;
  }
  const tokens = topLevel(code, true);
  const locals = localSlots(tokens);
  if (locals.length) {
    declaration.locals = locals.map(({ name, width, mutable, typeIndex }) => ({
      kind: 'RattleBinding',
      ...localAnnotation(tokens, typeIndex),
      name: name.word,
      width,
      ...(mutable && { mutable }),
    }));
  }
  const proofs = [];
  let after = '';
  for (let i = 0; i < tokens.length; i++) {
    const { word, start } = tokens[i];
    if (boundary(word)) {
      after += word;
    } else if (word === 'prove' && tokens[i + 1]?.word === '!') {
      if (!boundary(tokens[i - 1]?.word) || tokens[i + 3]?.word !== ';') {
        invalid('expected standalone prove! { ... };');
      }
      const term = proposition(code, tokens[i + 2]);
      proofs.push({ kind: 'RattleProof', after, term });
      after = '';
      i += 3;
      erase(body.start + start, body.start + tokens[i].end);
    }
  }
  if (proofs.length) {
    declaration.proofs = proofs;
  }
}

function writeProofs(code, proofs) {
  const marks = topLevel(code, true).filter(({ word }) => boundary(word));
  const parts = [];
  let pos = 0;
  let cursor = 0;
  let depth = 0;
  for (const { after, term } of proofs) {
    for (const expected of after) {
      if (marks[pos++]?.word !== expected) {
        invalid('proof position changed during emission');
      }
      depth += Number(expected === '{') - Number(expected === '}');
    }
    if (depth < 1) {
      invalid('proof outside function body');
    }
    const end = marks[pos - 1].end;
    parts.push(
      code.slice(cursor, end),
      '\n',
      '    '.repeat(depth),
      `prove! { ${term} };`
    );
    cursor = end;
  }
  return parts.join('') + code.slice(cursor);
}

function afterAttributes(tokens, pos) {
  if (tokens[pos]?.word === '#' && tokens[pos + 1]?.word === '!') {
    invalid('crate attributes must precede items');
  }
  while (tokens[pos]?.word === '#' && tokens[pos + 1]?.word === '[') {
    pos += 2;
    while (tokens[pos] && tokens[pos].word !== ']') {
      pos++;
    }
    if (!tokens[pos++]) {
      invalid('unclosed attribute');
    }
  }
  if (tokens[pos]?.word === 'pub') {
    pos++;
  }
  return pos + Number(tokens[pos]?.word === 'unsafe');
}

function runtimeField(members, cursor, name, keyword) {
  const field = {
    kind: 'RattleField',
    name,
    visibility: keyword === 'pub' ? keyword : '',
  };
  const type = readType(members, cursor);
  if (type.kind === 'RattleNamedType' && !type.arguments.length) {
    field.spelling = type.name;
  } else {
    field.fieldType = type;
  }
  return field;
}

// Invariants belong to the type. They never occupy a runtime field slot.
function readFields(code, members) {
  const names = new Set();
  const fields = [];
  let i = 0;
  while (i < members.length) {
    const keyword = members[i].word;
    if (keyword === 'pub' || keyword === 'ghost') {
      i++;
    }
    const field = identifier(members[i++]);
    if (names.has(field) || members[i++]?.word !== ':') {
      invalid('duplicate or malformed struct field');
    }
    names.add(field);
    if (keyword === 'ghost') {
      const term = proposition(code, members[i++]);
      fields.push({ kind: 'RattleGhostField', name: field, term });
    } else {
      const cursor = { pos: i };
      fields.push(runtimeField(members, cursor, field, keyword));
      i = cursor.pos;
    }
    if (i < members.length && members[i++].word !== ',') {
      invalid('expected comma between fields');
    }
  }
  return fields;
}

function writeTupleField(field, index) {
  if (field.kind !== 'RattleField' || field.name !== String(index)) {
    invalid('unexpected positional field');
  }
  const prefix = field.visibility ? `${field.visibility} ` : '';
  return (
    prefix + (field.fieldType ? typeText(field.fieldType) : field.spelling)
  );
}

function beforeBody(node, indent = '') {
  return node.conditions?.length || node.predicates?.length
    ? `\n${indent}`
    : ' ';
}

function writeStructure(node) {
  const { name, attributes, fields, parameters, shape } = node;
  const suffix = writeTypeParameters(parameters);
  const prefix = attributes ? `${attributes} ` : '';
  const label = name + suffix;
  if (node.kind === 'RattleTypeAlias') {
    return `${prefix}type ${label}${writeWhere(node, '', true)} = ${typeText(
      node.value
    )};\n`;
  }
  if (node.kind === 'RattleEnum') {
    const items = node.variants.map(writeVariant).join('');
    return `${prefix}enum ${label}${writeWhere(node)}${beforeBody(node)}{\n${
      items
    }}\n`;
  }
  const head = `${prefix}struct ${label}`;
  if (shape === 'tuple') {
    return `${head}(${fields.map(writeTupleField).join(', ')})${writeWhere(node, '', true)};\n`;
  }
  if (shape === 'unit' && !fields.length) {
    return `${head}${writeWhere(node, '', true)};\n`;
  }
  if (shape !== undefined) {
    invalid('unexpected struct shape');
  }
  const parts = [`${head}${writeWhere(node)}${beforeBody(node)}{\n`];
  for (const field of fields) {
    if (field.kind === 'RattleGhostField') {
      parts.push(`    ghost ${field.name}: { ${field.term} },\n`);
    } else if (field.kind === 'RattleField') {
      const prefix = field.visibility ? `${field.visibility} ` : '';
      parts.push(
        `    ${prefix}${field.name}: ${field.fieldType ? typeText(field.fieldType) : field.spelling},\n`
      );
    } else {
      invalid('unexpected struct field');
    }
  }
  return `${parts.join('')}}\n`;
}

function isGhostImport(tokens, pos) {
  return tokens[pos].word === 'ghost' && tokens[pos + 1]?.word === '{';
}

function tupleFields(tokens, cursor) {
  cursor.pos++;
  const fields = [];
  while (tokens[cursor.pos]?.word !== ')') {
    const keyword = tokens[cursor.pos]?.word;
    if (keyword === 'pub') {
      cursor.pos++;
    }
    fields.push(runtimeField(tokens, cursor, String(fields.length), keyword));
    if (tokens[cursor.pos]?.word !== ')') {
      expectToken(tokens, cursor, ',');
    }
  }
  cursor.pos++;
  return fields;
}

function variants(code) {
  const tokens = topLevel(code);
  const cursor = { pos: 0 };
  const values = [];
  const names = new Set();
  while (cursor.pos < tokens.length) {
    const first = tokens[cursor.pos++];
    const name = identifier(first);
    if (names.has(name)) {
      invalid('duplicate variant');
    }
    names.add(name);
    const item = { kind: 'RattleVariant', name, shape: 'unit', fields: [] };
    attachLeading(item, first);
    const body = tokens[cursor.pos];
    if (body?.word === '(') {
      item.shape = 'tuple';
      item.fields = tupleFields(tokens, cursor);
    } else if (body?.word === '{') {
      const content = code.slice(body.start + 1, body.end - 1);
      item.shape = 'record';
      item.fields = readFields(content, topLevel(content));
      cursor.pos++;
    }
    if (cursor.pos < tokens.length) {
      expectToken(tokens, cursor, ',');
    }
    values.push(item);
  }
  return values;
}

function writeVariant(variant) {
  if (variant.kind !== 'RattleVariant') {
    invalid('expected enum variant');
  }
  const { shape, fields, name } = variant;
  const start = `${writeLeading(variant, '    ')}    ${name}`;
  if (shape === 'tuple') {
    if (fields.some((field) => field.visibility)) {
      invalid('unexpected variant field');
    }
    return `${start}(${fields.map(writeTupleField).join(', ')}),\n`;
  }
  if (shape === 'record') {
    const entries = fields.map((field) => {
      if (field.kind !== 'RattleField' || field.visibility) {
        invalid('unexpected variant field');
      }
      return `${field.name}: ${
        field.fieldType ? typeText(field.fieldType) : field.spelling
      }`;
    });
    return `${start} { ${entries.join(', ')} },\n`;
  }
  if (shape !== 'unit' || fields.length) {
    invalid('unexpected enum variant shape');
  }
  return `${start},\n`;
}

function readStruct(source, tokens, pos, start) {
  const keyword = tokens[pos]?.word;
  if (!['struct', 'enum', 'type'].includes(keyword)) {
    return undefined;
  }
  const cursor = { pos: pos + 2 };
  const parameters = typeParameters(tokens, cursor);
  const constraints = readWhere(tokens, cursor, isClause);
  const body = tokens[cursor.pos];
  const name = identifier(tokens[pos + 1]);
  const attributes = source.slice(start, tokens[pos].start).trim();
  const header = { name, attributes, parameters, ...constraints };
  if (keyword === 'type') {
    expectToken(tokens, cursor, '=');
    const value = readType(tokens, cursor);
    expectToken(tokens, cursor, ';');
    return {
      index: cursor.pos - 1,
      node: { kind: 'RattleTypeAlias', ...header, value },
    };
  }
  if (keyword === 'enum') {
    expectToken(tokens, cursor, '{');
    const items = variants(source.slice(body.start + 1, body.end - 1));
    return {
      index: cursor.pos - 1,
      node: { kind: 'RattleEnum', ...header, variants: items },
    };
  }
  if (!['{', '(', ';'].includes(body?.word)) {
    return undefined;
  }
  const node = { kind: 'RattleStruct', ...header, fields: [] };
  if (body.word === '{') {
    const code = source.slice(body.start + 1, body.end - 1);
    node.fields = readFields(code, topLevel(code));
  } else if (body.word === '(') {
    node.shape = 'tuple';
    if (node.predicates) {
      invalid('expected tuple fields before where');
    }
    node.fields = tupleFields(tokens, cursor);
    Object.assign(node, readWhere(tokens, cursor, isClause));
    if (tokens[cursor.pos]?.word !== ';') {
      invalid('expected semicolon after tuple struct');
    }
  } else {
    node.shape = 'unit';
  }
  return { index: cursor.pos, node };
}

// Ghost declarations in a trait give types, whereas the corresponding
// implementation gives values. A constructor's body remains executable.
function constructorFields(code, body, scope) {
  const tokens = topLevel(code.slice(body.start + 1, body.end - 1));
  const fields = [];
  const names = new Set();
  const cursor = { pos: 0 };
  while (cursor.pos < tokens.length) {
    const name = identifier(tokens[cursor.pos++]);
    if (names.has(name)) {
      invalid('duplicate initializer');
    }
    names.add(name);
    const shorthand = tokens[cursor.pos]?.word !== ':';
    if (!shorthand) {
      cursor.pos++;
    }
    const value = shorthand ? name : tokens[cursor.pos++]?.word;
    if (!scope.has(value) && !/^[0-9]+$/u.test(value)) {
      invalid('expected integer or argument initializer');
    }
    fields.push({
      kind: 'RattleInitializer',
      name,
      value,
      ...(shorthand && { shorthand: true }),
    });
    if (cursor.pos < tokens.length) {
      expectToken(tokens, cursor, ',');
    }
  }
  return fields;
}

function methodReceiver(tokens, cursor) {
  if (tokens[cursor.pos]?.word === 'self') {
    cursor.pos++;
    return 'self';
  }
  if (tokens[cursor.pos]?.word === '&') {
    const type = readType(tokens, cursor);
    const { element } = type;
    if (
      element.kind !== 'RattleNamedType' ||
      element.name !== 'self' ||
      element.arguments.length
    ) {
      invalid('expected self');
    }
    return typeText(type);
  }
  return '';
}

function methodInputs(tokens, cursor) {
  const receiver = methodReceiver(tokens, cursor);
  const parameters = [];
  const names = new Set();
  while (tokens[cursor.pos]?.word !== ')') {
    if (receiver || parameters.length) {
      expectToken(tokens, cursor, ',');
      if (tokens[cursor.pos]?.word === ')') {
        break;
      }
    }
    const name = identifier(tokens[cursor.pos++]);
    if (name === 'self' || names.has(name)) {
      invalid('invalid method parameter');
    }
    names.add(name);
    expectToken(tokens, cursor, ':');
    parameters.push({
      kind: 'RattleParameter',
      name,
      fieldType: readType(tokens, cursor),
    });
  }
  return { receiver, parameters };
}

function receiverPlace(node) {
  if (node.kind === 'RattleDeref') {
    const { operand } = node;
    return operand.kind === 'Name'
      ? operand.name === 'self'
      : receiverPlace(operand);
  }
  if (node.kind === 'Index') {
    return receiverPlace(node.array);
  }
  return (
    node.kind === 'RattleProjection' &&
    (!node.object || receiverPlace(node.object))
  );
}

function methodStatement(tokens, cursor, scope, receiver, target) {
  if (
    tokens[cursor.pos]?.word === ';' &&
    ['RattleInvocation', 'RattleGenericCall', 'Invoke'].includes(target.kind)
  ) {
    cursor.pos++;
    return { kind: 'Evaluate', expression: target };
  }
  if (!receiver.endsWith('mut self') || !receiverPlace(target)) {
    invalid('field update requires a mutable receiver place');
  }
  let operator = tokens[cursor.pos++]?.word;
  if (['+', '-', '*', '/', '%'].includes(operator)) {
    expectToken(tokens, cursor, '=');
    operator += '=';
  } else if (operator !== '=') {
    invalid('expected assignment');
  }
  const value = methodValue(tokens, cursor, scope);
  expectToken(tokens, cursor, ';');
  return { kind: 'RattleUpdate', target, operator, value };
}

function traceMethod(method, tokens) {
  if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
    console.error(
      'Rattle method',
      method.name,
      tokens
        .slice(0, 24)
        .map((t) => t.word)
        .join(' ')
    );
  }
}

function methodBody(source, body, method) {
  if (body?.word !== '{') {
    invalid('expected method body');
  }
  const code = source.slice(body.start + 1, body.end - 1);
  // Keep field initializers grouped, but expose branch delimiters to the expression reader.
  let tokens = topLevel(code);
  if (tokens.some(({ word }) => word === 'if')) {
    tokens = topLevel(code, true);
  }
  traceMethod(method, tokens);
  const scope = new Set(method.parameters.map((p) => p.name));
  if (method.receiver) {
    scope.add('self');
  }
  const cursor = { pos: 0 };
  method.updates = [];
  while (cursor.pos < tokens.length) {
    if (tokens[cursor.pos].word === 'let') {
      method.updates.push(methodLocal(tokens, cursor, scope));
      continue;
    }
    if (
      method.result &&
      tokens.length === cursor.pos + 2 &&
      tokens[cursor.pos + 1].word === '{'
    ) {
      return {
        kind: 'RattleConstruction',
        name: identifier(tokens[cursor.pos]),
        fields: constructorFields(code, tokens[cursor.pos + 1], scope),
      };
    }
    const expression = methodValue(tokens, cursor, scope);
    if (cursor.pos === tokens.length) {
      if (
        !method.result &&
        ![
          'RattleInvocation',
          'RattleGenericCall',
          'Invoke',
          'RattleUnitLiteral',
        ].includes(expression.kind)
      ) {
        invalid('expected unit method body');
      }
      return expression;
    }
    method.updates.push(
      methodStatement(tokens, cursor, scope, method.receiver, expression)
    );
  }
  if (method.result) {
    invalid('missing method result');
  }
  return { kind: 'RattleUnit' };
}

function readMethod(code, tokens, cursor, trait) {
  const start = tokens[cursor.pos].start;
  cursor.pos = afterAttributes(tokens, cursor.pos);
  const attributes = code.slice(start, tokens[cursor.pos]?.start).trim();
  expectToken(tokens, cursor, 'fn');
  const name = identifier(tokens[cursor.pos++]);
  const generics = typeParameters(tokens, cursor);
  expectToken(tokens, cursor, '(');
  const inputs = methodInputs(tokens, cursor);
  expectToken(tokens, cursor, ')');
  let result;
  if (tokens[cursor.pos]?.word === '-') {
    cursor.pos++;
    expectToken(tokens, cursor, '>');
    result = readType(tokens, cursor);
  }
  const constraints = readWhere(tokens, cursor, isClause);
  const conditions = [];
  while (isClause(tokens, cursor.pos)) {
    const item = readClause(code, tokens, cursor.pos);
    conditions.push(item.clause);
    cursor.pos = item.index + 1;
  }
  const node = {
    kind: 'RattleMethod',
    attributes,
    name,
    ...(generics.length && { typeParameters: generics }),
    ...inputs,
    ...constraints,
    ...(result && { result }),
    conditions,
  };
  if (trait && tokens[cursor.pos]?.word === ';') {
    cursor.pos++;
  } else {
    node.body = methodBody(code, tokens[cursor.pos++], node);
  }
  return node;
}

function readMembers(code, trait) {
  const tokens = topLevel(code);
  const members = [];
  const names = new Set();
  const cursor = { pos: 0 };
  while (cursor.pos < tokens.length) {
    let item;
    const first = tokens[cursor.pos];
    const pos = afterAttributes(tokens, cursor.pos);
    if (tokens[pos]?.word === 'const') {
      cursor.pos = pos;
      item = readStorage(code, tokens, cursor, first.start, trait);
    } else if (first.word === 'type') {
      cursor.pos++;
      item = {
        kind: 'RattleAssociatedType',
        name: identifier(tokens[cursor.pos++]),
      };
      const parameters = typeParameters(tokens, cursor);
      if (parameters.length) {
        item.parameters = parameters;
      }
      if (trait) {
        readBounds(tokens, cursor, item);
      } else {
        expectToken(tokens, cursor, '=');
        item.value = readType(tokens, cursor);
      }
      Object.assign(item, readWhere(tokens, cursor, isClause));
      expectToken(tokens, cursor, ';');
    } else if (first.word === 'ghost') {
      cursor.pos++;
      const name = identifier(tokens[cursor.pos++]);
      expectToken(tokens, cursor, trait ? ':' : '=');
      const term = proposition(code, tokens[cursor.pos++]);
      expectToken(tokens, cursor, ';');
      item = { kind: 'RattleAssociatedGhost', name, term };
    } else {
      item = readMethod(code, tokens, cursor, trait);
    }
    if (names.has(item.name)) {
      invalid('duplicate associated member');
    }
    attachLeading(item, first);
    names.add(item.name);
    members.push(item);
  }
  return members;
}

function readAssociated(source, tokens, pos, start) {
  const word = tokens[pos]?.word;
  const attributes = source.slice(start, tokens[pos].start).trim();
  const trait = word === 'trait';
  const cursor = { pos: pos + 1 };
  const node = trait
    ? {
        kind: 'RattleTrait',
        attributes,
        name: identifier(tokens[cursor.pos++]),
      }
    : { kind: 'RattleImpl', attributes };
  node.parameters = typeParameters(tokens, cursor);
  if (trait) {
    readBounds(tokens, cursor, node);
  } else {
    node.owner = readType(tokens, cursor);
    if (tokens[cursor.pos]?.word === 'for') {
      cursor.pos++;
      node.traitType = node.owner;
      node.owner = readType(tokens, cursor);
    }
    if (tokens[cursor.pos]?.word === 'as') {
      cursor.pos++;
      node.alias = identifier(tokens[cursor.pos++]);
    }
  }
  Object.assign(node, readWhere(tokens, cursor, isClause));
  const body = tokens[cursor.pos];
  if (body?.word !== '{') {
    invalid('expected associated members');
  }
  node.members = readMembers(source.slice(body.start + 1, body.end - 1), trait);
  return { index: cursor.pos, node };
}

function writeMember(item, trait) {
  if (item.kind === 'RattleStorage') {
    return `    ${writeStorage(item, trait)}`;
  }
  if (item.kind === 'RattleAssociatedType') {
    if (trait ? item.value : !item.value || item.bounds?.length) {
      invalid('unexpected associated type definition');
    }
    const suffix = trait ? writeBounds(item) : ` = ${typeText(item.value)}`;
    return `    type ${item.name}${writeTypeParameters(item.parameters)}${suffix}${writeWhere(item, '    ', true)};\n`;
  }
  if (item.kind === 'RattleAssociatedGhost') {
    return `    ghost ${item.name}${trait ? ':' : ' ='} { ${item.term} };\n`;
  }
  if (item.kind !== 'RattleMethod') {
    invalid('unexpected associated member');
  }
  return writeMethod(item, trait);
}

function writeMethod(item, trait) {
  const prefix = item.attributes ? `${item.attributes} ` : '';
  const inputs = item.receiver ? [item.receiver] : [];
  for (const p of item.parameters ?? []) {
    inputs.push(`${p.name}: ${typeText(p.fieldType)}`);
  }
  const params = writeTypeParameters(item.typeParameters);
  let text = `    ${prefix}fn ${item.name}${params}(${inputs.join(', ')})`;
  if (item.result) {
    text += ` -> ${typeText(item.result)}`;
  }
  text += writeWhere(item, '    ', !item.body && !item.conditions.length);
  for (const clause of item.conditions) {
    text += `\n        ${clauseText(clause)}`;
  }
  if (!item.body && trait) {
    return `${text};\n`;
  }
  const statements = (item.updates ?? []).map(writeMethodStatement);
  if (item.body.kind !== 'RattleUnit') {
    statements.push(writeBody(item.body));
  }
  const lines = statements.map((line) => `\n        ${line}`).join('');
  return `${text}${beforeBody(item, '    ')}{${lines}\n    }\n`;
}

function writeAssociated(node) {
  const trait = node.kind === 'RattleTrait';
  const prefix = node.attributes ? `${node.attributes} ` : '';
  const params = writeTypeParameters(node.parameters);
  const target = node.traitType ? `${typeText(node.traitType)} for ` : '';
  const alias = node.alias ? ` as ${identifier({ word: node.alias })}` : '';
  const header = trait
    ? `trait ${node.name}${params}${writeBounds(node)}`
    : `impl${params} ${target}${typeText(node.owner)}${alias}`;
  const body = node.members
    .map((member) => writeLeading(member, '    ') + writeMember(member, trait))
    .join('');
  return `${prefix}${header}${writeWhere(node)}${beforeBody(node)}{\n${body}}\n`;
}

function readModule(source, tokens, pos, start, depth) {
  if (depth >= 32) {
    invalid('module nesting limit');
  }
  const name = identifier(tokens[pos + 1]);
  const attributes = source.slice(start, tokens[pos].start).trim();
  const body = tokens[pos + 2];
  const code = source.slice(body.start + 1, body.end - 1);
  const items = topLevel(code);
  const { crateAttributes, firstItem } = readCratePrefix(items, () => {});
  const members = [];
  const cursor = { pos: firstItem };
  while (cursor.pos < items.length) {
    const first = items[cursor.pos];
    const i = afterAttributes(items, cursor.pos);
    const item = readStructure(code, items, i, first.start, depth + 1);
    if (item) {
      cursor.pos = item.index + 1;
    }
    const member = item?.node ?? readMethod(code, items, cursor, false);
    if (member.receiver) {
      invalid('receiver outside impl or trait');
    }
    attachLeading(member, first);
    members.push(member);
  }
  return {
    node: { kind: 'RattleModule', name, attributes, crateAttributes, members },
    index: pos + 2,
  };
}

function readStructure(source, tokens, pos, start, depth = 0) {
  const word = tokens[pos]?.word;
  if (word === 'static' || word === 'const') {
    const cursor = { pos };
    const node = readStorage(source, tokens, cursor, start, false);
    return { node, index: cursor.pos - 1 };
  }
  if (word === 'trait' || word === 'impl') {
    return readAssociated(source, tokens, pos, start);
  }
  if (word === 'mod' && tokens[pos + 2]?.word === '{') {
    return readModule(source, tokens, pos, start, depth);
  }
  return (
    readStruct(source, tokens, pos, start) ??
    readMacro(source, tokens, pos, start)
  );
}

function writeItem(node) {
  if (node.kind === 'RattleStorage') {
    return writeStorage(node, false);
  }
  if (node.kind === 'RattleMacro' || node.kind === 'RattleMacroItem') {
    return writeMacro(node);
  }
  if (node.kind === 'RattleMethod') {
    return writeMember(node, false);
  }
  if (node.kind === 'RattleModule') {
    const prefix = node.attributes ? `${node.attributes} ` : '';
    const attrs = node.crateAttributes
      .map((attr) => writeLeading(attr) + writeCrateAttribute(attr))
      .join('');
    const members = node.members
      .map((member) => writeLeading(member) + writeItem(member))
      .join('');
    return `${prefix}mod ${node.name} {
${attrs}${members}}
`;
  }
  if (['RattleStruct', 'RattleEnum', 'RattleTypeAlias'].includes(node.kind)) {
    return writeStructure(node);
  }
  if (node.kind === 'RattleTrait' || node.kind === 'RattleImpl') {
    return writeAssociated(node);
  }
  return invalid('unexpected declaration');
}

// Inner attributes set the crate defaults even for routines with no clauses.
// Keep their order ahead of imports and separate from item attributes.
function readCrateAttribute(tokens, cursor) {
  cursor.pos += 2;
  expectToken(tokens, cursor, '[');
  const name = identifier(tokens[cursor.pos++]);
  const args = [];
  if (tokens[cursor.pos]?.word === '(') {
    cursor.pos++;
    for (;;) {
      const value = tokens[cursor.pos++];
      args.push(
        value?.word.startsWith('"') && value.word.length > 1
          ? value.word
          : identifier(value)
      );
      if (tokens[cursor.pos]?.word !== ',') {
        break;
      }
      cursor.pos++;
    }
    expectToken(tokens, cursor, ')');
  }
  expectToken(tokens, cursor, ']');
  return { kind: 'RattleCrateAttribute', name, arguments: args };
}

function writeCrateAttribute({ name, arguments: args }) {
  const parameters = args.length ? `(${args.join(', ')})` : '';
  return `#![${name}${parameters}]\n`;
}

// Take comments with declarations that are removed from executable input.
// Preserve spaces and the extra slash or bang that distinguishes doc comments.
function attachLeading(node, { start, leading }) {
  if (!leading.length) {
    return start;
  }
  node.leadingComments = leading.map(({ word }) =>
    word.startsWith('/*')
      ? { kind: 'Comment', text: word.slice(2, -2), block: true }
      : { kind: 'Comment', text: word.slice(2) }
  );
  return leading[0].start;
}

function writeLeading({ leadingComments = [] }, indent = '') {
  return leadingComments
    .map(
      ({ text, block }) => indent + (block ? `/*${text}*/\n` : `//${text}\n`)
    )
    .join('');
}

function readCratePrefix(tokens, erase) {
  const crateAttributes = [];
  const prefix = { pos: 0 };
  while (
    tokens[prefix.pos]?.word === '#' &&
    tokens[prefix.pos + 1]?.word === '!'
  ) {
    const first = tokens[prefix.pos];
    const attr = readCrateAttribute(tokens, prefix);
    crateAttributes.push(attr);
    erase(attachLeading(attr, first), tokens[prefix.pos - 1].end);
  }
  return { crateAttributes, firstItem: prefix.pos };
}

function tupleProjection(tokens, i) {
  return (
    tokens[i].word === '.' &&
    /^[0-9]/u.test(tokens[i + 1]?.word) &&
    /^(?:[A-Za-z_]|\)|\])/u.test(tokens[i - 1]?.word ?? '')
  );
}

function closureStart(tokens, i) {
  return (
    tokens[i].word === '|' &&
    ['return', '(', '[', '{', ',', ';', '=', '&', '>'].includes(
      tokens[i - 1]?.word
    )
  );
}

// Qualified slice calls and macro calls can occur without attributes or imports.
// Ignore examples in comments and strings when choosing the native writer.
function hasNativeCalls(source) {
  if (
    !source.includes('|') &&
    !source.includes('!') &&
    !source.includes('<') &&
    !tupleField.test(source) &&
    !typedNumber.test(source)
  ) {
    return false;
  }
  const tokens = topLevel(source, true);
  return tokens.some(
    ({ word }, i) =>
      (/^\d/u.test(word) && typedNumber.test(word)) ||
      tupleProjection(tokens, i) ||
      closureStart(tokens, i) ||
      nativeMacro(tokens, i) ||
      (word === ':' &&
        tokens[i + 1]?.word === ':' &&
        tokens[i + 2]?.word === '<') ||
      (word === '>' &&
        tokens[i + 1]?.word === ':' &&
        tokens[i + 2]?.word === ':')
  );
}

// A library can consist entirely of modules and re-exports. Retain the
// absence of main without treating generated runtime imports as contracts.
function needsNativeWriter(tokens, routines, parts) {
  if (parts.length) {
    return true;
  }
  return (
    !routines.some((fn) => fn.name === 'main') &&
    tokens.some(
      ({ word }, i) =>
        (word === 'mod' && tokens[i + 1]?.word !== 'common_library') ||
        (word === 'pub' && tokens[i + 1]?.word === 'use')
    )
  );
}

function importComments(tokens, erase) {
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

function routineDocs(declaration, prelude, { leading, start }, erase) {
  if (
    !leading.some(
      ({ word }) =>
        word.startsWith('//!') ||
        word.startsWith('///') ||
        word.startsWith('/*!') ||
        word.startsWith('/**')
    )
  ) {
    return;
  }
  const split = prelude
    ? leading.findLastIndex(
        ({ word }) => word.startsWith('//!') || word.startsWith('/*!')
      ) + 1
    : 0;
  if (split) {
    attachLeading(prelude, { start, leading: leading.slice(0, split) });
  }
  attachLeading(declaration, { start, leading: leading.slice(split) });
  erase(leading[0].start, start);
}

function readRoutine(source, tokens, pos, first, erase, prelude) {
  const { start } = first;
  const { declaration, paramsEnd, headerEnd, index } = routine(
    source,
    tokens,
    pos,
    start
  );
  routineDocs(declaration, prelude, first, erase);
  if (declaration.attributes) {
    erase(start, tokens[pos].start);
  }
  if (declaration.typeParameters) {
    erase(tokens[pos + 2].start, paramsEnd);
  }
  if (declaration.conditions.length || declaration.predicates) {
    erase(headerEnd, tokens[index].start);
  }
  readProofs(source, tokens[index], declaration, erase);
  return { declaration, index };
}

export function readContracts(source, syntax) {
  if (!hasContracts(source, syntax.id)) {
    return undefined;
  }
  // A verified runtime helper owns its attributes. Changing even a cfg
  // line prevents the executable reader from recognizing the definition.
  const { definitions, source: executable } = runtimeOperationSource(
    source,
    syntax
  );
  const tokens = topLevel(source).filter(
    (t) =>
      !definitions.some(([start, end]) => t.start >= start && t.start < end)
  );
  const routines = [];
  const ghosts = [];
  const structures = [];
  const parts = [];
  let cursor = 0;
  const erase = (start, end) => {
    parts.push(
      source.slice(cursor, start),
      source.slice(start, end).replaceAll(/[^\n]/gu, ' ')
    );
    cursor = end;
  };
  const { crateAttributes, firstItem } = readCratePrefix(tokens, erase);
  const prelude = importComments(tokens, erase);
  for (let pos = firstItem; pos < tokens.length; pos++) {
    const first = tokens[pos];
    const { start } = first;
    if (isGhostImport(tokens, pos)) {
      const ghost = {
        kind: 'RattleImport',
        term: proposition(source, tokens[pos + 1]),
      };
      ghosts.push(ghost);
      if (tokens[pos + 2]?.word !== ';') {
        invalid('expected semicolon after ghost import');
      }
      pos += 2;
      erase(attachLeading(ghost, first), tokens[pos].end);
      continue;
    }
    pos = afterAttributes(tokens, pos);
    const structure = readStructure(source, tokens, pos, start);
    if (structure) {
      structures.push(structure.node);
      pos = structure.index;
      erase(attachLeading(structure.node, first), tokens[pos].end);
      continue;
    }
    const word = tokens[pos]?.word;
    if (word !== 'fn') {
      if (
        start !== tokens[pos]?.start &&
        !['struct', 'use', 'mod'].includes(word)
      ) {
        invalid('expected function');
      }
      continue;
    }
    const { declaration, index } = readRoutine(
      source,
      tokens,
      pos,
      first,
      erase,
      first === tokens[0] ? prelude : undefined
    );
    routines.push(declaration);
    pos = index;
  }
  if (
    !needsNativeWriter(tokens, routines, parts) &&
    !hasNativeCalls(executable)
  ) {
    return undefined;
  }
  return {
    code: parts.join('') + source.slice(cursor),
    contracts: {
      kind: 'RattleContracts',
      ...prelude,
      crateAttributes,
      ghosts,
      routines,
      structures,
    },
  };
}

export function requireContracts(meta, target) {
  if (meta.rattle && target !== 'rattle') {
    invalid(
      `cannot preserve AnTT obligations or native Rattle syntax in ${target}`
    );
  }
}

function writeRoutineBody(body, node) {
  const code = node.locals ? writeLocals(body, node.locals) : body;
  return node.proofs ? writeProofs(code, node.proofs) : code;
}

function nativeImports(native, imports = []) {
  return native
    ? imports
        .filter((line) => /^(?:pub )?(?:use|mod) /u.test(line))
        .map((line) => `${line};\n`)
    : [];
}

export function writeContracts(
  text,
  { rattle: contracts, imports, rattleLibrary },
  native
) {
  const uses = nativeImports(native, imports);
  if (!contracts) {
    const code = uses.join('') + text;
    return native && rattleLibrary ? removeEmptyMain(code) : code;
  }
  const remaining = new Map(
    contracts.routines.map((node) => [node.name, node])
  );
  const main = remaining.has('main');
  const tokens = topLevel(text);
  const parts = (contracts.crateAttributes ?? [])
    .map((attr) => writeLeading(attr) + writeCrateAttribute(attr))
    .concat(
      uses,
      contracts.ghosts.map(
        (ghost) => `${writeLeading(ghost)}ghost { ${ghost.term} };\n`
      )
    );
  for (const node of contracts.structures ?? []) {
    parts.push(writeLeading(node), writeItem(node));
  }
  parts.unshift(writeLeading(contracts));
  let cursor = 0;
  for (let pos = 0; pos < tokens.length; pos++) {
    const { word, start } = tokens[pos];
    if (word !== 'fn') {
      continue;
    }
    const name = tokens[pos + 1].word;
    const node = remaining.get(name);
    if (!node) {
      continue;
    }
    remaining.delete(name);
    const { index } = routine(text, tokens, pos, start);
    const header = checkedHeader(text, tokens.slice(pos, index), node);
    parts.push(
      text.slice(cursor, start),
      writeLeading(node),
      node.attributes ? `${node.attributes} ` : '',
      header,
      writeWhere(node)
    );
    for (const clause of node.conditions) {
      parts.push(`\n    ${clauseText(clause)}`);
    }
    parts.push(beforeBody(node));
    const body = tokens[index];
    parts.push(writeRoutineBody(text.slice(body.start, body.end), node));
    cursor = body.end;
    pos = index;
  }
  if (remaining.size) {
    invalid('routine renamed or removed during emission');
  }
  const result = parts.join('') + text.slice(cursor);
  return main ? result : removeEmptyMain(result);
}

function removeEmptyMain(code) {
  return code.replace(/(?:^|\n+)fn main\(\) \{\s*\}\s*$/u, (_, offset) =>
    offset ? '\n' : ''
  );
}
