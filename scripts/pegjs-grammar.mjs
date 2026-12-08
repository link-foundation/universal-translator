import peggy from 'peggy';
import {
  Grammar,
  GrammarBuilder as build,
  choice,
  sequence,
} from '../vendor/meta-language-grammar/src/grammar.js';
import { renderGrammarLinks } from '../vendor/meta-language-grammar/src/grammar-links.js';

const unary = {
  optional: build.optional,
  zero_or_more: build.repeat0,
  one_or_more: build.repeat1,
  simple_and: build.and,
  simple_not: build.not,
};

function characterClass(node) {
  const items = node.parts.map((part) =>
    typeof part === 'string'
      ? { kind: 'char', value: part }
      : { kind: 'range', start: part[0], end: part[1] }
  );
  if (node.ignoreCase) {
    if (
      node.unicode ||
      !node.parts
        .flat()
        .every((part) => part.length === 1 && part.charCodeAt(0) < 0x80)
    ) {
      throw new Error('PEG.js Unicode case-insensitive classes need lowering');
    }
    const contains = (character) =>
      items.some((item) =>
        item.kind === 'char'
          ? item.value === character
          : item.start <= character && character <= item.end
      );
    const folded = [];
    for (const lower of 'abcdefghijklmnopqrstuvwxyz') {
      const upper = lower.toUpperCase();
      const hasLower = contains(lower);
      if (hasLower !== contains(upper)) {
        folded.push({ kind: 'char', value: hasLower ? upper : lower });
      }
    }
    items.push(...folded);
  }
  return build.charClass(items, node.inverted);
}

function embeddedCode(node, rule) {
  const { start, end } = node.codeLocation;
  return { kind: node.type, rule, offset: start.offset, end: end.offset };
}

function expression(node, rule, actions) {
  const child = (value) => expression(value, rule, actions);
  if (Object.hasOwn(unary, node.type)) {
    return unary[node.type](child(node.expression));
  }
  switch (node.type) {
    case 'choice':
      return choice(node.alternatives.map(child), true);
    case 'sequence':
      return sequence(node.elements.map(child));
    case 'rule_ref':
      return build.ref(node.name);
    case 'literal':
      return node.ignoreCase
        ? build.literalInsensitive(node.value)
        : build.literal(node.value);
    case 'class':
      return characterClass(node);
    case 'any':
      return build.any();
    case 'labeled':
      return build.capture(node.label, child(node.expression));
    case 'text':
      return build.capture(null, child(node.expression));
    case 'action':
      actions.push(embeddedCode(node, rule));
      return child(node.expression);
    case 'named':
    case 'group':
      return child(node.expression);
    default:
      throw new Error(`Unsupported PEG.js expression ${node.type} in ${rule}`);
  }
}

/** Convert PEG.js productions without evaluating action or initializer code. */
export function importPegjsGrammar(source) {
  const parsed = peggy.parser.parse(source);
  if (parsed.imports.length) {
    throw new Error('PEG.js grammar imports need resolved sources');
  }
  const actions = [parsed.topLevelInitializer, parsed.initializer]
    .filter(Boolean)
    .map((node) => embeddedCode(node, null));
  const rules = new Map();
  for (const { name, expression: value } of parsed.rules) {
    if (rules.has(name)) {
      throw new Error(`Duplicate PEG.js production ${name}`);
    }
    rules.set(name, {
      kind: 'normal',
      expression: expression(value, name, actions),
      sourceNames: [{ source: 'pegjs', name }],
    });
  }
  const grammar = new Grammar(parsed.rules[0].name, rules, 'peg', {
    matching: 'peg',
  });
  return {
    links: renderGrammarLinks(grammar),
    diagnostics: { actions },
    lowering: {
      approximations: [
        'Links matches Unicode scalars where PEG.js uses UTF-16 code units.',
      ],
      unsupported: actions.length
        ? [`${actions.length} JavaScript code regions remain in the artifact.`]
        : [],
    },
  };
}
