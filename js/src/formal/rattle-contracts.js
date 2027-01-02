// Proof clauses contain AnTT terms, not executable Rattle expressions. Keep
// their binders and propositions apart from the code sent to the scalar reader.
import {
  nativeMacro,
  executableTokens,
  clauses,
  writeClauses,
  bracedTerm,
  proofTerm,
  readMacro,
  sourceTokens,
  commentFile,
  closingComments,
  writeClosing,
  attachLeading,
  writeLeading,
  writeMacro,
  readPreamble,
  writePreamble,
  preambleFields,
} from './rattle-macros.js';
import {
  invalid,
  identifier,
  expectToken,
  readType,
  fieldVisibility,
  memberAttributes,
  afterAttributes,
  readCrateAttribute,
  writeCrateAttribute,
  memberPrefix,
  tupleFields,
  runtimeField,
  writeTupleField,
  fieldList,
  typeText,
  typeParameters,
  writeTypeParameters,
  readWhere,
  wordPair,
  writeWhere,
  methodInputs,
  methodParameterText,
  routineParameters,
  tupleAnnotation,
  readBounds,
  readImplOwner,
  writeBounds,
} from './rattle-types.js';
import { parseProgram } from './parser.js';
import { languageSyntax } from './languages.js';
import { readScalarSelection } from '../meta/scalar-selections.js';
import {
  methodBody,
  constantValue,
  writeConstant,
  readStorage,
  writeStorage,
  scopedItem,
  orderedImports,
  importedNames,
  castsImportedName,
  importComments,
  itemDocs,
  isRoutine,
  documentedItem,
  localItem,
  externItem,
  writeExtern,
  routineGroups,
  libraryMain,
  letElse,
  closureStart,
  signatureKey,
  orderedItems,
  genericPath,
  tupleProjection,
  blockValueStart,
  nativeSequence,
  structuredPattern,
  qualifiedBorrow,
  writeMethodBlock,
} from './rattle-blocks.js';
import {
  writeMethodStatement,
  writeBody,
  readInitializers,
} from './rattle-values.js';
import { runtimeOperationSource } from './runtime-operations.js';
import {
  rattleCastType,
  rustIntegerType as integerType,
} from './type-metadata.js';

const tupleField = /\.\s*\d/u;
const typedNumber =
  /\b[0-9][0-9xobA-Fa-f_]*(?:[iu](?:8|16|32|64|128|size)|f(?:32|64))\b/u;
export const hasContracts = (source, language) =>
  language === 'rattle' &&
  (/^\uFEFF?#![^[]/u.test(source) ||
    commentFile(source) ||
    source.includes('|') ||
    source.includes('?') ||
    source.includes('Result') ||
    tupleField.test(source) ||
    typedNumber.test(source) ||
    /(?:^|\n)\s*\/[/*][!/*]|[=([,{};]\s*\{|(?:->|:)\s*\(|::\s*<|>\s*::|\b[A-Z]\w*\s*\{|\bfn\s+[A-Za-z_]\w*\s*(?:<|\(\s*(?:[[(]|&|(?:ref|pin)\s+\w|\w+\s*(?:[(@]|::)))|\bfn\s+[^{};]+;|!\s*[([{]|\br#[A-Za-z_]|&\s*(?:pin|raw)\s+(?:mut|const)\b|\bmatch\b|\bloop\s*\{|(?:[=([,]|\breturn)\s*if\b|'\w+\s*:\s*(?:(?:loop|while|for)\b|\{)|\blet\s+_\s*[:=]|\b(?:for|let)\b\s*(?:&\s*)?(?:[[(]|\w+\s*(?:[({@]|::))|\]\s*\[|\b[bc](?:r#*)?["']|[(,]\s*mut\s+\w|\bin\s*\.\.|\.\.\s*\{|\bfor\s+["']|#\s*!?\s*\[|\b(?:use|pub|final|safe|asm|async|unsafe|macro_rules|extern|mod|struct|union\s+\w+|enum|type|static|const|trait|impl|where|prove|ghost|logic\s+\w+|requires|ensures|total_if|always|panics_only_if|canceled|spec)\b/u.test(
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
      if (!depth) {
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
        const block = tokens.at(-1);
        block.end = start + 1;
        block.contents = () =>
          topLevel(source.slice(block.start, block.end), true);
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
  return proofTerm(source.slice(token.start + 1, token.end - 1));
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
  const clause = { kind: 'RattleClause', keyword, starred, binder, term };
  attachLeading(clause, tokens[pos]);
  return { clause, index };
}

export function closureConditions(parser) {
  const conditions = [];
  while (parser.peek().type === 'rattleClause') {
    const code = parser.next().value;
    conditions.push(readClause(code, topLevel(code), 0).clause);
    parser.skipLineEnds();
  }
  return conditions;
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
  const key = header.replaceAll(/\s/gu, '');
  if (
    node.signature !== key &&
    signatureKey(node.signature) !== signatureKey(key)
  ) {
    if (globalThis.process?.env?.UT_RATTLE_TRACE === '1') {
      console.error('Rattle signature', node.signature, 'emitted', header);
    }
    invalid('signature changed during emission');
  }
  return header;
}

// Array return types may contain their own semicolon.
function signatureEnd(tokens, index) {
  let brackets = 0;
  while (
    tokens[index] &&
    (brackets || tokens[index].word !== ';') &&
    !['{', 'where'].includes(tokens[index].word) &&
    !wordPair(tokens, index, 'logic') &&
    !isClause(tokens, index)
  ) {
    if (tokens[index].word === '[') {
      brackets++;
    }
    if (tokens[index].word === ']') {
      brackets--;
    }
    index++;
  }
  return index;
}

function routine(source, tokens, pos, start) {
  const name = identifier(tokens[pos + 1]);
  const conditions = [];
  const attributes = source.slice(start, tokens[pos].start).trim();
  const cursor = { pos: pos + 2 };
  const generics = typeParameters(source, tokens, cursor);
  const paramsEnd = tokens[cursor.pos - 1].end;
  const { close, inputs } = routineParameters(source, tokens, cursor.pos);
  let index = signatureEnd(tokens, close + 1);
  const headerEnd =
    (isClause(tokens, index) && tokens[index].leading[0]?.start) ||
    tokens[index]?.start;
  const types = numericSlots(tokens.slice(cursor.pos, index)).map(
    ({ word }) => word
  );
  const integerTypes = types.filter((word) => integerType.test(word));
  const realTypes = types.filter((word) => rattleCastType(word) === 'real');
  cursor.pos = index;
  const constraints = readWhere(tokens, cursor, isClause, generics);
  index = cursor.pos;
  while (isClause(tokens, index)) {
    const result = readClause(source, tokens, index);
    conditions.push(result.clause);
    index = result.index + 1;
  }
  const helper = libraryMain(name, tokens, close, index, attributes, inputs);
  if (tokens[index]?.word === ';' || helper) {
    const reader = { pos };
    const declaration = readMethod(source, tokens, reader, false);
    if (declaration.receiver || reader.pos !== index + 1) {
      invalid('invalid function declaration');
    }
    declaration.attributes = attributes;
    return { declaration, index: reader.pos - 1 };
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
        `fn${name}${writeTypeParameters(generics)}${inputs + source.slice(tokens[close].start, headerEnd)}`.replaceAll(
          /\s/gu,
          ''
        ),
    },
    paramsEnd,
    headerEnd,
    index,
  };
}

function localWidth(tokens, index) {
  if (tokens[index + 1]?.word === '=') {
    return 'infer';
  }
  const type = tokens[index + 2];
  return tokens[index + 1]?.word === ':' &&
    integerType.test(type?.word) &&
    tokens[index + 3]?.word === '='
    ? type.word
    : 'other';
}

// A contracted result may determine the width of an unannotated counter.
// Keep let bindings in order, including shadowed names.
function localSlots(tokens) {
  const slots = [];
  for (const [i, token] of tokens.entries()) {
    if (token.word !== 'let' || tokens[i + 1]?.word === '(') {
      continue;
    }
    const index = i + (tokens[i + 1]?.word === 'mut' ? 2 : 1);
    const name = tokens[index];
    const type = tokens[index + 2];
    // A qualified variant in a let pattern is not a typed local.
    if (tokens[index + 1]?.word === ':' && type?.word === ':') {
      continue;
    }
    const width = localWidth(tokens, index);
    slots.push({
      name,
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
  if (tokens[cursor.pos]?.word !== ';') {
    expectToken(tokens, cursor, '=');
  }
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

// Scalar emission can widen even an inferred Vec<u8> to Vec<i64>.
// Restore the source binding's annotation (including its absence).
function localType(local) {
  if (local.fieldType) {
    return `: ${typeText(local.fieldType)}`;
  }
  if (local.width === 'infer') {
    return '';
  }
  if (local.width !== 'other') {
    if (!integerType.test(local.width)) {
      invalid('invalid local integer width');
    }
    return `: ${local.width}`;
  }
}

function writeLocals(code, locals) {
  const tokens = executableTokens(topLevel(code, true));
  const slots = localSlots(tokens);
  traceLocals(locals, slots);
  if (slots.length !== locals.length) {
    invalid('local binding count changed during emission');
  }
  let result = '';
  let cursor = 0;
  for (const [index, { name, typeIndex, width }] of slots.entries()) {
    const local = locals[index];
    if (name.word !== local.name) {
      invalid('local binding renamed during emission');
    }
    if (local.mutable && !slots[index].mutable) {
      result += `${code.slice(cursor, name.start)}mut `;
      cursor = name.start;
    }
    const before = cursor;
    const annotation = localType(local);
    if (annotation === undefined) {
      continue;
    }
    if (width === 'infer') {
      cursor = name.end;
    } else if (tokens[typeIndex - 1]?.word === ':') {
      const end = { pos: typeIndex };
      readType(tokens, end);
      cursor = tokens[end.pos - 1].end;
    } else {
      continue;
    }
    result += code.slice(before, name.end) + annotation;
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
  const tokens = executableTokens(topLevel(code, true));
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

// Erasing proofs retains source line positions for diagnostics. Discard
// the resulting empty lines when the proof is inserted again.
const proofTail = (code) => code.replace(/^\n+(?=\n)/u, '');

function writeProofs(code, proofs) {
  const marks = executableTokens(topLevel(code, true)).filter(({ word }) =>
    boundary(word)
  );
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
      proofTail(code.slice(cursor, end)),
      '\n',
      '    '.repeat(depth),
      `prove! ${bracedTerm(term)};`
    );
    cursor = end;
  }
  return parts.join('') + proofTail(code.slice(cursor));
}

// Invariants belong to the type. They never occupy a runtime field slot.
function readFields(code, members) {
  const names = new Set();
  const fields = [];
  let i = 0;
  while (i < members.length) {
    const first = members[i];
    const start = { pos: i };
    const attrs = memberAttributes(code, members, start);
    const visibility = fieldVisibility(members, start, attrs);
    const ghost = !attrs.pinned && wordPair(members, start.pos, 'ghost');
    i = start.pos + Number(ghost);
    const field = identifier(members[i++]);
    if (names.has(field) || members[i++]?.word !== ':') {
      invalid('duplicate or malformed struct field');
    }
    names.add(field);
    if (ghost) {
      const term = proposition(code, members[i++]);
      fields.push({
        kind: 'RattleGhostField',
        name: field,
        term,
        ...(visibility && { visibility }),
      });
    } else {
      const cursor = { pos: i };
      fields.push(runtimeField(members, cursor, field, visibility));
      i = cursor.pos;
    }
    attachLeading(fields.at(-1), first);
    Object.assign(fields.at(-1), attrs);
    if (i < members.length && members[i++].word !== ',') {
      invalid('expected comma between fields');
    }
  }
  return fields;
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
  const union = node.kind === 'RattleUnion';
  if (union && (shape !== undefined || !fields.length)) {
    invalid('expected named union fields');
  }
  const head = `${prefix}${union ? 'union' : 'struct'} ${label}`;
  if (shape === 'tuple') {
    return `${head}${fieldList(fields, fields.map(writeTupleField), '')}${writeWhere(node, '', true)};\n`;
  }
  if (shape === 'unit' && !fields.length) {
    return `${head}${writeWhere(node, '', true)};\n`;
  }
  if (shape !== undefined) {
    invalid('unexpected struct shape');
  }
  const parts = [`${head}${writeWhere(node)}${beforeBody(node)}{\n`];
  for (const field of fields) {
    parts.push(writeLeading(field, '    '));
    parts.push(`    ${recordField(field)},\n`);
  }
  return `${parts.join('')}}\n`;
}

function recordField(field) {
  const prefix = memberPrefix(field);
  if (field.kind === 'RattleGhostField') {
    return `${prefix}ghost ${field.name}: ${bracedTerm(field.term)}`;
  }
  if (field.kind !== 'RattleField') {
    invalid('unexpected struct field');
  }
  return `${prefix + field.name}: ${
    field.fieldType ? typeText(field.fieldType) : field.spelling
  }`;
}

function isGhostImport(tokens, pos) {
  return tokens[pos].word === 'ghost' && tokens[pos + 1]?.word === '{';
}

function variants(code) {
  const tokens = topLevel(code);
  const cursor = { pos: 0 };
  const values = [];
  const names = new Set();
  while (cursor.pos < tokens.length) {
    const first = tokens[cursor.pos];
    const attrs = memberAttributes(code, tokens, cursor);
    const name = identifier(tokens[cursor.pos++]);
    if (names.has(name)) {
      invalid('duplicate variant');
    }
    names.add(name);
    const item = {
      kind: 'RattleVariant',
      ...attrs,
      name,
      shape: 'unit',
      fields: [],
    };
    attachLeading(item, first);
    const body = tokens[cursor.pos];
    if (body?.word === '(') {
      item.shape = 'tuple';
      item.fields = tupleFields(code, tokens, cursor);
    } else if (body?.word === '{') {
      const content = code.slice(body.start + 1, body.end - 1);
      item.shape = 'record';
      item.fields = readFields(content, topLevel(content));
      cursor.pos++;
    }
    if (tokens[cursor.pos]?.word === '=') {
      cursor.pos++;
      item.discriminant = constantValue(code, tokens, cursor);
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
  const value = variant.discriminant
    ? ` = ${writeConstant(variant.discriminant, 1)}`
    : '';
  const start = `${writeLeading(variant, '    ')}    ${memberPrefix(variant)}${name}`;
  if (shape === 'tuple') {
    if (fields.some((field) => field.visibility)) {
      invalid('unexpected variant field');
    }
    return `${start}${fieldList(fields, fields.map(writeTupleField), '    ')}${value},\n`;
  }
  if (shape === 'record') {
    const entries = fields.map((field) => {
      if (field.visibility) {
        invalid('unexpected variant field');
      }
      return recordField(field);
    });
    return `${start}${fieldList(fields, entries, '    ', true)}${value},\n`;
  }
  if (shape !== 'unit' || fields.length) {
    invalid('unexpected enum variant shape');
  }
  return `${start}${value},\n`;
}

function readUnion(source, body, index, header) {
  if (body?.word !== '{') {
    invalid('expected named union fields');
  }
  const code = source.slice(body.start + 1, body.end - 1);
  const fields = readFields(code, topLevel(code));
  if (!fields.length) {
    invalid('expected named union fields');
  }
  return { index, node: { kind: 'RattleUnion', ...header, fields } };
}

function readStruct(source, tokens, pos, start) {
  const keyword = tokens[pos]?.word;
  if (!['struct', 'union', 'enum', 'type'].includes(keyword)) {
    return undefined;
  }
  const cursor = { pos: pos + 2 };
  const parameters = typeParameters(source, tokens, cursor);
  const constraints = readWhere(tokens, cursor, isClause, parameters);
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
  if (keyword === 'union') {
    return readUnion(source, body, cursor.pos, header);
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
    node.fields = tupleFields(source, tokens, cursor);
    Object.assign(node, readWhere(tokens, cursor, isClause, parameters));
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
  return readInitializers(tokens, scope);
}

function readMethod(code, tokens, cursor, trait, moduleTokens = tokens, owner) {
  const start = tokens[cursor.pos].start;
  cursor.pos = afterAttributes(tokens, cursor.pos);
  const attributes = code.slice(start, tokens[cursor.pos]?.start).trim();
  expectToken(tokens, cursor, 'fn');
  const name = identifier(tokens[cursor.pos++]);
  const generics = typeParameters(code, tokens, cursor);
  expectToken(tokens, cursor, '(');
  const inputs = methodInputs(code, tokens, cursor);
  expectToken(tokens, cursor, ')');
  let result;
  if (tokens[cursor.pos]?.word === '-') {
    cursor.pos++;
    expectToken(tokens, cursor, '>');
    result = readType(tokens, cursor);
  }
  const scope = generics.concat(owner?.parameters ?? []);
  const constraints = readWhere(tokens, cursor, isClause, scope);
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
  if (tokens[cursor.pos]?.word === ';') {
    if (!trait) {
      node.declared = true;
    }
    cursor.pos++;
  } else {
    node.body = methodBody(
      code,
      tokens[cursor.pos++],
      node,
      topLevel,
      constructorFields,
      { moduleTokens, owner: owner?.owner }
    );
  }
  return node;
}

function readGhost(code, tokens, cursor, trait) {
  cursor.pos++;
  const name = identifier(tokens[cursor.pos++]);
  const typed = trait || tokens[cursor.pos]?.word === ':';
  expectToken(tokens, cursor, typed ? ':' : '=');
  const term = proposition(code, tokens[cursor.pos++]);
  const item = { kind: 'RattleAssociatedGhost', name, term };
  if (typed && !trait) {
    item.typed = true;
  }
  if (typed && tokens[cursor.pos]?.word === '=') {
    cursor.pos++;
    item.defaultTerm = proposition(code, tokens[cursor.pos++]);
  }
  expectToken(tokens, cursor, ';');
  return item;
}

function ghostImport(code, tokens, pos) {
  const term = proposition(code, tokens[pos + 1]);
  expectToken(tokens, { pos: pos + 2 }, ';');
  return { node: { kind: 'RattleImport', term }, index: pos + 2 };
}

function readMembers(code, trait, moduleTokens, owner) {
  const tokens = topLevel(code);
  closingComments(code, tokens, owner);
  const members = [];
  const names = new Set();
  const cursor = { pos: 0 };
  while (cursor.pos < tokens.length) {
    let item;
    const first = tokens[cursor.pos];
    const pos = afterAttributes(tokens, cursor.pos);
    // Each expansion may introduce different items, even with the same macro.
    const anonymous = isGhostImport(tokens, cursor.pos)
      ? ghostImport(code, tokens, cursor.pos)
      : readMacro(code, tokens, pos, first.start);
    if (
      anonymous?.node.kind === 'RattleMacroItem' ||
      anonymous?.node.kind === 'RattleImport'
    ) {
      cursor.pos = anonymous.index + 1;
      attachLeading(anonymous.node, first);
      members.push(anonymous.node);
      continue;
    }
    if (tokens[pos]?.word === 'const') {
      cursor.pos = pos;
      item = readStorage(
        code,
        tokens,
        cursor,
        first.start,
        trait,
        constructorFields
      );
    } else if (first.word === 'type') {
      cursor.pos++;
      item = {
        kind: 'RattleAssociatedType',
        name: identifier(tokens[cursor.pos++]),
      };
      const parameters = typeParameters(code, tokens, cursor);
      if (parameters.length) {
        item.parameters = parameters;
      }
      if (trait) {
        readBounds(tokens, cursor, item);
      } else {
        expectToken(tokens, cursor, '=');
        item.value = readType(tokens, cursor);
      }
      const scope = parameters.concat(owner.parameters);
      Object.assign(item, readWhere(tokens, cursor, isClause, scope));
      expectToken(tokens, cursor, ';');
    } else if (first.word === 'ghost') {
      item = readGhost(code, tokens, cursor, trait);
    } else {
      item = readMethod(code, tokens, cursor, trait, moduleTokens, owner);
    }
    const key =
      item.kind === 'RattleAssociatedGhost' ? `ghost ${item.name}` : item.name;
    if (names.has(key)) {
      invalid('duplicate associated member');
    }
    attachLeading(item, first);
    names.add(key);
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
  node.parameters = typeParameters(source, tokens, cursor);
  if (trait) {
    readBounds(tokens, cursor, node);
  } else {
    readImplOwner(tokens, cursor, node);
  }
  Object.assign(node, readWhere(tokens, cursor, isClause, node.parameters));
  const body = tokens[cursor.pos];
  if (body?.word !== '{') {
    invalid('expected associated members');
  }
  node.members = readMembers(
    source.slice(body.start + 1, body.end - 1),
    trait,
    tokens,
    node
  );
  if (node.negative && node.members.length) {
    invalid('negative implementation cannot declare members');
  }
  return { index: cursor.pos, node };
}

function writeGhost(item, trait) {
  const initial = item.defaultTerm ? ` = ${bracedTerm(item.defaultTerm)}` : '';
  return `    ghost ${item.name}${trait || item.typed ? ':' : ' ='} ${bracedTerm(item.term)}${initial};\n`;
}

function writeMember(item, trait) {
  if (item.kind === 'RattleMacroItem') {
    return `    ${writeMacro(item)}`;
  }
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
  if (item.kind === 'RattleImport') {
    return `    ghost ${bracedTerm(item.term)};\n`;
  }
  if (item.kind === 'RattleAssociatedGhost') {
    return writeGhost(item, trait);
  }
  if (item.kind !== 'RattleMethod') {
    invalid('unexpected associated member');
  }
  return writeMethod(item, trait || item.declared);
}

function writeMethod(item, canDeclare) {
  const prefix = item.attributes ? `${item.attributes} ` : '';
  const inputs = item.receiver ? [item.receiver] : [];
  if (item.receiverType) {
    inputs[0] += `: ${typeText(item.receiverType)}`;
  }
  for (const p of item.parameters ?? []) {
    inputs.push(methodParameterText(p));
  }
  const params = writeTypeParameters(item.typeParameters);
  let text = `    ${prefix}fn ${item.name}${params}(${inputs.join(', ')})`;
  if (item.result) {
    text += ` -> ${typeText(item.result)}`;
  }
  text += writeWhere(item, '    ', !item.body && !item.conditions.length);
  text += writeClauses(item.conditions, '        ');
  if (!item.body && canDeclare) {
    return `${text};\n`;
  }
  if (item.body.kind === 'Block') {
    return `${text}${beforeBody(item, '    ')}${writeMethodBlock(item.body)}\n`;
  }
  const line = (node, code) =>
    `\n${writeLeading(node, '        ')}        ${code}`;
  let lines = (item.updates ?? [])
    .map((step) => line(step, writeMethodStatement(step, 8)))
    .join('');
  if (item.body.kind !== 'RattleUnit') {
    lines += line(item.body, writeBody(item.body));
  }
  return `${text}${beforeBody(item, '    ')}{${lines}\n    }\n`;
}

function writeAssociated(node) {
  const trait = node.kind === 'RattleTrait';
  const prefix = node.attributes ? `${node.attributes} ` : '';
  const params = writeTypeParameters(node.parameters);
  const target = node.traitType
    ? `${node.negative ? '!' : ''}${typeText(node.traitType)} for `
    : '';
  const alias = node.alias ? ` as ${identifier({ word: node.alias })}` : '';
  const header = trait
    ? `trait ${node.name}${params}${writeBounds(node)}`
    : `impl${params} ${target}${typeText(node.owner)}${alias}`;
  const body = node.members
    .map((member) => writeLeading(member, '    ') + writeMember(member, trait))
    .join('');
  return `${prefix}${header}${writeWhere(node)}${beforeBody(node)}{\n${body}${writeClosing(node)}}\n`;
}

// Use the same import grammar for inline modules and freestanding files.
function moduleImport(code, items, cursor) {
  const start = items[cursor.pos].start;
  while (items[cursor.pos] && items[cursor.pos].word !== ';') {
    cursor.pos++;
  }
  expectToken(items, cursor, ';');
  const text = code.slice(start, items[cursor.pos - 1].end);
  const tree = parseProgram(text, languageSyntax('rattle'));
  if (tree.items.length !== 1 || tree.items[0].kind !== 'Import') {
    invalid('expected a module import');
  }
  return tree.items[0];
}

function readModule(source, tokens, pos, start, depth, documented) {
  if (depth >= 32) {
    invalid('module nesting limit');
  }
  const attributes = source.slice(start, tokens[pos].start).trim();
  const restricted = attributes.endsWith(')');
  if (tokens[pos].word === 'use') {
    if (!restricted && !documented) {
      return undefined;
    }
    const cursor = { pos };
    const node = moduleImport(source, tokens, cursor);
    node.text = [attributes, node.text].filter(Boolean).join(' ');
    return { node, index: cursor.pos - 1 };
  }
  const body = tokens[pos + 2];
  if (
    body?.word !== '{' &&
    !(
      body?.word === ';' &&
      (depth || documented || restricted || source[start] === '#')
    )
  ) {
    return undefined;
  }
  const name = identifier(tokens[pos + 1]);
  const node = { kind: 'RattleModule', name, attributes };
  const index = pos + 2;
  if (body.word === ';') {
    return { node: { ...node, external: true }, index };
  }
  return {
    node: {
      ...node,
      ...moduleBody(source.slice(body.start + 1, body.end - 1), depth),
    },
    index,
  };
}

export function readLocalItem(code) {
  return localItem(code, moduleBody);
}

export function writeLocalItem(node) {
  return writeItem(node.item).trimEnd();
}

function moduleBody(code, depth) {
  const items = topLevel(code);
  const { crateAttributes, firstItem } = readCratePrefix(items, () => {});
  const members = [];
  const cursor = { pos: firstItem };
  while (cursor.pos < items.length) {
    const first = items[cursor.pos];
    const i = afterAttributes(items, cursor.pos);
    const item = isGhostImport(items, cursor.pos)
      ? ghostImport(code, items, cursor.pos)
      : readStructure(code, items, i, first.start, depth + 1);
    if (item) {
      cursor.pos = item.index + 1;
    }
    const member =
      item?.node ??
      (items[i]?.word === 'use'
        ? moduleImport(code, items, cursor)
        : readMethod(code, items, cursor, false));
    if (member.receiver) {
      invalid('receiver outside impl or trait');
    }
    attachLeading(member, first);
    members.push(member);
  }
  return closingComments(code, items, { crateAttributes, members });
}

function readStructure(
  source,
  tokens,
  pos,
  start,
  depth = 0,
  documented = false
) {
  const word = tokens[pos]?.word;
  if (word === 'extern') {
    return externItem(source, tokens, pos, start, {
      topLevel,
      readMethod,
      constructorFields,
    });
  }
  if (word === 'static' || word === 'const') {
    const cursor = { pos };
    const node = readStorage(
      source,
      tokens,
      cursor,
      start,
      false,
      constructorFields
    );
    return { node, index: cursor.pos - 1 };
  }
  if (word === 'trait' || word === 'impl') {
    return readAssociated(source, tokens, pos, start);
  }
  if (word === 'mod' || word === 'use') {
    return readModule(source, tokens, pos, start, depth, documented);
  }
  return (
    readStruct(source, tokens, pos, start) ??
    readMacro(source, tokens, pos, start)
  );
}

function writeItem(node) {
  if (node.kind === 'Import') {
    return `${node.text};\n`;
  }
  if (node.kind === 'RattleExtern') {
    return writeExtern(node, writeMember);
  }
  if (node.kind === 'RattleStorage') {
    return writeStorage(node, false);
  }
  if (node.kind === 'RattleMacro' || node.kind === 'RattleMacroItem') {
    return writeMacro(node);
  }
  if (node.kind === 'RattleImport' || node.kind === 'RattleMethod') {
    return writeMember(node, false);
  }
  if (node.kind === 'RattleModule') {
    const prefix = node.attributes ? `${node.attributes} ` : '';
    if (node.external) {
      return `${prefix}mod ${node.name};\n`;
    }
    const attrs = node.crateAttributes
      .map((attr) => writeLeading(attr) + writeCrateAttribute(attr))
      .join('');
    const members = node.members
      .map((member) => writeLeading(member) + writeItem(member))
      .join('');
    return `${prefix}mod ${node.name} {
${attrs}${members}${writeClosing(node, '')}}
`;
  }
  if (
    ['RattleStruct', 'RattleUnion', 'RattleEnum', 'RattleTypeAlias'].includes(
      node.kind
    )
  ) {
    return writeStructure(node);
  }
  if (node.kind === 'RattleTrait' || node.kind === 'RattleImpl') {
    return writeAssociated(node);
  }
  return invalid('unexpected declaration');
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

// Qualified slice calls and macro calls can occur without attributes or imports.
// Ignore examples in comments and strings when choosing the native writer.
function hasNativeCalls(source, imports) {
  const tokens = topLevel(source, true);
  if (castsImportedName(tokens, imports)) {
    return true;
  }
  return tokens.some(
    ({ word }, i) =>
      (/^\d/u.test(word) && typedNumber.test(word)) ||
      ['match', '?'].includes(word) ||
      (['for', 'let'].includes(word) && structuredPattern(tokens, i)) ||
      nativeSequence(source, tokens, i) ||
      qualifiedBorrow(tokens, i) ||
      blockValueStart(tokens, i) ||
      tupleProjection(tokens, i) ||
      tupleAnnotation(tokens, i) ||
      closureStart(tokens, i) ||
      letElse(tokens, i) ||
      nativeMacro(tokens, i) ||
      genericPath(tokens, i)
  );
}

// Libraries can consist entirely of modules and re-exports. Preserve the
// absence of main without treating generated runtime imports as contracts.
function needsNativeWriter(tokens, routines, parts, definitions) {
  if (parts.length || (!tokens.length && !definitions.length)) {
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

function readRoutine(source, tokens, pos, first, erase, prelude) {
  const { start } = first;
  const { declaration, paramsEnd, headerEnd, index } = routine(
    source,
    tokens,
    pos,
    start
  );
  if (declaration.kind === 'RattleMethod') {
    erase(itemDocs(declaration, prelude, first), tokens[index].end);
    return { declaration, index };
  }
  if (first.leading.some(({ word }) => /^\/(?:\/[!/]|\*[!*])/u.test(word))) {
    erase(itemDocs(declaration, prelude, first), start);
  }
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
  const preamble = readPreamble(source);
  source = source.slice(preamble.length);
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
  const scoped = orderedImports(tokens.slice(firstItem));
  const prelude = scoped ? {} : importComments(tokens, erase);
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
    const crateDocs = first === tokens[0] ? prelude : undefined;
    pos = afterAttributes(tokens, pos);
    const structure = readStructure(
      source,
      tokens,
      pos,
      start,
      0,
      documentedItem(first, tokens, scoped)
    );
    if (structure) {
      structures.push(scopedItem(structure.node, routines));
      pos = structure.index;
      const docs = itemDocs(structure.node, crateDocs, first);
      erase(docs, tokens[pos].end);
      continue;
    }
    if (!isRoutine(tokens, pos, start)) {
      continue;
    }
    const { declaration, index } = readRoutine(
      source,
      tokens,
      pos,
      first,
      erase,
      crateDocs
    );
    if (declaration.kind === 'RattleMethod') {
      structures.push(scopedItem(declaration, routines));
    } else {
      routines.push(declaration);
    }
    pos = index;
  }
  const imports = importedNames(tokens);
  if (
    !preamble &&
    !needsNativeWriter(tokens, routines, parts, definitions) &&
    !hasNativeCalls(executable, imports)
  ) {
    return undefined;
  }
  // Verified runtime definitions remain in the executable source.
  if (!definitions.length) {
    closingComments(source, tokens, prelude, erase);
  }
  return {
    imports,
    code: parts.join('') + source.slice(cursor),
    contracts: {
      kind: 'RattleContracts',
      ...preambleFields(preamble),
      ...prelude,
      crateAttributes,
      ghosts,
      routines,
      structures,
    },
  };
}

export function requireContracts(meta, target) {
  if (
    (meta.rattle || meta.main?.returnType === 'source:!') &&
    target !== 'rattle'
  ) {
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
  const remaining = routineGroups(contracts.routines);
  const main = remaining.has('main');
  const tokens = topLevel(text);
  const parts = (contracts.crateAttributes ?? [])
    .map((attr) => writeLeading(attr) + writeCrateAttribute(attr))
    .concat(
      uses,
      contracts.ghosts.map(
        (ghost) => `${writeLeading(ghost)}ghost ${bracedTerm(ghost.term)};\n`
      )
    );
  parts.unshift(writePreamble(contracts), writeLeading(contracts));
  const order = orderedItems(
    contracts,
    parts,
    (n) => writeLeading(n) + writeItem(n)
  );
  let cursor = 0;
  for (let pos = 0; pos < tokens.length; pos++) {
    const { word, start } = tokens[pos];
    if (word !== 'fn') {
      continue;
    }
    const name = tokens[pos + 1].word;
    const entries = remaining.get(name);
    if (!entries) {
      continue;
    }
    const node = entries.pop();
    if (!entries.length) {
      remaining.delete(name);
    }
    const { index } = routine(text, tokens, pos, start);
    const header = checkedHeader(text, tokens.slice(pos, index), node);
    const initial = parts.length;
    parts.push(
      text.slice(cursor, start),
      writeLeading(node),
      node.attributes ? `${node.attributes} ` : '',
      header,
      writeWhere(node)
    );
    parts.push(writeClauses(node.conditions, '    '));
    parts.push(beforeBody(node));
    const body = tokens[index];
    parts.push(writeRoutineBody(text.slice(body.start, body.end), node));
    order.capture(node, initial);
    cursor = body.end;
    pos = index;
  }
  if (remaining.size) {
    invalid('routine renamed or removed during emission');
  }
  order.finish();
  const result = parts.join('') + text.slice(cursor);
  return (
    (main ? result : removeEmptyMain(result)) + writeClosing(contracts, '')
  );
}

function removeEmptyMain(code) {
  return code.replace(/(?:^|\n+)fn main\(\) \{\s*\}\s*$/u, (_, offset) =>
    offset ? '\n' : ''
  );
}
