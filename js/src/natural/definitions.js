// Executable link definitions: literals, typed captures, sequences, choices,
// and references. A reference names a definition, including a recursive one.
// This follows meta-ontology's grammar categories/expands links. Strings are
// compatibility projections for existing profile and vocabulary APIs only.
import { tokenize } from './tokens.js';
import {
  definitionAlgebra,
  validateProduction,
} from '../meta/natural-syntax.js';

const namePattern = /^[a-z][a-zA-Z0-9-]*$/u;
const limit = 256;
const fail = (message) => {
  throw new Error(`Natural definition: ${message}`);
};

// The compatibility API accepts strings; serialize them as explicit links
// when saving rule files so new repository data cannot hide capture syntax.
function alternatives(kind, pieces, indent) {
  if (pieces.length === 1) {
    return pieces[0];
  }
  const next = `\n${indent}  `;
  return `${kind}:${next}${pieces.join(next)}`;
}

export function formatDefinition(text, quote, indent = '') {
  const pieces = [];
  let offset = 0;
  for (const match of text.matchAll(/\{([a-zA-Z][a-zA-Z0-9-]*)\}/gu)) {
    if (match.index > offset) {
      pieces.push(`literal: ${quote(text.slice(offset, match.index))}`);
    }
    pieces.push(`capture: ${match[1]}`);
    offset = match.index + match[0].length;
  }
  if (offset < text.length) {
    pieces.push(`literal: ${quote(text.slice(offset))}`);
  }
  return pieces.length
    ? alternatives('sequence', pieces, indent)
    : `literal: ${quote('')}`;
}

export function formatDefinitions(texts, quote, indent = '') {
  const values = [texts].flat();
  const child = values.length > 1 ? `${indent}  ` : indent;
  const variants = values.map((text) => formatDefinition(text, quote, child));
  return variants.length ? alternatives('choice', variants, indent) : '';
}

function leafValue(kind, values) {
  const value = values[0]?.id;
  if (
    typeof value !== 'string' ||
    !values.length ||
    (kind !== 'reference' && values.length !== 1) ||
    values[0].values.length ||
    (kind !== 'literal' && !namePattern.test(value))
  ) {
    fail(`invalid ${kind} link`);
  }
  if (kind === 'literal' && /\{[a-z][a-zA-Z0-9-]*\}/u.test(value)) {
    fail('opaque capture syntax in literal; use a capture link');
  }
  return value;
}

function referenceBindings(values, value) {
  const bindings = Object.create(null);
  for (const binding of values.slice(1)) {
    const alias = binding.values[0]?.id;
    if (
      typeof binding.id !== 'string' ||
      typeof alias !== 'string' ||
      !namePattern.test(binding.id) ||
      !namePattern.test(alias) ||
      binding.values.length !== 1 ||
      binding.values[0].values.length ||
      Object.hasOwn(bindings, binding.id)
    ) {
      fail(`invalid capture binding on ${value}`);
    }
    bindings[binding.id] = alias;
  }
  return bindings;
}

function expression(link, names, count, depth = 0) {
  if (depth > 128) {
    fail('expression depth limit exceeded');
  }
  if (++count.value > 8192) {
    fail('too many expression links');
  }
  const { id: kind, values } = link;
  if (!definitionAlgebra.has(kind)) {
    fail(`invalid ${kind} link`);
  }
  if (kind === 'sequence' || kind === 'choice') {
    if (!values.length || values.length > limit) {
      fail(`${kind} needs 1..${limit} links`);
    }
    return {
      kind,
      children: values.map((value) =>
        expression(value, names, count, depth + 1)
      ),
    };
  }
  const value = leafValue(kind, values);
  if (kind === 'reference' && !names.has(value)) {
    fail(`undefined reference ${value}`);
  }
  const bindings = referenceBindings(values, value);
  return {
    kind,
    value: kind === 'reference' ? names.get(value) : value,
    ...(Object.keys(bindings).length ? { bindings } : {}),
  };
}

// All finite derivations that do not revisit a definition. These provide
// canonical writer spellings; recursive readings are executed over the graph.
function spellings(expr, rules, seen = new Set(), budget = { steps: 0 }) {
  if (++budget.steps > 200000) {
    fail('canonical resolution step limit exceeded');
  }
  if (seen.size > 128) {
    fail('reference depth limit exceeded');
  }
  switch (expr.kind) {
    case 'literal':
      if (expr.value.length > 4096) {
        fail('canonical phrase is too long');
      }
      return [expr.value];
    case 'capture':
      return [`{${expr.value}}`];
    case 'reference': {
      if (seen.has(expr.value)) {
        return [];
      }
      return spellings(
        rules.get(expr.value),
        rules,
        new Set([...seen, expr.value]),
        budget
      ).map((text) =>
        text.replace(/\{([^}]+)\}/gu, (slot, key) =>
          expr.bindings?.[key] ? `{${expr.bindings[key]}}` : slot
        )
      );
    }
    case 'choice': {
      const result = new Set();
      for (const child of expr.children) {
        for (const text of spellings(child, rules, seen, budget)) {
          result.add(text);
          if (result.size > 64) {
            fail('too many canonical alternatives');
          }
        }
      }
      return [...result];
    }
    default:
      return sequenceSpellings(expr.children, rules, seen, budget);
  }
}

function sequenceSpellings(children, rules, seen, budget) {
  let result = [''];
  for (const child of children) {
    const next = spellings(child, rules, seen, budget);
    if (result.length * next.length > 64) {
      fail('too many canonical alternatives');
    }
    result = result.flatMap((prefix) => next.map((suffix) => prefix + suffix));
    if (result.some((text) => text.length > 4096)) {
      fail('canonical phrase is too long');
    }
  }
  return result;
}

function references(expr) {
  return expr.kind === 'reference'
    ? [expr.value]
    : (expr.children ?? []).flatMap(references);
}

function captureRoles(rules) {
  if (rules.size > 4096) {
    fail('too many inherited definitions');
  }
  const known = new Map([...rules.keys()].map((key) => [key, new Set()]));
  const collect = (expr) =>
    expr.kind === 'capture'
      ? [expr.value]
      : expr.kind === 'reference'
        ? [...known.get(expr.value)].map((key) => expr.bindings?.[key] ?? key)
        : (expr.children ?? []).flatMap(collect);
  let changed;
  let rounds = 0;
  do {
    if (++rounds > 256) {
      fail('capture resolution limit exceeded');
    }
    changed = false;
    for (const [key, expr] of rules) {
      for (const role of collect(expr)) {
        if (!known.get(key).has(role)) {
          if (known.get(key).size >= 256) {
            fail('too many capture roles');
          }
          known.get(key).add(role);
          changed = true;
        }
      }
    }
  } while (changed);
  const validate = (expr) => {
    if (expr.kind === 'reference') {
      for (const role of Object.keys(expr.bindings ?? {})) {
        if (!known.get(expr.value).has(role)) {
          fail(`undefined capture binding ${role}`);
        }
      }
    }
    for (const child of expr.children ?? []) {
      validate(child);
    }
  };
  for (const expr of rules.values()) {
    validate(expr);
  }
  return known;
}

function recursive(root, rules, path = new Set(), budget = { steps: 0 }) {
  if (++budget.steps > 200000) {
    fail('reference resolution step limit exceeded');
  }
  if (path.has(root)) {
    return true;
  }
  if (path.size > 128) {
    fail('reference depth limit exceeded');
  }
  const next = new Set([...path, root]);
  return references(rules.get(root)).some((ref) =>
    recursive(ref, rules, next, budget)
  );
}

function checkRule(entry, section, local, keys) {
  if (
    !namePattern.test(entry.id) ||
    local.has(entry.id) ||
    local.size >= limit ||
    (section === 'productions' && !keys.includes(entry.id))
  ) {
    fail(`invalid or repeated rule ${entry.id}`);
  }
  if (entry.values.length !== 1) {
    fail(`${entry.id} needs one expression`);
  }
}

export function compileDefinitions(fields, keys, inherited) {
  const rules = new Map(inherited?.rules);
  const names = new Map(inherited?.names);
  const local = new Map();
  const roots = new Map();
  const namespace = rules.size;
  for (const field of fields) {
    if (!['terms', 'productions'].includes(field.id)) {
      fail(`unknown section ${field.id}`);
    }
    for (const entry of field.values) {
      checkRule(entry, field.id, local, keys);
      const qualified = `${namespace}/${entry.id}`;
      names.set(entry.id, qualified);
      local.set(entry.id, entry.values[0]);
      if (field.id === 'productions') {
        roots.set(entry.id, qualified);
      }
    }
  }
  const count = { value: 0 };
  for (const [key, link] of local) {
    rules.set(names.get(key), expression(link, names, count));
  }
  const roles = captureRoles(rules);
  const projections = new Map();
  const budget = { steps: 0 };
  for (const key of local.keys()) {
    const root = names.get(key);
    const variants = spellings(
      { kind: 'reference', value: root },
      rules,
      new Set(),
      budget
    );
    if (!variants.length || variants.length > 64) {
      fail(`unproductive or excessive rule ${key}`);
    }
    projections.set(key, variants);
  }
  for (const [key, root] of roots) {
    validateProduction(key, projections.get(key));
    validateProduction(key, [
      [...roles.get(root)].map((role) => `{${role}}`).join(''),
    ]);
  }
  return { rules, names, roots, projections };
}

// Compile only the recursive roots to an executable token grammar. Acyclic
// graphs compile directly to their finite token productions in the catalog.
export function recursiveDefinitions(bindings, roots, language) {
  const selected = [...(roots ?? [])].filter(([, root]) =>
    recursive(root, bindings.rules)
  );
  if (!selected.length) {
    return new Map();
  }
  const rules = new Map();
  const compile = (expr) =>
    expr.kind === 'literal'
      ? { kind: 'literal', tokens: tokenize(expr.value, language) }
      : expr.children
        ? { ...expr, children: expr.children.map(compile) }
        : expr;
  for (const [id, expr] of bindings?.rules ?? []) {
    rules.set(id, compile(expr));
  }
  return new Map(
    selected.map(([key, root]) => [
      key,
      {
        root,
        rules,
        canonical: spellings(
          { kind: 'reference', value: root },
          bindings.rules
        )[0],
      },
    ])
  );
}

export function definitionTokens({ root, rules }) {
  const seen = new Set();
  const tokens = [];
  const visit = (expr) => {
    if (expr.kind === 'reference') {
      if (!seen.has(expr.value)) {
        seen.add(expr.value);
        visit(rules.get(expr.value));
      }
    } else if (expr.kind === 'literal') {
      tokens.push(...expr.tokens);
    } else {
      for (const child of expr.children ?? []) {
        visit(child);
      }
    }
  };
  visit({ kind: 'reference', value: root });
  return tokens;
}

const same = (left, right) =>
  left.type === right.type &&
  (left.type === 'word'
    ? left.folded === right.folded
    : !['text', 'number'].includes(left.type) || left.value === right.value);

// Memoized seed growth permits left and mutual recursion. Each result records
// its consumed span and flat production, so existing typed slot parsers still
// decide whether a capture is a name, expression, list, etc. Finite limits
// bound hostile grammars and make failures observable through normal errors.
export function matchDefinition({ root, rules }, tokens, start, end, accept) {
  const memo = new Map();
  const completed = new Map();
  let generation = 0;
  let steps = 0;
  let storedTokens = 0;
  let depth = 0;
  let changed;
  const descend = (operation) => {
    if (++depth > 256) {
      fail('parse depth limit exceeded');
    }
    try {
      return operation();
    } finally {
      depth -= 1;
    }
  };
  const tick = () => {
    if (++steps > 200000) {
      fail('parse step limit exceeded');
    }
  };
  const keyOf = (flat) =>
    JSON.stringify(flat.map(({ type, value }) => [type, value]));
  const matches = (id, from, to, active) => {
    tick();
    const key = `${id}:${from}:${to}`;
    if (!memo.has(key)) {
      if (memo.size >= 10000) {
        fail('parse memo limit exceeded');
      }
      memo.set(key, new Map());
    }
    const known = memo.get(key);
    if (active.has(key) || completed.get(key) === generation) {
      return [...known.values()];
    }
    if (active.size >= 128) {
      fail('parse depth limit exceeded');
    }
    for (const flat of evaluate(
      rules.get(id),
      from,
      to,
      new Set([...active, key])
    )) {
      const signature = keyOf(flat);
      if (!known.has(signature)) {
        if (known.size >= 64) {
          fail('parse alternative limit exceeded');
        }
        known.set(signature, flat);
        storedTokens += flat.length;
        if (storedTokens > 200000) {
          fail('parse storage limit exceeded');
        }
        changed = true;
      }
    }
    completed.set(key, generation);
    return [...known.values()];
  };
  const sequence = (children, index, from, to, active) =>
    descend(() => {
      tick();
      if (index === children.length) {
        return from === to ? [[]] : [];
      }
      const result = [];
      for (let split = to; split >= from; split -= 1) {
        for (const head of evaluate(children[index], from, split, active)) {
          for (const tail of sequence(children, index + 1, split, to, active)) {
            result.push([...head, ...tail]);
            if (result.length > 64) {
              fail('parse alternative limit exceeded');
            }
          }
        }
      }
      return result;
    });
  const evaluate = (expr, from, to, active) =>
    descend(() => {
      tick();
      switch (expr.kind) {
        case 'reference':
          return matches(expr.value, from, to, active).map((flat) =>
            flat.map((token) =>
              token.type === 'slot' && expr.bindings?.[token.value]
                ? { ...token, value: expr.bindings[token.value] }
                : token
            )
          );
        case 'literal':
          return to - from === expr.tokens.length &&
            expr.tokens.every((token, index) =>
              same(token, tokens[from + index])
            )
            ? [expr.tokens]
            : [];
        case 'capture':
          return from < to ? [[{ type: 'slot', value: expr.value }]] : [];
        case 'choice':
          return expr.children.flatMap((child) =>
            evaluate(child, from, to, active)
          );
        default:
          return sequence(expr.children, 0, from, to, active);
      }
    });
  do {
    generation += 1;
    changed = false;
    for (const flat of matches(root, start, end, new Set())) {
      const result = accept(flat);
      if (result !== undefined) {
        return result;
      }
    }
  } while (changed);
  return undefined;
}
