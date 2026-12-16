import { readFile } from 'node:fs/promises';
import { nestGrammarLinks } from '../js/src/grammar/links.js';
import { percentEncodeLinksText as encode } from '../vendor/meta-language-grammar/src/grammar-links.js';
import { importParserGenerator } from './parser-generator-grammar.mjs';
import {
  bindTerminals,
  boundedDigits,
  parts,
  rule,
} from './parser-generator-scanner.mjs';

const read = (file) =>
  readFile(
    new URL(`../data/grammars/cil/${file}.lino`, import.meta.url),
    'utf8'
  );

// ILAsm builds its scanner table from two macro lists. Read only the
// declarative rows. Each alias inherits its opcode's operand category.
export function cilVocabulary(inputs) {
  const operands = new Map(
    Array.from(
      inputs
        .get('grammar_after.cpp')
        .matchAll(/^#define\s+(\w+)\s+(INSTR_\w+)/gmu),
      ([, type, token]) => [type, token]
    )
  );
  const opcodes = inputs.get('opcode.def');
  const classes = new Map();
  const tokens = new Map();
  function add(name, word) {
    if (!name) {
      throw new Error(`Unknown CIL operand for ${word}`);
    }
    if (!tokens.has(name)) {
      tokens.set(name, new Set());
    }
    tokens.get(name).add(word);
  }
  for (const [, id, word, operand] of opcodes.matchAll(
    /^OPDEF\((\w+),\s*"([^"]+)",[^,]+,[^,]+,\s*(\w+)/gmu
  )) {
    const name = operands.get(operand);
    classes.set(id, name);
    add(name, word);
  }
  let aliases = 0;
  for (const [, word, id] of opcodes.matchAll(
    /^OPALIAS\(\w+,\s*"([^"]+)",\s*(\w+)\)/gmu
  )) {
    add(classes.get(id), word);
    aliases++;
  }
  let keywords = 0;
  for (const [, word, name] of inputs
    .get('il_kywd.h')
    .matchAll(/^\s*KYWD\(\s*"([^"]+)",\s*(\w+)/gmu)) {
    if (name !== '0') {
      add(name, word);
      keywords++;
    }
  }
  if (
    operands.size !== 17 ||
    classes.size !== 294 ||
    aliases !== 12 ||
    keywords !== 260
  ) {
    throw new Error('Expected the pinned CIL vocabulary');
  }

  return tokens;
}

export function cilReservedNames(inputs) {
  const words = [...cilVocabulary(inputs).values()].flatMap((set) => [...set]);
  return [...new Set(words.filter((word) => /^\w+$/u.test(word)))].sort();
}

function vocabulary(inputs) {
  const tokens = cilVocabulary(inputs);
  // Test the longest spelling first, including dots in instruction names.
  // Never split a dotted identifier such as "class.Library" at a keyword.
  const word = (spellings) => {
    const choices = [...spellings]
      .sort((a, b) => b.length - a.length)
      .map((item) => `(literal ${encode(item)})`);
    const match =
      choices.length === 1
        ? choices[0]
        : `(choice ordered ${choices.join(' ')})`;
    return `(seq ${match} (ref IL_BOUNDARY))`;
  };
  const names = [...tokens.values()].flatMap((set) => [...set]);
  return [
    ...Array.from(tokens, ([name, spellings]) =>
      rule(name, word(spellings), 'token')
    ),
    rule('IL_RESERVED', word(names)),
  ];
}

function integers(bits) {
  // The positive spelling accepts all bit patterns, including 0xffffffff.
  const unsigned = (1n << BigInt(bits)) - 1n;
  const signed = 1n << BigInt(bits - 1);
  const number = (max) => {
    const value = (base, digits) =>
      boundedDigits(max, base, `(ref ${digits})`, '(ref IL_END_NUMBER)');
    return `(choice ordered
      (seq (literal 0) (class plain (char x) (char X)) ${value(16, 'IL_HEX')})
      (seq (and (literal 0)) ${value(8, 'IL_OCTAL')})
      (seq (not (literal 0)) ${value(10, 'IL_DIGIT')}))`;
  };
  return rule(
    `IL_INT${bits}`,
    `(choice ordered (seq (literal -) ${number(signed)}) ${number(unsigned)})`
  );
}

export async function importCilGrammar(source, inputs) {
  const bison = importParserGenerator(source, 'bison');
  const [, scanner, ...productions] = parts(bison.links);
  if (
    bison.diagnostics.actions.length !== 786 ||
    bison.diagnostics.precedences.length ||
    productions.length !== 185 ||
    scanner.values[0].id !== 'scanner'
  ) {
    throw new Error('Expected the pinned ILAsm productions');
  }
  const fields = parts(await read('scanner'));
  const links = nestGrammarLinks(
    [
      ...[...fields, ...productions].map((item) => item.format()),
      ...vocabulary(inputs),
      integers(32),
      integers(64),
    ].join('\n')
  );
  return {
    diagnostics: bison.diagnostics,
    links: bindTerminals('cil', links, scanner, await read('substitutions')),
    lowering: { approximations: [], unsupported: [] },
  };
}
