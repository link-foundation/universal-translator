import { statefulExtras } from './stateful-extras.mjs';

// Temporary compatibility patches for the pinned upstream dependency.
function portableHash(source) {
  const from = "import { createHash } from 'node:crypto';";
  const expression =
    "return createHash('sha256').update(`${lines.join('\\n')}\\n`).digest('hex');";
  if (!source.includes(from) || !source.includes(expression)) {
    throw new Error(
      'The upstream hash implementation changed; review the portable patch'
    );
  }
  return source
    .replace(
      from,
      "import { sha256 } from '@noble/hashes/sha2.js';\nimport { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';"
    )
    .replace(
      expression,
      "return bytesToHex(sha256(utf8ToBytes(`${lines.join('\\n')}\\n`)));"
    );
}

function grammarNotice(bytes, revision, repository) {
  return Buffer.from(
    bytes
      .toString('utf8')
      .replaceAll(
        /\]\(\.\.\/\.\.\/\.\.\/\.\.\/((?:rust|js)\/[^)]+)\)/gu,
        `](${repository}/blob/${revision}/$1)`
      )
  );
}

function javascriptEmitter(bytes) {
  const source = bytes.toString('utf8');
  const constructor = "'${ctor.name.replace(/'/gu, \"\\\\'\")}'";
  const clampedCast =
    "    if (e.flavor === 'clamp') return `((value) => (value < 0n ? 0n : value))(${arg})`;";
  const helperSlot =
    '  toNatChecked: `function ml_toNatChecked(value, message) {';
  const helperOrder = "'toNatChecked', 'abort'";
  const theoremError = "'theorem ${source} fails on a bounded input'";
  const theoremSuccess = "'theorem ${source}: holds on the bounded domain'";
  const domainHelper = `function ml_product(lists) {
  return lists.reduce((rows, list) => rows.flatMap((row) => list.map((value) => [...row, value])), [[]]);
}`;
  const domainConstructor = [
    '          const object = (args) => this.ctorObject(entry, ctor, args);',
    '          if (!fields.length) return [`[${object([])}]`];',
    "          return [`ml_product([${fields.join(', ')}]).map((args) => ${object(ctor.fields.map((_, index) => `args[${index}]`))})`];",
  ].join('\n');
  if (
    source.split(constructor).length !== 3 ||
    [
      clampedCast,
      helperSlot,
      helperOrder,
      theoremError,
      theoremSuccess,
      domainHelper,
      domainConstructor,
    ].some((part) => source.split(part).length !== 2)
  ) {
    throw new Error('Review the JavaScript generation patch against upstream');
  }
  return Buffer.from(
    source
      .replaceAll(constructor, '${JSON.stringify(ctor.name)}')
      .replace(
        theoremError,
        '${JSON.stringify(`theorem ${source} fails on a bounded input`)}'
      )
      .replace(
        theoremSuccess,
        '${JSON.stringify(`theorem ${source}: holds on the bounded domain`)}'
      )
      .replace(
        helperSlot,
        `  toNatClamped: \`function ml_toNatClamped(value) {\n  return value < 0n ? 0n : value;\n}\`,\n${helperSlot}`
      )
      .replace(helperOrder, "'toNatChecked', 'toNatClamped', 'abort'")
      .replace(
        clampedCast,
        "    if (e.flavor === 'clamp') {\n      this.helpers.add('toNatClamped');\n      return `ml_toNatClamped(${arg})`;\n    }"
      )
      .replace(
        domainHelper,
        () => `${domainHelper}
function ml_ctorDomain(tag, fields, domains) {
  return ml_product(domains).map((args) => Object.freeze(
    Object.fromEntries([['$', tag], ...fields.map((field, index) => [field, args[index]])]),
  ));
}`
      )
      .replace(
        domainConstructor,
        "          const keys = JSON.stringify(ctor.fields.map((field) => fieldKey(field.name)));\n          return [`ml_ctorDomain(${JSON.stringify(ctor.name)}, ${keys}, [${fields.join(', ')}])`];"
      )
  );
}

function treeSitterNative(bytes) {
  const source = bytes.toString('utf8');
  const start = '\nfunction caseFold(node) {';
  const end = '\nfunction classItem(item) {';
  const anchor = "import { excludedKeywordTexts } from './tree-sitter-keywords.js';";
  if ([start, end, anchor].some((part) => source.split(part).length !== 2)) throw new Error('Review the Tree-sitter case-folding patch against upstream');
  const folded = source.slice(0, source.indexOf(start)) + source.slice(source.indexOf(end));
  const imported = folded.replace(anchor, `${anchor}\nimport { foldTreeSitterPattern as caseFold } from '../../simple-case-folding.js';`);
  const order = 'for (const order of imported.precedences ?? [])';
  if (source.split(order).length !== 2) throw new Error('Review the Tree-sitter precedence patch against upstream');
  const properties = 'const PROPERTY_CHARACTERS = { Emoji:';
  if (source.split(properties).length !== 2) throw new Error('Review Tree-sitter White_Space against upstream');
  const spaces = imported.replace(properties, String.raw`const PROPERTY_CHARACTERS = { White_Space: '\t\n\v\f\r\u0085', Emoji:`);
  return Buffer.from(spaces.replace(order, 'for (const order of (imported.precedences ?? []).filter((entries) => entries.length > 1))'));
}

function treeSitterReserved(bytes) {
  const source = bytes.toString('utf8');
  const imports = "import { foldTreeSitterPattern as caseFold } from '../../simple-case-folding.js';";
  const context = "      case 'RESERVED': return expr(node.content, inToken, keywords);";
  const extras = '  const extras = [];';
  const body = "          body = expr(bare.type === 'TOKEN' ? bare.content : bare, true, keywords);";
  if ([imports, context, extras, body].some((anchor) => source.split(anchor).length !== 2)) {
    throw new Error('Review the Tree-sitter reserved-keyword patch against upstream');
  }
  return Buffer.from(
    source
      .replace(imports, `${imports}\nimport { excludeReservedWords, globalReservedWords } from '../../tree-sitter-reserved.js';`)
      .replace(context, "      case 'RESERVED': throw new UnsupportedTreeSitterPattern('reserved keyword context');")
      .replace(extras, `  const reservedWords = globalReservedWords(
    grammar.reserved, keywords,
    wordBody !== null && lexicalRule(word, ruleNames.indexOf(word))
      && unwrapPrecedence(grammar.rules[word]).type !== 'IMMEDIATE_TOKEN',
  );
  if (reservedWords === null) report.unsupported.push('reserved keyword sets require contextual lowering');

${extras}`)
      .replace(body, `${body}\n          if (name === word) body = excludeReservedWords(body, reservedWords, enc);`)
  );
}

export function patchMetaLanguage(path, bytes, revision, repository) {
  if (path === 'src/grammar-runtime/executor.js') {
    return statefulExtras(bytes);
  }
  if (path === 'src/grammar-merge.js') {
    return Buffer.from(portableHash(bytes.toString('utf8')));
  }
  if (path === 'src/vendor/grammars/NOTICE.md') {
    return grammarNotice(bytes, revision, repository);
  }
  if (path === 'src/translation/emit-javascript.js') {
    return javascriptEmitter(bytes);
  }
  if (path === 'src/grammar-importers/tree-sitter-native.js') {
    return treeSitterReserved(treeSitterNative(bytes));
  }
  return bytes;
}
