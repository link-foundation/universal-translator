// For a homogeneous list of nullary closures the stored value is precisely
// the argument to the factory. Execute its body at the indexed call site.
import rules from '../../../data/runtime/closure-lists.json' with { type: 'json' };
import { SyntaxError } from '../translation/source-syntax.js';
import { boundary, emit, match } from './token-pattern.js';

function reject(token) {
  throw new SyntaxError(
    'Unsupported closure list binding or escape',
    token.line
  );
}

function collect(tokens, patterns) {
  const factories = new Map();
  const lists = new Map();
  for (const [pos, token] of tokens.entries()) {
    if (token.type !== 'name' || !boundary(tokens[pos - 1])) {
      continue;
    }
    const factory = match(tokens, pos, patterns.factory);
    if (factory) {
      factories.set(factory.$factory.value, factory);
    }
    const insert = match(tokens, pos, patterns.append);
    if (insert && factories.has(insert.$factory.value)) {
      const current = lists.get(insert.$list.value);
      if (current && current.$factory.value !== insert.$factory.value) {
        reject(token);
      }
      lists.set(insert.$list.value, factories.get(insert.$factory.value));
    }
  }
  return lists;
}

// Account for every occurrence, even in unrelated scopes and before the
// declaration. Otherwise a callable could silently escape as a scalar.
function validate(tokens, counts, steps) {
  for (const [pos, token] of tokens.entries()) {
    if (token.type === 'text' && token.style && token.style !== 'plain') {
      for (const name of counts.keys()) {
        if (token.value.includes(name)) {
          reject(token);
        }
      }
    }
    if (token.type !== 'name') {
      continue;
    }
    if (steps.has(token.value) && tokens[pos + 1]?.value !== '(') {
      reject(token);
    }
    if (counts.has(token.value)) {
      const remaining = counts.get(token.value);
      if (!remaining) {
        reject(token);
      }
      counts.set(token.value, remaining - 1);
    }
  }
}

function collectUses(tokens, rule, patterns, lists) {
  const counts = new Map();
  const steps = new Set();
  for (const [name, fields] of lists) {
    const { $factory, $step, $param } = fields;
    if (new Set([name, $factory.value, $step.value, $param.value]).size !== 4) {
      reject($factory);
    }
    counts.set($factory.value, 0);
    counts.set(name, 0);
    steps.add($step.value);
  }
  const declared = new Set();
  const out = [];
  let previous = 0;
  for (let pos = 0; pos < tokens.length; pos++) {
    if (tokens[pos].type !== 'name') {
      continue;
    }
    const change = operation(tokens, pos, patterns, lists, counts, declared);
    if (!change) {
      continue;
    }
    const { key, bindings } = change;
    for (let i = previous; i < pos; i++) {
      out.push(tokens[i]);
    }
    previous = pos + patterns[key].length;
    for (const word of patterns[key]) {
      if (word === '$list' || word === '$factory') {
        const name = bindings[word].value;
        counts.set(name, counts.get(name) + 1);
      }
    }
    emit(out, rule[key][1], bindings, tokens[pos], tokens[previous - 1]);
    pos = previous - 1;
  }
  validate(tokens, counts, steps);
  return out.concat(tokens.slice(previous));
}

function operation(tokens, pos, patterns, lists, counts, declared) {
  const kinds = boundary(tokens[pos - 1])
    ? ['factory', 'empty', 'append', 'call']
    : ['call'];
  for (const key of kinds) {
    const bindings = match(tokens, pos, patterns[key]);
    if (!bindings) {
      continue;
    }
    const name = (bindings.$list ?? bindings.$factory).value;
    if (key === 'factory' ? !counts.has(name) : !lists.has(name)) {
      continue;
    }
    if (key === 'factory' || key === 'empty') {
      if (declared.has(name)) {
        reject(tokens[pos]);
      }
      declared.add(name);
    } else {
      const factory = lists.get(name).$factory;
      if (
        !declared.has(name) ||
        !declared.has(factory.value) ||
        counts.has(bindings.$arg.value) ||
        (bindings.$factory && bindings.$factory.value !== factory.value)
      ) {
        reject(tokens[pos]);
      }
      bindings.$factory = factory;
    }
    return { key, bindings };
  }
  return undefined;
}

export function lowerClosureLists(tokens, language) {
  const rule = rules[language];
  const start = rule?.factory[0].split(' ')[0];
  if (!rule || !tokens.some((t) => t.value === start)) {
    return tokens;
  }
  const patterns = Object.fromEntries(
    Object.entries(rule).map(([key, [pattern]]) => [key, pattern.split(' ')])
  );
  const lists = collect(tokens, patterns);
  return lists.size ? collectUses(tokens, rule, patterns, lists) : tokens;
}
