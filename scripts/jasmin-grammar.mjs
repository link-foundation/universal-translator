import { readFile } from 'node:fs/promises';
import {
  bindTerminals,
  boundedDigits,
  parts,
  rule,
} from './parser-generator-scanner.mjs';
import { nestGrammarLinks } from '../js/src/grammar/links.js';
import { percentEncodeLinksText as encode } from '../vendor/meta-language-grammar/src/grammar-links.js';
import { importParserGenerator } from './parser-generator-grammar.mjs';

const read = (file) =>
  readFile(
    new URL(`../data/grammars/jvm/${file}.lino`, import.meta.url),
    'utf8'
  );
const literal = (word) => `(literal ${encode(word)})`;
const boundary = '(ref JVM_BOUNDARY)';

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

function magnitude(max, base) {
  const digit = base === 16 ? '(ref JVM_HEX)' : '(class plain (range 0 9))';
  return boundedDigits(max, base, digit, boundary);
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
  return {
    diagnostics: cup.diagnostics,
    links: bindTerminals('jvm', links, scanner, await read('substitutions'), [
      { id: 'jvm-end', source: await read('end') },
    ]),
    lowering: { approximations: [], unsupported: [] },
  };
}
