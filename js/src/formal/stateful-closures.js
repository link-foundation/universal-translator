// A non-escaping closure over a private vector can use explicit state.
// Keep one vector per binding. Only rewrite standalone calls so updates
// cannot cross conditionals, short circuit operators or other effects.
import rules from '../../../data/runtime/stateful-closures.json' with { type: 'json' };
import { SyntaxError } from '../translation/source-syntax.js';

function literal(word) {
  if (word === '@nl') {
    return { type: 'newline', value: '\n' };
  }
  if (word === '0') {
    return { type: 'number', value: word };
  }
  return { type: /^[a-z]/iu.test(word) ? 'name' : 'symbol', value: word };
}

const layout = new Map([
  ['@in', 'indent'],
  ['@inner', 'indent'],
  ['@out', 'dedent'],
  ['@back', 'dedent'],
]);

function match(tokens, pos, pattern) {
  const bindings = {};
  for (const word of pattern) {
    const token = tokens[pos++];
    if (!token) {
      return undefined;
    }
    if (layout.has(word)) {
      if (token.type !== layout.get(word)) {
        return undefined;
      }
      bindings[word] = token;
      continue;
    }
    if (word.startsWith('$')) {
      if (
        token.type !== 'name' &&
        !(word === '$arg' && token.type === 'number')
      ) {
        return undefined;
      }
      bindings[word] ??= token;
    }
    const expected = bindings[word] ?? literal(word);
    if (expected.type !== token.type || expected.value !== token.value) {
      return undefined;
    }
  }
  return bindings;
}

function emit(out, pattern, bindings, start, end) {
  const offset = out.length;
  for (const word of pattern.split(' ')) {
    const { type, value } = bindings[word] ?? literal(word);
    out.push({ type, value, line: start.line });
  }
  out[offset].rawSpan = start.rawSpan;
  out.at(-1).rawSpan = end.rawSpan;
}

function boundary(token) {
  return (
    !token ||
    ['newline', 'indent', 'dedent'].includes(token.type) ||
    (token.type === 'symbol' && [';', '{', '}'].includes(token.value))
  );
}

function reject(token) {
  throw new SyntaxError(
    'Unsupported stateful closure binding or escape',
    token.line
  );
}

// Count all references, including those before the declaration. An alias,
// shadow or capture must never see a vector where it expected a callable.
function validate(tokens, tracked, helpers) {
  for (const [pos, token] of tokens.entries()) {
    if (token.type === 'text' && token.style && token.style !== 'plain') {
      for (const name of tracked.keys()) {
        if (token.value.includes(name)) {
          reject(token);
        }
      }
    }
    if (token.type !== 'name') {
      continue;
    }
    const entry = tracked.get(token.value);
    if (entry && --entry.count < 0) {
      reject(token);
    }
    if (helpers.has(token.value) && tokens[pos + 1]?.value !== '(') {
      reject(token);
    }
  }
}

function register(tracked, token, step, factory) {
  if (tracked.has(token.value)) {
    reject(token);
  }
  tracked.set(token.value, { step, factory, count: 1 });
}

function operation(tokens, pos, rule, patterns, tracked, helpers) {
  const token = tokens[pos];
  const { factory, bind, read } = patterns;
  let bindings = match(tokens, pos, factory);
  let length = factory.length;
  let replacement = rule.initial;
  if (bindings) {
    const names = Object.entries(bindings)
      .filter(([key]) => key.startsWith('$'))
      .map(([, t]) => t.value);
    if (new Set(names).size !== names.length) {
      reject(token);
    }
    register(tracked, bindings.$factory, bindings.$step, true);
    helpers.add(bindings.$step.value);
    helpers.add(bindings.$seed.value);
  } else {
    if (!tracked.size) {
      return undefined;
    }
    let pattern = bind;
    bindings = match(tokens, pos, bind);
    if (!bindings && rule.read) {
      pattern = read;
      bindings = match(tokens, pos, read);
    }
    if (!bindings) {
      return undefined;
    }
    const entry = tracked.get(bindings.$callee.value);
    if (!entry) {
      return undefined;
    }
    if (rule.read && entry.factory !== (pattern === bind)) {
      reject(token);
    }
    entry.count++;
    length = pattern.length;
    if (entry.factory) {
      register(tracked, bindings.$stream, entry.step, false);
      replacement = rule.create;
    } else {
      bindings.$step = entry.step;
      replacement = rule.apply;
    }
  }

  return { length, replacement, bindings };
}

function applyRule(tokens, rule) {
  const factory = rule.factory.split(' ');
  const bind = rule.bind.split(' ');
  const read = rule.read?.split(' ') ?? bind;
  if (!tokens.some((t) => t.type === 'name' && t.value === factory[0])) {
    return tokens;
  }
  const patterns = { factory, bind, read };
  const tracked = new Map();
  const helpers = new Set();
  const out = [];
  let previous = 0;
  for (let pos = 0; pos < tokens.length; pos++) {
    const token = tokens[pos];
    if (token.type !== 'name' || !boundary(tokens[pos - 1])) {
      continue;
    }
    const change = operation(tokens, pos, rule, patterns, tracked, helpers);
    if (!change) {
      continue;
    }
    const { length, replacement, bindings } = change;
    for (let i = previous; i < pos; i++) {
      out.push(tokens[i]);
    }
    previous = pos + length;
    emit(out, replacement, bindings, token, tokens[previous - 1]);
    pos = previous - 1;
  }
  if (!previous) {
    return tokens;
  }
  validate(tokens, tracked, helpers);
  return out.concat(tokens.slice(previous));
}

export function threadState(tokens, language) {
  return (rules[language] ?? []).reduce(applyRule, tokens);
}
