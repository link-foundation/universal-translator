import { composeTreeSitterScanner } from './tree-sitter-native.mjs';

const seq = (...members) => ({ type: 'SEQ', members });
const choice = (...members) => ({ type: 'CHOICE', members });
const symbol = (name) => ({ type: 'SYMBOL', name });
const alias = (name) => ({
  type: 'ALIAS',
  named: true,
  value: 'name',
  content: symbol(name),
});

// Bind a different word rule to each RESERVED occurrence. In PHP $class
// is a variable, className is an identifier and class is a keyword.
function wordContexts(grammar) {
  const { word, rules, reserved } = grammar;
  if (
    word !== 'name' ||
    rules.name.type !== 'PATTERN' ||
    Object.keys(reserved).sort().join() !== 'classes,global,nothing' ||
    reserved.nothing.length
  ) {
    throw new Error('Expected PHP word contexts');
  }
  function visit(value) {
    if (!value || typeof value !== 'object') {
      return value;
    }
    if (value.type === 'RESERVED') {
      const context = value.context_name;
      if (
        value.content.name !== word ||
        !['nothing', 'classes'].includes(context)
      ) {
        throw new Error('Unexpected PHP keyword context');
      }
      return alias(`_php_${context}`);
    }
    for (const key of Object.keys(value)) {
      value[key] = visit(value[key]);
    }
    return value;
  }
  visit(rules);
  delete grammar.reserved;
  rules._php_nothing = rules.name;
  rules._php_classes = rules.name;
  for (const context of ['global', 'classes']) {
    rules[`_php_${context}_words`] = {
      type: 'TOKEN',
      content: choice(...reserved[context]),
    };
  }
}

// Look ahead for a complete word. A keyword prefix followed by an
// identifier character cannot disqualify an identifier.
function lowerTokens(rules) {
  // When the short variable form is followed by a member or subscript,
  // keep both parts in the same expression.
  const part = rules.find((rule) => rule.name === '_simple_string_part');
  if (!part.body.includes('(ref _simple_variable)')) {
    throw new Error('Expected PHP string variable');
  }
  part.body = part.body.replace(
    '(ref _simple_variable)',
    '(seq (ref _simple_variable) (immediateToken (not (ref PHP_NEXT))))'
  );
  for (const [name, context] of [
    ['name', 'global'],
    ['_php_classes', 'classes'],
  ]) {
    const rule = rules.find((entry) => entry.name === name);
    const stop = `(seq (ref _php_${context}_words) (not (ref PHP_REST)))`;
    rule.body = `(token (seq (not ${stop}) ${rule.body}))`;
  }
}

// PHP also treats bare words in simple string subscripts and property
// names as literal names. Keep the general expression context outside
// strings unchanged, including for a variable variable.
function stringNames(rules) {
  const ordinary = alias('_php_nothing');
  const property =
    rules._simple_string_member_access_expression.content.members[2];
  const keys = rules._simple_string_array_access_argument.members;
  const [dollar, open, , close] =
    rules.dynamic_variable_name.members[1].members;
  if (
    property.content.name !== 'name' ||
    keys[2].name !== 'name' ||
    open.value !== '{' ||
    close.value !== '}'
  ) {
    throw new Error('Expected PHP string expressions');
  }
  property.content = ordinary;
  keys[2] = ordinary;
  rules.php_string_variable = seq(dollar, open, ordinary, close);
  rules._simple_string_part.members.push({
    type: 'ALIAS',
    content: symbol('php_string_variable'),
    named: true,
    value: 'dynamic_variable_name',
  });
}

function strings(rules) {
  // Give the quoted text precedence over comments at the point where
  // the parser asks for a token, before it skips extras in the scanner.
  for (const body of [
    rules._interpolated_string_body,
    rules._interpolated_execution_operator_body,
    rules._interpolated_string_body_heredoc,
  ]) {
    const [, variable, literal] = body.content.members;
    for (const part of [variable.members[1], literal]) {
      if (part.value !== 'string_content' || part.content.type !== 'SYMBOL') {
        throw new Error('Expected PHP string content');
      }
      part.content = {
        type: 'IMMEDIATE_TOKEN',
        content: { type: 'PREC', value: 1, content: part.content },
      };
    }
  }
  // Pair the optional quotes and require a newline after every opening
  // label. A closing marker belongs at the beginning of a later line.
  const [start, open, label, close, , end] = rules.heredoc.members;
  if (
    label.content.name !== 'heredoc_start' ||
    end.content.name !== 'heredoc_end' ||
    open.members[0].value !== '"' ||
    close.members[0].content.value !== '"'
  ) {
    throw new Error('Expected PHP document markers');
  }
  const quoted = seq(open.members[0], label, close.members[0]);
  rules.heredoc = seq(
    start,
    choice(quoted, label),
    ...rules.heredoc.members.slice(4)
  );
}

export function importPhpTreeSitterGrammar(source) {
  const grammar = JSON.parse(source);
  if (
    grammar.externals.at(-1)?.name !== 'sentinel_error' ||
    JSON.stringify(grammar.rules).includes('"sentinel_error"')
  ) {
    throw new Error('Expected PHP error recovery sentinel');
  }
  grammar.externals.pop();
  wordContexts(grammar);
  stringNames(grammar.rules);
  strings(grammar.rules);
  // Keep the closing tag available for automatic semicolon lookahead.
  // Between statements PHP can switch to markup and back, even in a block.
  const boundary = grammar.extras.pop();
  if (boundary.name !== 'text_interpolation') {
    throw new Error('Expected PHP markup boundary');
  }
  grammar.rules.statement.members.push(boundary);
  return composeTreeSitterScanner(grammar, 'php', 'tags', lowerTokens);
}
