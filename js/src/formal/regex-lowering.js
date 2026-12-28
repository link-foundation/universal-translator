// A stateless pattern can be specialized to a boolean function. The same
// scalar operations lower to native text helpers and machine host calls.
import { block, node, walk } from '../meta/tree.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';
import { parseRegexPattern } from '../meta/regex-pattern.js';
import { checkRegexCalls } from './regex-operations.js';

const integer = (value) => node('Number', { value, type: 'integer' });
const variable = (name, type = 'integer') => node('Name', { name, type });
const binary = (operator, left, right, type = 'boolean') =>
  node('Binary', { operator, left, right, type });
const declare = (name, value, mutable = false) =>
  node('Declaration', { name, type: value.type, value, mutable });
const assign = (name, value) =>
  node('Assignment', { name, operator: '=', value });

function compare(operator, code) {
  const limit = node('Text', {
    value: String.fromCharCode(code),
    type: 'text',
  });
  const order = node('TextCompare', {
    arguments: [variable('symbol', 'text'), limit],
    type: 'integer',
  });
  return binary(operator, order, integer(0));
}

function matchesAtom(ranges) {
  return ranges
    .map(([lo, hi]) =>
      lo === hi
        ? compare('equal', lo)
        : binary(
            'and',
            compare('greaterOrEqual', lo),
            compare('lessOrEqual', hi)
          )
    )
    .reduce((a, b) => binary('or', a, b));
}

function resultOf({ start, end, min, max }) {
  const length = variable(!start && !end ? 'longest' : 'run');
  const enough = binary('greaterOrEqual', length, integer(min));
  if (!start || !end) {
    return enough;
  }
  const full = binary(
    'and',
    enough,
    binary('equal', variable('run'), variable('size'))
  );
  return max === null
    ? full
    : binary(
        'and',
        full,
        binary('lessOrEqual', variable('size'), integer(max))
      );
}

// A prefix match stops growing at the first gap. Otherwise run measures
// the matching suffix, and an unanchored test needs the longest such run.
function matcher(name, pattern) {
  const subject = variable('subject', 'text');
  const size = node('TextLength', { arguments: [subject], type: 'integer' });
  const symbol = node('TextItem', {
    arguments: [subject, variable('cursor')],
    type: 'text',
  });
  const statements = [declare('size', size), declare('run', integer(0), true)];
  const prefix = pattern.start && !pattern.end;
  const matches = matchesAtom(pattern.ranges);
  const condition = prefix
    ? binary(
        'and',
        matches,
        binary('equal', variable('run'), variable('cursor'))
      )
    : matches;
  const update = node('If', {
    condition,
    then: block([
      assign('run', binary('add', variable('run'), integer(1), 'integer')),
    ]),
    ...(!prefix && { otherwise: block([assign('run', integer(0))]) }),
  });
  const body = [declare('symbol', symbol), update];
  if (!pattern.start && !pattern.end) {
    statements.push(declare('longest', integer(0), true));
    body.push(
      node('If', {
        condition: binary('greater', variable('run'), variable('longest')),
        then: block([assign('longest', variable('run'))]),
      })
    );
  }
  statements.push(
    node('CountingLoop', {
      variable: 'cursor',
      start: integer(0),
      end: variable('size'),
      body: block(body),
    })
  );
  statements.push(node('Return', { value: resultOf(pattern) }));
  return node('Function', {
    name,
    parameters: [{ name: 'subject', type: 'text' }],
    returnType: 'boolean',
    body: block(statements),
    comments: [],
  });
}

const normalized = (word) => word.replaceAll('_', '').toLowerCase();

function collectBindings(program) {
  const names = new Set();
  const assigned = new Set();
  walk(program, (item) => {
    if (item.kind === 'Assignment' && item.value?.kind === 'RegexLiteral') {
      assigned.add(item.name);
    }
    for (const word of [item.name, item.callee, item.variable]) {
      if (typeof word === 'string') {
        names.add(normalized(word));
      }
    }
    if (item.kind === 'Function') {
      for (const p of item.parameters) {
        names.add(normalized(p.name));
      }
    }
  });
  return { names, assigned };
}

// Keep a mutable binding as an integer at runtime. A single dispatch function
// selects its current predicate and evaluates the caller's subject only once.
function dispatcher(name, choices) {
  const statements = [];
  for (const [callee, index] of choices) {
    const value = node('Call', {
      callee,
      arguments: [variable('subject', 'text')],
      type: 'boolean',
    });
    statements.push(
      node('If', {
        condition: binary('equal', variable('choice'), integer(index)),
        then: block([node('Return', { value })]),
      })
    );
  }
  statements.push(
    node('Return', {
      value: node('Boolean', { value: false, type: 'boolean' }),
    })
  );
  return node('Function', {
    name,
    parameters: [
      { name: 'choice', type: 'integer' },
      { name: 'subject', type: 'text' },
    ],
    returnType: 'boolean',
    body: block(statements),
    comments: [],
  });
}

function specialize(program) {
  const { names, assigned } = collectBindings(program);
  const predicates = new Map();
  const choices = new Map();
  function uniqueName(base) {
    let name = base;
    while (names.has(normalized(name))) {
      name += 'X';
    }
    names.add(normalized(name));
    return name;
  }
  const dispatch = uniqueName('regexSelect');
  const standalone =
    !program.functions.length && program.main.statements.length === 1;
  let serial = 0;
  function predicate(literal, declared) {
    if (!predicates.has(literal.value)) {
      let id = standalone && declared;
      while (!id || (!standalone && names.has(normalized(id)))) {
        id = `regexMatch${++serial}`;
      }
      predicates.set(
        literal.value,
        inheritOrigin(matcher(id, parseRegexPattern(literal.value)), literal)
      );
    }
    return predicates.get(literal.value).name;
  }

  function statements(items, scope) {
    const kept = [];
    for (const item of items) {
      if (['Declaration', 'Assignment'].includes(item.kind)) {
        if (item.value?.kind === 'RegexLiteral') {
          const helper = predicate(item.value, item.name);
          if (assigned.has(item.name)) {
            if (!choices.has(helper)) {
              choices.set(helper, choices.size);
            }
            // Python blocks share their enclosing function's local variables.
            let choice = scope.get(item.name)?.choice ?? item.name;
            if (item.kind === 'Declaration' && scope.has(item.name)) {
              choice = uniqueName('regexChoice');
            }
            scope.set(item.name, { callee: dispatch, choice });
            const value = integer(choices.get(helper));
            const binding =
              item.kind === 'Declaration'
                ? declare(choice, value, true)
                : assign(choice, value);
            kept.push(inheritOrigin(binding, item));
          } else {
            scope.set(item.name, { callee: helper });
          }
          continue;
        }
        scope.delete(item.name);
      }
      kept.push(lower(item, scope));
    }
    return kept;
  }

  function lower(item, scope) {
    if (item.kind === 'Block') {
      return inheritOrigin(
        { ...item, statements: statements(item.statements, new Map(scope)) },
        item
      );
    }
    if (item.kind === 'RegexTest') {
      const [regex, value] = item.arguments;
      const binding =
        regex.kind === 'RegexLiteral'
          ? { callee: predicate(regex) }
          : scope.get(regex.name);
      if (!binding) {
        throw new Error('Expected a statically bound regex literal');
      }
      return inheritOrigin(
        node('Call', {
          callee: binding.callee,
          arguments: [
            ...(binding.choice ? [variable(binding.choice)] : []),
            lower(value, scope),
          ],
          type: 'boolean',
        }),
        item
      );
    }
    if (
      item.kind === 'RegexLiteral' ||
      (item.kind === 'Name' && scope.has(item.name))
    ) {
      throw new Error('Unsupported regex value outside a boolean test');
    }
    const copy = { ...item };
    for (const [key, child] of Object.entries(copy)) {
      if (Array.isArray(child)) {
        copy[key] = child.map((element) =>
          element?.kind ? lower(element, scope) : element
        );
      } else if (child?.kind) {
        copy[key] = lower(child, scope);
      }
    }
    return inheritOrigin(copy, item);
  }
  const functions = program.functions.map((fn) => lower(fn, new Map()));
  const main = lower(program.main, new Map());
  if (choices.size) {
    functions.unshift(dispatcher(dispatch, choices));
  }
  return {
    ...program,
    functions: [...predicates.values(), ...functions],
    main,
  };
}

function omitInlinedBindings(program, inlined) {
  // Identical spellings can come from distinct declarations or inline tests.
  const position = (literal) => sourceOrigin(literal)?.spans?.[0]?.[0];
  const captured = new Set();
  const referenced = new Set();
  walk(program.functions, (item) => {
    if (
      item.kind === 'RegexTest' &&
      item.arguments[0].kind === 'RegexLiteral'
    ) {
      const start = position(item.arguments[0]);
      if (start !== undefined) {
        captured.add(start);
      }
    }
  });
  // After inlining, names in functions belong to their own scopes.
  walk(program.main, (item) => {
    if (item.kind === 'Name') {
      referenced.add(item.name);
    }
  });
  const statements = program.main.statements.filter(
    (item) =>
      !(
        item.kind === 'Declaration' &&
        !item.mutable &&
        item.value?.kind === 'RegexLiteral' &&
        (inlined.has(item.name) || captured.has(position(item.value))) &&
        !referenced.has(item.name)
      )
  );
  return { ...program, main: { ...program.main, statements } };
}

export function lowerRegex(program, target) {
  if (
    ['javascript', 'typescript'].includes(target) ||
    program.kind !== 'Program'
  ) {
    return program;
  }
  let hasRegex = false;
  walk(program, (item) => {
    hasRegex ||= item.kind === 'RegexLiteral' || item.kind === 'RegexTest';
  });
  if (!hasRegex) {
    return program;
  }
  const { functions, inlined } = checkRegexCalls(program, target);
  if (target === 'sql') {
    return program;
  }
  return target === 'elixir'
    ? omitInlinedBindings({ ...program, functions }, inlined)
    : specialize(program);
}
