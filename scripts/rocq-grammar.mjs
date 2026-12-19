import { readFile } from 'node:fs/promises';
import { createGrammarWorkspace, grammarEngine } from '../js/src/index.js';
import { GrammarBuilder as build } from '../vendor/meta-language-grammar/src/grammar.js';

export async function composeRocqGrammar(source) {
  const read = (file) =>
    readFile(
      new URL(`../data/grammars/rocq/${file}.lino`, import.meta.url),
      'utf8'
    );
  const workspace = createGrammarWorkspace();
  const entry = { id: 'rocq', language: 'rocq', format: 'links' };
  workspace.import({ ...entry, source });
  workspace.import({ ...entry, id: 'prefix', source: await read('prefix') });
  const grammar = workspace.compose(await read('substitutions'), entry);
  // Silent precedence levels add calls to every nested term.
  // Reference the same alternatives directly and keep the named cast node.
  const term = grammar.rule('term');
  const cast = grammar.rule('term_cast');
  const inner = grammar.rule('ninety_nine_level_term').expression;
  if (
    inner.name !== 'ten_level_term' ||
    term.expression.name !== 'hundred_level_term'
  ) {
    throw new Error('Expected the pinned Rocq term levels');
  }
  const alternatives = grammar.rule(inner.name).expression;
  const [, ...suffix] = cast.expression.item.items;
  grammar.rules.set('term_cast', {
    ...cast,
    expression: {
      ...cast.expression,
      item: build.seq(alternatives, ...suffix),
    },
  });
  grammar.rules.set('term', {
    ...term,
    expression: build.choice(build.ref('term_cast'), alternatives),
  });
  groupBindings(grammar);
  separateOperators(grammar);
  for (const name of ['parenthesized_term', 'parenthesized_pattern']) {
    const rule = grammar.rule(name);
    // Flat tuples of names need no tentative application or infix readings.
    // Keep the original alternatives for mixed terms, projections and patterns.
    const identifier = build.ref('identifier');
    const tuple = build.seq(
      build.literal('('),
      identifier,
      build.repeat1(build.seq(build.literal(','), identifier)),
      build.literal(')')
    );
    grammar.rules.set(name, {
      ...rule,
      expression: build.orderedChoice(tuple, rule.expression),
    });
  }
  return grammarEngine.renderGrammarLinks(grammar);
}

function groupBindings(grammar) {
  const rule = grammar.rule('let_expression_term');
  const { expression } = rule;
  const items = expression.item.items;
  const body = items.at(-1);
  if (body.label !== 'body' || items[1].label !== 'name') {
    throw new Error('Expected a named Rocq let binder');
  }
  // Keep each binding's value and the final body. A following named let
  // continues the sequence without nesting through every precedence level.
  const bindings = build.repeat1(build.seq(...items.slice(0, -1)));
  const guard = build.not(build.seq(items[0], items[1]));
  grammar.rules.set(rule.name, {
    ...rule,
    expression: { ...expression, item: build.seq(bindings, guard, body) },
  });
}

function separateOperators(grammar) {
  // Rocq tokenizes <- as a single operator. Keep < -n available.
  const rule = grammar.rule('comparison_operation');
  const { expression } = rule;
  const [left, operators, right] = expression.item.items;
  if (!operators.items.some(({ value }) => value === '<')) {
    throw new Error('Expected a Rocq comparison operator');
  }
  const choices = operators.items.map((op) =>
    op.value === '<'
      ? { kind: 'token', item: build.seq(op, build.not(build.literal('-'))) }
      : op
  );
  const item = build.seq(left, build.choice(...choices), right);
  grammar.rules.set(rule.name, {
    ...rule,
    expression: { ...expression, item },
  });
}
