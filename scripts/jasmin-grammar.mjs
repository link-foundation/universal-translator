import { readFile } from 'node:fs/promises';
import { Parser } from 'links-notation';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import { nestGrammarLinks } from '../js/src/grammar/links.js';
import { percentEncodeLinksText as encode } from '../vendor/meta-language-grammar/src/grammar-links.js';
import { importParserGenerator } from './parser-generator-grammar.mjs';

const read = (file) =>
  readFile(
    new URL(`../data/grammars/jvm/${file}.lino`, import.meta.url),
    'utf8'
  );
function parts(text) {
  const [document, ...rest] = new Parser({ comments: false }).parse(text, {
    syntax: false,
  });
  if (document?.id !== 'grammar-document' || rest.length) {
    throw new Error('Expected a single Jasmin grammar document');
  }
  return document.values;
}
const literal = (word) => `(literal ${encode(word)})`;
const boundary = '(ref JVM_BOUNDARY)';
const rule = (name, body, kind = 'silent') =>
  `(rule ${name} ${kind} ${body.replace(/\s+/gu, ' ')})`;

// Scanner.java looks up a whole word in ReservedWords before consulting
// InsnInfo. In particular lookupswitch and tableswitch have their own CUP
// productions. Never execute code from either Java initializer.
function vocabulary(inputs) {
  const tokens = new Map();
  const reserved = inputs.get('ReservedWords.java');
  const opcodes = inputs.get('InsnInfo.java');
  for (const [, word, name] of reserved.matchAll(
    /^\s*reserved_words\.put\("([.a-z]+)", new token\(sym\.([A-Z]+)\)\);/gmu
  )) {
    tokens.set(word, name);
  }
  const names = new Set();
  for (const [, word] of opcodes.matchAll(/^\s*addInfo\("([a-z0-9_]+)",/gmu)) {
    names.add(word);
  }
  if (tokens.size !== 61 || names.size !== 218) {
    throw new Error('Expected the pinned Jasmin vocabulary');
  }
  const keywords = [...tokens.keys()];
  const alternatives = (words) =>
    `(choice ordered ${words
      .sort((a, b) => b.length - a.length)
      .map(literal)
      .join(' ')})`;
  const word = (item) => `(seq ${item} ${boundary})`;
  return [
    ...keywords.map((text) =>
      rule(tokens.get(text), word(literal(text)), 'token')
    ),
    rule('JVM_RESERVED', word(alternatives(keywords))),
    rule(
      'Insn',
      word(alternatives([...names].filter((text) => !tokens.has(text)))),
      'token'
    ),
  ];
}

// Java chooses the terminal Int or Num by range. Compare the significant
// digits with the exact positive and negative bounds without converting a
// 64-bit number through the host's floating-point representation.
function magnitude(max, base) {
  const digit = base === 16 ? '(ref JVM_HEX)' : '(class plain (range 0 9))';
  const limit = max.toString(base);
  const width = Array(limit.length).fill(digit).join(' ');
  const higher = [];
  for (let i = 0; i < limit.length; i++) {
    // All non-decimal digits in these particular bounds are f.
    const n = parseInt(limit[i], base);
    if (n === base - 1) {
      continue;
    }
    const prefix = i === 0 ? '' : literal(limit.slice(0, i));
    const decimal = n < 9 ? `(range ${n + 1} 9)` : '';
    const hex = base === 16 ? '(range A F) (range a f)' : '';
    higher.push(`(seq ${prefix} (class plain ${decimal} ${hex}))`);
  }
  const check = higher.length
    ? `(not (choice ordered ${higher.join(' ')}))`
    : 'empty';
  return `(seq (and ${digit}) (repeat0 (literal 0))
    (choice ordered
      (seq (not (seq ${width})) (repeat0 ${digit}) ${boundary})
      (seq ${check} ${width} ${boundary})))`;
}

function integerRules(bits) {
  const upper = 1n << BigInt(bits - 1);
  const pair = (prefix, base, positive) =>
    rule(
      `JVM_${prefix}${bits}`,
      `(choice ordered
       (seq (literal -) ${magnitude(upper, base)})
       (seq ${positive} ${magnitude(upper - 1n, base)}))`
    );
  return [
    pair('DEC', 10, 'empty'),
    pair('HEX', 16, '(optional (literal %2B))'),
  ];
}

// A CUP 'error' branch recovers from bad input. It never accepts a source
// token. Assembly actions stay in the diagnostics for semantic lowering.
export async function importJasminGrammar(source, inputs) {
  const cup = importParserGenerator(source, 'java-cup');
  const [, scanner, ...productions] = parts(cup.links);
  if (
    cup.diagnostics.actions.length !== 116 ||
    cup.diagnostics.precedences.length ||
    scanner.values[0].id !== 'scanner'
  ) {
    throw new Error('Expected the pinned Jasmin productions');
  }
  const fields = parts(await read('scanner'));
  const links = nestGrammarLinks(
    [
      ...[...fields, ...productions].map((item) => item.format()),
      rule('JVM_LIMIT_DEC', magnitude(65535n, 10)),
      rule('JVM_LIMIT_HEX', magnitude(65535n, 16)),
      ...vocabulary(inputs),
      ...integerRules(32),
      ...integerRules(64),
    ].join('\n')
  );
  const workspace = createGrammarWorkspace();
  const entry = { id: 'jvm', language: 'jvm', format: 'links' };
  const grammar = workspace.import({ ...entry, source: links }).grammar;
  for (const name of scanner.values[2].values.slice(1)) {
    if (!grammar.rule(name.id)) {
      throw new Error(`Unbound Jasmin token ${name.id}`);
    }
  }
  workspace.import({ ...entry, id: 'jvm-end', source: await read('end') });
  const result = workspace.compose(await read('substitutions'), entry);
  return {
    diagnostics: cup.diagnostics,
    links: grammarEngine.renderGrammarLinks(result),
    lowering: { approximations: [], unsupported: [] },
  };
}
