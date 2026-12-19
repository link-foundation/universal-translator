import { Parser } from 'links-notation';
import {
  Grammar,
  GrammarBuilder,
} from '../../../vendor/meta-language-grammar/src/grammar.js';
import { Link } from '../../../vendor/meta-language-grammar/src/primitives.js';
import { LinkCliSubstitution } from '../../../vendor/meta-language-grammar/src/substitution.js';
import { references } from '../meta/links.js';

function commands(document) {
  const roots = new Parser({ comments: false }).parse(document, {
    syntax: false,
  });
  const [root] = roots;
  if (
    roots.length !== 1 ||
    root.id !== 'grammar-substitutions' ||
    !root.values.length
  ) {
    throw new Error('Expected one nonempty grammar-substitutions document');
  }
  return root.values.map(({ id, values }) => {
    if (id !== null) {
      throw new Error('Expected a grammar substitution command');
    }
    return references(values);
  });
}

function editsFor(group, document, ids) {
  const resolve = (source, name) => {
    const key = `${source}:${name}`;
    const canonical = group.identities[key];
    if (
      source.includes(':') ||
      !ids.has(canonical) ||
      group.grammar.rule(canonical).parameters?.length
    ) {
      throw new Error(
        `Expected a parameterless rule in this grammar group: ${key}`
      );
    }
    return ids.get(canonical);
  };
  const edits = new Map();
  let start;
  for (const command of commands(document)) {
    const [operation, source, name, other, target] = command;
    if (operation === 'start' && command.length === 3 && start === undefined) {
      start = resolve(source, name);
      continue;
    }
    if (!['extend', 'replace'].includes(operation) || command.length !== 5) {
      throw new Error('Expected one start or a grammar extend/replace command');
    }
    const left = resolve(source, name);
    const right = resolve(other, target);
    if (edits.has(left)) {
      throw new Error(`Duplicate substitution for ${source}:${name}`);
    }
    // Only redirects must be acyclic. Grammar recursion remains legal.
    for (let next = right; next !== undefined; next = edits.get(next)?.right) {
      if (next === left) {
        throw new Error('Cyclic grammar substitution');
      }
    }
    edits.set(left, { right, extend: operation === 'extend' });
  }
  return { start, edits };
}

function aliasesFor(group) {
  const aliases = new Map();
  for (const key of Object.keys(group.identities).sort()) {
    const rule = group.identities[key];
    const split = key.indexOf(':');
    if (!aliases.has(rule)) {
      aliases.set(rule, []);
    }
    aliases
      .get(rule)
      .push({ source: key.slice(0, split), name: key.slice(split + 1) });
  }
  return aliases;
}

// Each link binds a canonical rule to a list of alternatives. A reference
// back to the owner denotes its original expression, never a recursive call.
export function composeGrammar(group, document) {
  if (
    group.alternatives.some(({ reason }) => reason === 'declaration-conflict')
  ) {
    throw new Error(
      'Resolve conflicting grammar declarations before substitution'
    );
  }
  const { grammar } = group;
  const names = grammar.ruleNames();
  const ids = new Map(names.map((name, index) => [name, index + 1]));
  const { start, edits } = editsFor(group, document, ids);
  const bindings = new Map();
  const network = { links: () => bindings.values() };
  for (const [left, { right, extend }] of edits) {
    const before = [left, left];
    bindings.set(left, new Link(left, before));
    const change = new LinkCliSubstitution(
      [{ references: before }],
      [{ references: extend ? [...before, right] : [left, right] }]
    );
    change.apply(network);
  }
  const aliases = aliasesFor(group);
  const rules = names.map((name) => {
    const rule = grammar.rule(name);
    const id = ids.get(name);
    const items = bindings
      .get(id)
      ?.references()
      .slice(1)
      .map((reference) =>
        reference.asU64() === id
          ? rule.expression
          : GrammarBuilder.ref(names[reference.asU64() - 1])
      );
    const expression =
      items?.length === 2
        ? { kind: 'choice', ordered: true, items }
        : (items?.[0] ?? rule.expression);
    const sourceNames = [...(rule.sourceNames ?? [])];
    for (const alias of aliases.get(name) ?? []) {
      if (
        !sourceNames.some(
          (existing) =>
            existing.source === alias.source && existing.name === alias.name
        )
      ) {
        sourceNames.push(alias);
      }
    }
    return [name, { ...rule, expression, sourceNames }];
  });
  const result = new Grammar(
    start === undefined ? grammar.start : names[start - 1],
    rules,
    grammar.sourceFormat,
    grammar.declarations
  );
  result.kinds = grammar.kinds;
  return result;
}
