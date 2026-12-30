// The proof libraries expose scalar access but no radix conversion. Build
// ordinary recipe procedures so each emitter handles its own types and loops.
const num = (n) => ['number', String(n)];
const text = (s) => ['text', s];
const variable = (i) => ['name', `var${i}`];
const op = (key, left, right) => [key, { left, right }];
const call = (key, ...args) => [
  'call',
  { callee: ['name', key], arguments: ['items', args] },
];
const at = (s, i) => call('scalar-at', s, i);
const declare = (name, value) => ['declare', { name, value }];
const set = (name, value) => ['assign', { name, value }];
const ret = (value) => ['return-value', { value }];
const branch = (condition) => ['if', { condition }];
const loop = (condition) => ['while', { condition }];
const eq = (a, b) => op('equal', a, b);
const add = (a, b) => op('add', a, b);
const digits = '0123456789abcdefghijklmnopqrstuvwxyz';
const limit = num(Number.MAX_SAFE_INTEGER);
const invalid = (base) =>
  op('or', op('less', base, num(2)), op('greater', base, num(36)));
function format(value, base) {
  const n = variable(2),
    result = variable(3),
    digit = variable(4);
  return [
    [1, ...branch(invalid(base))],
    [2, ...ret(text(''))],
    [
      1,
      ...branch(
        op(
          'or',
          op('greater', value, limit),
          op('less', value, num(Number.MIN_SAFE_INTEGER))
        )
      ),
    ],
    [2, ...ret(text(''))],
    [1, ...branch(eq(value, num(0)))],
    [2, ...ret(text('0'))],
    [1, ...declare(n, value)],
    [1, ...branch(op('less', value, num(0)))],
    [2, ...set(n, op('subtract', num(0), value))],
    [1, ...declare(result, text(''))],
    [1, ...loop(op('greater', n, num(0)))],
    [2, ...declare(digit, op('remainder', n, base))],
    [2, ...set(result, add(at(text(digits), digit), result))],
    [2, ...set(n, op('integer-divide', n, base))],
    [1, ...branch(op('less', value, num(0)))],
    [2, ...ret(add(text('-'), result))],
    [1, ...ret(result)],
  ];
}
function parse(s, radix) {
  const [base, i, n, sign, result, ch, digit, prefix] = Array.from(
    { length: 8 },
    (_, j) => variable(j + 2)
  );
  const zero = num(0),
    one = num(1);
  const either = (value, a, b) =>
    op('or', eq(value, text(a)), eq(value, text(b)));
  return [
    [1, ...declare(base, radix)],
    [1, ...declare(i, zero)],
    [1, ...declare(n, call('scalar-length', s))],
    [1, ...branch(eq(n, zero))],
    [2, ...ret(zero)],
    [1, ...declare(sign, one)],
    [1, ...branch(eq(at(s, zero), text('-')))],
    [2, ...set(sign, num(-1))],
    [1, ...branch(either(at(s, zero), '-', '+'))],
    [2, ...set(i, one)],
    [1, ...branch(eq(base, zero))],
    [2, ...set(base, num(10))],
    [2, ...branch(op('less', add(i, one), n))],
    [3, ...branch(eq(at(s, i), text('0')))],
    [4, ...declare(prefix, at(s, add(i, one)))],
    ...[
      ['x', 16],
      ['b', 2],
      ['o', 8],
    ].flatMap(([symbol, b]) => [
      [4, ...branch(either(prefix, symbol, symbol.toUpperCase()))],
      [5, ...set(base, num(b))],
      [5, ...set(i, add(i, num(2)))],
    ]),
    [1, ...branch(invalid(base))],
    [2, ...ret(zero)],
    [1, ...declare(result, zero)],
    [1, ...loop(op('less', i, n))],
    [2, ...declare(ch, at(s, i))],
    [2, ...declare(digit, zero)],
    [2, ...loop(op('less', digit, base))],
    [
      3,
      ...branch(
        op(
          'or',
          eq(ch, at(text(digits), digit)),
          eq(ch, at(text(digits.toUpperCase()), digit))
        )
      ),
    ],
    [4, 'break-loop', {}],
    [3, ...set(digit, add(digit, one))],
    [2, ...branch(eq(digit, base))],
    [3, ...ret(zero)],
    [
      2,
      ...branch(
        op(
          'greater',
          result,
          op('integer-divide', op('subtract', limit, digit), base)
        )
      ),
    ],
    [3, ...ret(zero)],
    [2, ...set(result, add(op('multiply', result, base), digit))],
    [2, ...set(i, add(i, one))],
    [1, ...branch(eq(result, zero))],
    [2, ...ret(zero)],
    [1, ...ret(op('multiply', result, sign))],
  ];
}
// A forwarded parse can run in a single scalar-input SQL loop. Keep the
// original procedure name, with a private frame for the parser locals.
export function expandRadixParser(rows) {
  const [header, binding, result, next] = rows;
  if (
    header?.[1] !== 'function' ||
    binding?.[1] !== 'declare' ||
    next?.[0] !== 0
  ) {
    return rows;
  }
  const { name, parameters } = header[2];
  const params = parameters[1];
  const local = binding[2].name;
  const expected = [
    [1, ...declare(local, call('parse-integer-radix', ...params))],
    [1, ...ret(local)],
  ];
  if (
    params.length !== 2 ||
    params[0][1] === params[1][1] ||
    JSON.stringify([binding, result]) !== JSON.stringify(expected)
  ) {
    return rows;
  }
  const inputs = [variable(0), variable(1)];
  return [
    [0, 'function', { name, parameters: ['params', inputs] }],
    ...parse(...inputs),
    ...rows.slice(3),
  ];
}
const conversions = new Map([
  ['parse-integer-radix', parse],
  ['format-integer-radix', format],
]);
export function proofRadix(rows) {
  let next = 0;
  const needed = new Map();
  function scan(term) {
    if (!term || typeof term !== 'object') {
      return;
    }
    if (term[0] === 'name' && /^var\d+$/u.test(term[1])) {
      next = Math.max(next, Number(term[1].slice(3)) + 1);
    }
    if (term[0] === 'call' && conversions.has(term[1].callee[1])) {
      needed.set(term[1].callee[1], null);
    }
    Object.values(term).forEach(scan);
  }
  scan(rows);
  if (!needed.size) {
    return rows;
  }
  const helpers = [];
  for (const key of needed.keys()) {
    const name = variable(next++);
    needed.set(key, name);
    const params = [variable(0), variable(1)];
    helpers.push(
      [0, 'function', { name, parameters: ['params', params] }],
      ...conversions.get(key)(...params)
    );
  }
  function rewrite(term) {
    if (!term || typeof term !== 'object') {
      return;
    }
    if (term[0] === 'call' && needed.has(term[1].callee[1])) {
      term[1].callee = needed.get(term[1].callee[1]);
    }
    Object.values(term).forEach(rewrite);
  }
  const program = globalThis.structuredClone(rows);
  rewrite(program);
  return [...helpers, ...program];
}
