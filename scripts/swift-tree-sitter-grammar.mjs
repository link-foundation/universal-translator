import { composeScannerOperations } from './tree-sitter-operations.mjs';

const fixed = {
  _explicit_semi: ';',
  _arrow_operator_custom: '->',
  _dot_custom: '.',
  _conjunction_operator_custom: '&&',
  _disjunction_operator_custom: '||',
  _nil_coalescing_operator_custom: '??',
  _double_optional_custom: '??',
  _eq_custom: '=',
  _eq_eq_custom: '==',
  _bang_custom: '!',
  _throws_keyword: 'throws',
  _rethrows_keyword: 'rethrows',
  default_keyword: 'default',
  where_keyword: 'where',
  else: 'else',
  catch_keyword: 'catch',
  _as_custom: 'as',
  _as_quest_custom: 'as?',
  _as_bang_custom: 'as!',
  _async_keyword_custom: 'async',
  _hash_symbol_custom: '#',
  _directive_if: '#if',
  _directive_elseif: '#elseif',
  _directive_else: '#else',
  _directive_endif: '#endif',
};

const symbol = (name) => ({ type: 'SYMBOL', name });

export function importSwiftTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  const { rules } = grammar;
  // Swift rejects literal terminal controls, including ESC and BEL.
  rules.line_str_text.value = String.raw`[^\x00-\x08\x0A-\x1F\x7F\\"]+`;
  rules.multi_line_str_text.value = String.raw`[^\x00-\x08\x0B\x0C\x0E-\x1F\x7F\\"]+`;
  // Swift operators beginning with a dot may contain further dots.
  const head =
    '=/+!*%<>&|^?~¡-§©«¬®°±¶»¿×÷‖-‗†-‧‰-‾⁁-⁓⁕-⁞←-⏿─-❵➔-⯿⸀-⹿、-〃〈-〠〰';
  const tail = `${
    head
  }\u0300-\u036f\u1dc0-\u1dff\u20d0-\u20ff\ufe00-\ufe0f\ufe20-\ufe2f\u{e0100}-\u{e01ef}`;
  rules._custom_operator = {
    type: 'PATTERN',
    value: `[.][.${tail}-]+|[${head}-][${tail}-]*`,
  };
  for (const [name, value] of Object.entries(fixed)) {
    if (!grammar.externals.some((entry) => entry.name === name)) {
      throw new Error(`Missing Swift operator ${name}`);
    }
    rules[name] = { type: 'STRING', value };
  }
  // The fake bang only signals context to the native scanner. The
  // immediate exclamation and question mark are in _try_operator_type.
  const optional = rules.try_operator.content.members[1];
  optional.members = optional.members.filter(
    ({ name }) => name !== '_fake_try_bang'
  );
  grammar.externals = grammar.externals.filter(
    ({ name }) =>
      !Object.hasOwn(fixed, name) &&
      ![
        '_fake_try_bang',
        '_custom_operator',
        'raw_str_continuing_indicator',
      ].includes(name)
  );
  // Start each raw literal with its own delimiter stack entry. A nested
  // literal inside interpolation can have a different number of hashes.
  const opening = symbol('_raw_start');
  grammar.externals.push(opening);
  const raw = rules.raw_string_literal.members;
  raw[0].content.members.pop();
  raw.unshift(opening);
  return composeScannerOperations(
    'swift',
    grammar,
    ['_implicit_semi', 'raw_str_part', 'raw_str_end_part'],
    (native) => {
      // Even an unterminated block comment cannot be read as an operator.
      for (const rule of native) {
        if (
          [
            'custom_operator',
            '_multiplicative_operator',
            '_oneline_regex_literal',
          ].includes(rule.name)
        ) {
          rule.body = `(token (seq (not (choice ordered (literal %2F%2A) (literal %2F%2F))) ${rule.body}))`;
        }
        if (rule.name === 'line_string_literal') {
          rule.body =
            '(seq (literal %22) (repeat0 (immediateToken (choice unordered (capture labeled text (ref _line_string_content)) (ref _interpolation)))) (immediateToken (literal %22)))';
        }
      }
    }
  );
}
