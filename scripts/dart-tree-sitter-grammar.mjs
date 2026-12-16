import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';

const open = '(literal %2F%2A)';
const close = '(literal %2A%2F)';
const doc = '(literal %2F%2A%2A)';
const nested = '_ut_dart_comment';
const block = `(seq ${open} (repeat0 (choice ordered (ref ${nested}) (seq (not ${open}) (not ${close}) any))) ${close})`;
const excluded = '(char %22) (char %27) (char %24) (char %5C)';
const oneLine = `(immediateToken (repeat1 (class negated ${excluded} (char %0A) (char %0D))))`;
const multiple = `(immediateToken (repeat1 (class negated ${excluded})))`;
const externals = {
  _template_chars_single: multiple,
  _template_chars_double: multiple,
  _template_chars_single_single: oneLine,
  _template_chars_double_single: oneLine,
  _template_chars_raw_slash: '(immediateToken (literal %5C))',
  _block_comment: `(token (seq (not ${doc}) (ref ${nested})))`,
  _documentation_block_comment: `(token (seq (and ${doc}) (ref ${nested})))`,
};

function stringRule(rule, raw, style, multiline) {
  const quote = style === 'single' ? '%27' : '%22';
  const other = style === 'single' ? '%22' : '%27';
  const delimiter = multiline ? quote.repeat(3) : quote;
  const prefix = raw ? 'r' : '';
  const token = `_template_chars_${style}${multiline ? '' : '_single'}`;
  if (
    !rule.body.includes(`(ref ${token})`) ||
    !rule.body.includes(`(literal ${prefix}${delimiter})`)
  ) {
    throw new Error(`The pinned Dart ${rule.name} tokens changed`);
  }
  // An immediate token keeps scanner extras (including a comment opener)
  // inside the string. A triple quote ends the string at its first match.
  const pieces = [`(ref ${token})`, `(immediateToken (literal ${other}))`];
  if (multiline) {
    pieces.push(
      `(immediateToken (seq (not (literal ${delimiter})) (literal ${quote})))`
    );
  }
  if (raw) {
    pieces.push(
      '(ref _template_chars_raw_slash)',
      '(immediateToken (literal %24))'
    );
  } else {
    pieces.push('(ref escape_sequence)', '(ref template_substitution)');
  }
  const start = `(literal ${prefix}${delimiter})`;
  const first = multiline
    ? start
    : `(token (seq ${start} (not (literal ${quote}${quote}))))`;
  const body = `(seq ${first} (repeat0 (choice unordered ${pieces.join(' ')})) (immediateToken (literal ${delimiter})))`;
  return multiline ? `(precedence 0 left ${body})` : body;
}

export function importDartTreeSitterGrammar(source) {
  const native = importTreeSitterNative(source, { externals });
  const comment = native.rules.find(({ name }) => name === 'comment');
  // The lexical fallback in the grammar only recognizes non-nested block
  // comments. It must not accept the first close of an unfinished outer block.
  const fallback = comment?.body.indexOf(` (seq ${open} `) ?? -1;
  const strings = native.rules.filter(({ name }) =>
    /^_(?:raw_)?string_literal_(?:single|double)_quotes(?:_multiple)?$/u.test(
      name
    )
  );
  if (
    fallback < 0 ||
    strings.length !== 8 ||
    native.rules.some(({ name }) => name === nested) ||
    Object.keys(externals).some(
      (key) =>
        !native.rules.some(({ name, external }) => external && name === key)
    )
  ) {
    throw new Error('The pinned Dart scanner rules changed');
  }
  comment.body = `${comment.body.slice(0, fallback)})`;
  native.rules.push({ name: nested, kind: 'silent', body: block });
  for (const rule of strings) {
    rule.body = stringRule(
      rule,
      rule.name.startsWith('_raw_'),
      rule.name.includes('_single_') ? 'single' : 'double',
      rule.name.endsWith('_multiple')
    );
  }
  return { links: renderTreeSitterNative(native), report: native.report };
}
