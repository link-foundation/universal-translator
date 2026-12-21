import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from './tree-sitter-native.mjs';

export function importNasmGrammar(source) {
  const grammar = JSON.parse(source);
  // Context-local names are already recognized in preprocessor expressions.
  // Use the same spelling in definitions without allowing % in ordinary words.
  const tail = grammar.rules.word.content.value;
  if (!tail.startsWith('\\$?') || !tail.endsWith(']*')) {
    throw new Error('The NASM word pattern changed');
  }
  const macro = { type: 'PATTERN', value: `%(?:\\$+|%)${tail.slice(3)}` };
  const base = grammar.rules.call_syntax_expression.content.members[0];
  base.content = { type: 'CHOICE', members: [base.content, macro] };
  for (const name of [
    'preproc_def',
    'preproc_function_def',
    'preproc_undef',
    'preproc_alias',
  ]) {
    const field = grammar.rules[name].members.find(
      (member) => member.name === 'name'
    );
    if (field?.content.name !== 'word') {
      throw new Error('Expected NASM macro name');
    }
    field.content = { type: 'CHOICE', members: [field.content, macro] };
  }
  // A hyphen in a section name does not change arithmetic subtraction.
  const section = grammar.rules.assembl_directive_sections.members[1];
  section.content = {
    type: 'ALIAS',
    named: true,
    value: 'word',
    content: { type: 'PATTERN', value: `${tail.slice(0, -2)}-]*` },
  };
  // Line endings separate source lines. Keep escaped line endings as extras.
  const spaces = grammar.extras.find((extra) =>
    extra.value?.startsWith('\\s|')
  );
  if (!spaces) {
    throw new Error('Expected NASM line continuations');
  }
  spaces.value = `[ \t\f\v]+${spaces.value.slice(2)}`;
  // Preserve each operator level. The outer precedence would replace
  // multiplication and addition with the same level on binary nodes.
  grammar.rules.binary_expression = grammar.rules.binary_expression.content;
  grammar.rules.register = {
    type: 'PATTERN',
    value: registerPattern(
      grammar.rules.register.members.map(({ value }) => value)
    ),
  };
  const native = importTreeSitterNative(grammar);
  // Prefer a simple operand only at a complete operand boundary. Otherwise
  // keep all the original alternatives, including arithmetic and relocations.
  const operand = native.rules.find((rule) => rule.name === 'operand');
  const boundary =
    '(and (choice ordered (literal %2C) (literal %0A) (literal %0D) (not any)))';
  const common =
    '(choice ordered (ref preproc_expression) (ref register) (ref number_literal) (ref word))';
  operand.body = `(choice ordered (seq ${common} ${boundary}) ${operand.body})`;
  return { links: renderTreeSitterNative(native), report: native.report };
}

// Share prefixes of case-insensitive register spellings. Keep optional
// endings inside the token so xmm10 and xmm1 remain distinct.
function registerPattern(names) {
  const groups = new Map();
  for (const name of names) {
    const atom = /^(?:\[[a-z][A-Z]\]|[0-9])/u.exec(name);
    if (!atom) {
      throw new Error('Expected NASM register spelling');
    }
    const [prefix] = atom;
    if (!groups.has(prefix)) {
      groups.set(prefix, []);
    }
    groups.get(prefix).push(name.slice(prefix.length));
  }
  const choices = [];
  for (const [prefix, suffixes] of groups) {
    const rest = suffixes.filter(Boolean);
    let pattern = prefix;
    if (rest.length) {
      const suffix = registerPattern(rest);
      pattern += rest.length === suffixes.length ? suffix : `(?:${suffix})?`;
    }
    choices.push(pattern);
  }
  return choices.length === 1 ? choices[0] : `(?:${choices.join('|')})`;
}
