import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const lit = (text) =>
  `(literal ${encodeURIComponent(text).replaceAll('(', '%28').replaceAll(')', '%29')})`;
const comma = lit(',');
const symbol = '(ref _gnu_symbol)';
const int = '(ref int)';
const register = '(ref reg)';

function directives(target) {
  const marker = target === 'gas' ? '@' : '%';
  const difference = `(seq ${symbol} (literal -) ${symbol})`;
  const sectionName = `(seq ${symbol} (repeat0 (seq (literal -) ${symbol})))`;
  const flags = `(seq ${comma} (ref string) ${comma} ${lit(`${marker}progbits`)} (optional (seq ${comma} ${int})))`;
  const kind = (name) => `(capture labeled kind ${lit(`.${name}`)})`;
  return `(choice unordered
    (seq ${kind('type')} ${symbol} ${comma} (choice unordered ${lit(`${marker}function`)} ${lit(`${marker}object`)}))
    (seq ${kind('size')} ${symbol} ${comma} (choice unordered ${difference} ${int}))
    (seq ${kind('set')} ${symbol} ${comma} ${int})
    (seq ${kind('section')} ${sectionName} (optional ${flags}))
    (seq ${kind('p2align')} ${int} (optional (seq ${comma} ${int}))))`;
}

function gasOperands(extend) {
  const relocation = `(seq ${symbol} (choice unordered ${lit('@PLT')} ${lit('@GOTPCREL')}))`;
  const offset = `(choice unordered ${symbol} ${relocation} ${int})`;
  const indexed = `(seq ${comma} ${register} (optional (seq ${comma} ${int})))`;
  const address = `(choice unordered (seq ${register} (optional ${indexed})) ${indexed})`;
  extend(
    'ptr',
    `(seq (optional ${offset}) ${lit('(')} ${address} ${lit(')')})`
  );
  extend('_expr', `(choice unordered ${relocation} (seq ${lit('$')} ${int}))`);
}

function armOperands(extend, rule) {
  // The generic grammar treats # as a comment anywhere. Here # starts
  // an immediate operand. Keep whole-line # annotations as items.
  const comment = rule('line_comment');
  const first =
    '(seq (literal %23) (alias unnamed_token (immediateToken (repeat0 (class negated (char %0A))))))';
  if (!comment.body.includes(first)) {
    throw new Error('The pinned assembly line comments changed');
  }
  comment.body = comment.body.replace(first, '');
  extend('_item', first);
  const immediate = `(seq ${lit('#')} ${symbol})`;
  const shift = `(seq (choice unordered (literal lsl) (literal lsr) (literal asr)) ${int})`;
  const relocation = `(seq (choice unordered ${lit(':lo12:')} ${lit(':got_lo12:')} ${lit(':got:')}) ${symbol})`;
  const index = `(seq ${register} (optional (seq ${comma} ${shift})))`;
  const offset = `(choice unordered ${immediate} ${index} ${relocation})`;
  extend('ptr', `(seq ${lit('[')} ${register} ${comma} ${offset} ${lit(']')})`);
  extend(
    '_expr',
    `(choice unordered ${immediate} ${shift} ${relocation} (seq ${lit('=')} ${int}))`
  );
  const instruction = rule('instruction');
  instruction.body = instruction.body.replace(
    '(ref word)',
    '(choice unordered (ref word) (token (seq (literal b.) (repeat1 (class plain (range a z))))))'
  );
}

// On complete comma-separated GNU instructions the generic grammar need
// not recursively try every operand as a space-separated infix expression.
// Check the line boundary before committing to that alternative.
function preferCompleteInstruction(rule) {
  const instruction = rule('instruction');
  const operands =
    '(optional (seq (ref _expr) (repeat0 (seq (literal %2C) (ref _expr))) (optional (literal %2C))))';
  const infix = '(repeat0 (ref _tc_expr))';
  const choice = `(choice unordered ${operands} ${infix})`;
  if (!instruction.body.includes(choice)) {
    throw new Error('The pinned assembly operand alternatives changed');
  }
  const end = '(and (choice ordered (literal %0A) (not any)))';
  instruction.body = instruction.body.replace(
    choice,
    `(choice ordered (seq ${operands} ${end}) ${choice})`
  );
  const item = rule('_item');
  // Only an entire instruction can bypass the general item choice. In
  // particular "loop:" must still have a chance to parse as a label.
  item.body = `(choice ordered (seq (ref instruction) ${end}) ${item.body})`;
}

// The generic grammar considers an identifier, a register and a word for
// every operand. Resolve the common unambiguous forms first. Fall back on
// the imported expression for scaled addresses, lists and other spellings.
function preferOperand(rule, target) {
  const arm = target === 'arm64';
  const digits = '(repeat1 (class plain (range 0 9)))';
  const number = `(seq (optional (literal -)) ${digits})`;
  const gpr = `(choice ordered (literal sp) (literal xzr) (literal wzr) (seq (class plain (char x) (char w) (char d)) ${digits}))`;
  const x86 =
    '(seq (literal %25) (repeat1 (class plain (range a z) (range 0 9))))';
  const reg = `(alias reg (token ${arm ? gpr : x86}))`;
  const immediate = `(alias int (token (seq ${lit(arm ? '#' : '$')} ${number})))`;
  const armOffset = `(choice ordered ${immediate} (seq ${lit('#')} ${symbol}))`;
  const armPtr = `(seq ${lit('[')} ${reg} (optional (seq ${comma} ${armOffset})) ${lit(']')} (optional (literal %21)))`;
  const gasPtr = `(seq (optional (choice ordered ${symbol} (token ${number}))) ${lit('(')} ${reg} ${lit(')')})`;
  const ptr = `(alias ptr ${arm ? armPtr : gasPtr})`;
  const boundary = `(and (choice ordered ${comma} (literal %0A) (not any)))`;
  const common = `(choice ordered ${reg} ${immediate} ${ptr} (alias ident ${symbol}))`;
  const expr = rule('_expr');
  expr.body = `(choice ordered (seq ${common} ${boundary}) ${expr.body})`;
}

// Both catalog entries pin the same grammar. Keep its original operands
// alongside the extra address and relocation forms used in each dialect.
export function importGnuAssemblyGrammar(source, target) {
  const native = importTreeSitterNative(source);
  // Consume each run of horizontal trivia together. Do not absorb newline,
  // which separates statements in the pinned grammar.
  const spaces = native.extras.indexOf(
    '(choice unordered (literal %20) (literal %09) (literal %0D))'
  );
  if (spaces < 0) {
    throw new Error('The pinned assembly separators changed');
  }
  native.extras[spaces] =
    '(repeat1 (class plain (char %20) (char %09) (char %0D)))';
  const rule = (name) => native.rules.find((entry) => entry.name === name);
  if (
    !['gas', 'arm64'].includes(target) ||
    rule('_gnu_symbol') ||
    !rule('instruction')?.body.includes('(capture labeled kind (ref word))')
  ) {
    throw new Error('Unexpected GNU assembly grammar');
  }
  const extend = (name, body) => {
    const original = rule(name);
    original.body = `(choice unordered ${original.body} ${body})`;
  };
  native.rules.push({
    name: '_gnu_symbol',
    kind: 'token',
    body: '(seq (class plain (range a z) (range A Z) (char _) (char .)) (repeat0 (class plain (range a z) (range A Z) (range 0 9) (char _) (char .))))',
  });
  extend('meta', directives(target).replace(/\s+/gu, ' '));
  if (target === 'gas') {
    gasOperands(extend);
  } else {
    armOperands(extend, rule);
  }
  preferCompleteInstruction(rule);
  preferOperand(rule, target);
  return { links: renderTreeSitterNative(native), report: native.report };
}
