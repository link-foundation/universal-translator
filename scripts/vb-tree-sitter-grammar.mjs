import { composeScannerOperations } from './tree-sitter-operations.mjs';

const pattern = (value) => ({ type: 'PATTERN', value });
const symbol = (name) => ({ type: 'SYMBOL', name });
const hints = new Set([
  '_error_sentinel',
  '_query_clause_follows',
  '_xml_misc_follows',
]);

export function importVbTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { rules } = grammar;
  if (!grammar.case_insensitive_keywords) {
    throw new Error('Expected Visual Basic case-insensitive keywords');
  }
  const keywords = new Map();
  function lower(node) {
    if (node.type === 'STRING' && /^[A-Z][A-Z0-9]*$/u.test(node.value)) {
      const name = `_vb_${node.value}`;
      keywords.set(
        name,
        pattern(
          node.value.replace(/[A-Z]/gu, (c) => `[${c}${c.toLowerCase()}]`)
        )
      );
      return symbol(name);
    }
    if (node.content) {
      node.content = lower(node.content);
    }
    if (node.members) {
      node.members = node.members
        .filter(({ name }) => !hints.has(name))
        .map(lower);
    }
    return node;
  }
  Object.keys(rules).forEach((name) => {
    rules[name] = lower(rules[name]);
  });
  Object.assign(rules, Object.fromEntries(keywords), {
    _member_end: symbol('_vb_END'),
    _block_end: symbol('_vb_END'),
    _vb_END: pattern('[Ee][Nn][Dd]'),
    _vb_tail: pattern('[\\p{L}\\p{Nl}\\p{Nd}\\p{Mn}\\p{Mc}\\p{Pc}\\p{Cf}]'),
    _open_paren_of: { type: 'STRING', value: '(' },
    xml_name: pattern('[\\p{L}_:][\\p{L}\\p{Nd}_.:-]*'),
    xml_attribute_value: pattern('"[^"<]*"|\\x27[^\\x27<]*\\x27'),
    xml_text: pattern('[^<]+'),
    interpolated_text: pattern('([^"“”{}]|["“”]["“”]|\\{\\{|\\}\\})+'),
    interpolation_format: pattern('[^}"“”\\r\\n]+'),
  });
  grammar.externals = grammar.externals.filter(
    ({ name }) => !hints.has(name) && !Object.hasOwn(rules, name)
  );
  return composeScannerOperations(
    'vb',
    grammar,
    ['_newline', '_accessor_newline'],
    (native) => {
      for (const rule of native) {
        if (keywords.has(rule.name) || rule.name === '_vb_END') {
          rule.body = `(token (seq ${rule.body} (not (ref _vb_tail))))`;
        }
        if (
          ['interpolated_text', 'interpolation_format', 'xml_text'].includes(
            rule.name
          )
        ) {
          rule.body = `(immediateToken ${rule.body})`;
        }
      }
    }
  );
}
