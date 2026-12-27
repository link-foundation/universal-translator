// Inline closed numeric array helpers with fresh names per invocation.
// SQLite retains the array reads, loops, conditional returns and arithmetic.
// Real inputs lie on the quarter grid. The product of two such elements
// therefore fits the sixteenth grid used by the existing fixed-point writer.
import { executable } from './sql-recurrence.js';
import { block, name, node, number, text } from './tree.js';
function check(ok) {
  if (!ok) {
    throw new RangeError('Unsupported SQLite array operation');
  }
  return ok;
}
const bin = (operator, left, right) =>
  node('Binary', { operator, left, right });
const scaled = (left) =>
  bin('realDivide', left, { ...number(16), type: 'real' });
const set = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const reusable = (value, term) =>
  ['Boolean', 'Text'].includes(value.kind) ||
  (term.kind === 'Name' && ['array', 'array<real>'].includes(value.type));
function literal(v, real) {
  check(
    v.kind === 'Number' &&
      typeof v.value === 'number' &&
      !Object.is(v.value, -0)
  );
  const n = v.value * (real ? 16 : 1);
  check(Number.isSafeInteger(n) && (!real || n % 4 === 0));
  return number(n);
}
class Compiler {
  constructor(functions) {
    this.functions = new Map(functions.map((fn) => [fn.name, fn]));
    check(this.functions.size === functions.length);
    this.id = 0;
    this.budget = 512;
    this.elements = new Set();
  }
  fresh() {
    return `utlocal${this.id++}`;
  }
  bind(out, value, array = false) {
    const key = this.fresh();
    out.push(
      node('Declaration', {
        name: key,
        type: array ? 'array' : 'integer',
        mutable: !array,
        value,
      })
    );
    return name(key);
  }
  array(v, out, get) {
    const real = v.type === 'array<real>';
    check(real || v.type === 'array');
    if (v.kind === 'NewArray') {
      check(literal(v.length, false).value === 0);
      literal(v.fill, real);
      return this.bind(out, node('ArrayLiteral', { elements: [] }), true);
    }
    check(v.kind === 'ArrayLiteral' && v.elements.length <= 64);
    // The recursive writer requires a constant initializer. Fill computed
    // positions in source order with ordinary checked SQLite updates.
    const elements = v.elements.map((n) =>
      n.kind === 'Number' || real ? literal(n, real) : number(0)
    );
    const slot = this.bind(out, node('ArrayLiteral', { elements }), true);
    const declaration = out.at(-1);
    v.elements.forEach((n, i) => {
      if (n.kind !== 'Number') {
        check(n.type === 'integer');
        declaration.elementsAssigned = true;
        out.push(
          node('IndexAssignment', {
            name: slot.name,
            index: number(i),
            value: get(n),
          })
        );
      }
    });
    return slot;
  }
  binary(v, get) {
    const left = get(v.left),
      right = get(v.right);
    check(
      ['add', 'subtract', 'equal', 'greater', 'less', 'multiply'].includes(
        v.operator
      )
    );
    check((v.left.type === 'real') === (v.right.type === 'real'));
    const product = bin(v.operator, left, right);
    if (v.operator === 'multiply' && v.type === 'real') {
      const element = (x) => x.kind === 'Index' || this.elements.has(x.name);
      check(element(left) && element(right));
      return bin('divide', product, number(16));
    }
    return product;
  }
  expr(v, scope, out, depth) {
    check(depth <= 24 && --this.budget >= 0);
    const get = (x) => this.expr(x, scope, out, depth + 1);
    switch (v.kind) {
      case 'Name':
        return check(scope.get(v.name));
      case 'Number':
        return literal(v, v.type === 'real');
      case 'Text':
        return v;
      case 'Boolean':
        return text(String(v.value));
      case 'Length':
        return node('Length', { array: get(v.array) });
      case 'Index': {
        let index = get(v.index);
        if (v.index.kind === 'Binary') {
          index = this.bind(out, index);
        }
        return node('Index', { array: get(v.array), index });
      }
      case 'Binary':
        return this.binary(v, get);
      case 'ArrayLiteral':
      case 'NewArray':
        return this.array(v, out, get);
      case 'Call': {
        const fn = check(this.functions.get(v.callee));
        check(
          fn.kind === 'Function' && fn.parameters.length === v.arguments.length
        );
        const local = new Map();
        fn.parameters.forEach((p, i) => {
          const arg = v.arguments[i];
          check(!local.has(p.name) && arg.type === p.type);
          const value = get(arg);
          local.set(
            p.name,
            p.type.startsWith('array') ? value : this.bind(out, value)
          );
        });
        return check(this.body(fn.body, local, out, depth + 1));
      }
      default:
        return check(false);
    }
  }
  branch(item, tail, scope, out, depth) {
    check(!item.otherwise);
    const condition = this.expr(item.condition, scope, out, depth + 1);
    const yes = [];
    const result = this.body(item.then, new Map(scope), yes, depth + 1);
    if (!result) {
      out.push(node('If', { condition, then: block(yes) }));
      return;
    }
    const key = this.bind(out, number(0)).name;
    yes.push(set(key, result));
    const no = [];
    no.push(
      set(key, check(this.body(block(tail), new Map(scope), no, depth + 1)))
    );
    out.push(node('If', { condition, then: block(yes), otherwise: block(no) }));
    return name(key);
  }
  loop(item, scope, out, depth, get) {
    const { kind } = item;
    check(!item.step && !scope.has(item.variable));
    const variable = this.fresh();
    const local = new Map(scope).set(item.variable, name(variable));
    const fields =
      kind === 'ForEach'
        ? { array: get(item.array) }
        : { start: get(item.start), end: get(item.end) };
    if (kind === 'ForEach') {
      this.elements.add(variable);
    }
    const items = [];
    check(!this.body(item.body, local, items, depth + 1));
    out.push(node(kind, { variable, ...fields, body: block(items) }));
  }
  body(body, scope, out, depth) {
    check(depth <= 24);
    const get = (x) => this.expr(x, scope, out, depth + 1);
    for (const [i, item] of body.statements.entries()) {
      check(--this.budget >= 0);
      const { kind, value, name: key } = item;
      if (kind === 'Declaration') {
        check(!scope.has(key));
        const term = get(value);
        const slot = reusable(value, term) ? term : this.bind(out, term);
        if (value.kind === 'Index' && !item.mutable) {
          this.elements.add(slot.name);
        }
        scope.set(key, slot);
      } else if (kind === 'Assignment') {
        const slot = check(scope.get(key));
        check(
          item.operator === '=' &&
            slot.kind === 'Name' &&
            !this.elements.has(slot.name)
        );
        out.push(set(slot.name, get(value)));
      } else if (['ForEach', 'CountingLoop'].includes(kind)) {
        this.loop(item, scope, out, depth, get);
      } else if (kind === 'If') {
        const result = this.branch(
          item,
          body.statements.slice(i + 1),
          scope,
          out,
          depth
        );
        if (result) {
          return result;
        }
      } else if (kind === 'Return') {
        check(i === body.statements.length - 1);
        return get(value);
      } else if (kind === 'Print') {
        check(item.newline);
        check(depth === 0);
        const part = (v) => (v.type === 'real' ? scaled(get(v)) : get(v));
        const output =
          value.kind === 'Interpolation'
            ? node('Interpolation', {
                parts: value.parts.map(part),
                type: 'text',
              })
            : part(value);
        out.push(node('Print', { value: output, newline: true }));
      } else {
        check(['Blank', 'Comment'].includes(kind));
      }
    }
  }
}
// A standalone real accumulator belongs to the ordered reduction writer.
// Inlining it would discard call boundaries and bypass that writer's checks
// on the update expression, exact input grid and aggregate vector size.
function orderedReduction(functions) {
  if (functions.length !== 1) {
    return false;
  }
  const [fn] = functions;
  const body = executable(fn.body?.statements) ?? [];
  const [init, loop, result] = body;
  return (
    fn.returnType === 'real' &&
    fn.parameters.length === 1 &&
    fn.parameters[0].type === 'array<real>' &&
    body.length === 3 &&
    init.kind === 'Declaration' &&
    loop.kind === 'ForEach' &&
    result.kind === 'Return' &&
    result.value?.kind === 'Name' &&
    result.value.name === init.name
  );
}
function eligible(program) {
  if (
    !program.main?.statements ||
    program.main.parameters?.length ||
    program.mainParameters?.length ||
    program.definitions?.length ||
    program.imports?.length ||
    orderedReduction(program.functions)
  ) {
    return;
  }
  const helpers = program.functions.some(
    (fn) =>
      ['array', 'array<real>'].includes(fn.returnType) ||
      fn.parameters.some((p) => p.type?.startsWith('array'))
  );
  const mixed =
    !program.functions.length &&
    program.main.statements.some(
      (s) => s.kind === 'Declaration' && s.type === 'real'
    );
  return helpers || mixed;
}
export function specializeVectors(program) {
  if (!eligible(program)) {
    return;
  }
  try {
    const compiler = new Compiler(program.functions);
    const statements = [];
    check(!compiler.body(program.main, new Map(), statements, 0));
    check(statements.some((s) => s.kind === 'Print'));
    return { ...program, functions: [], main: block(statements) };
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
  }
}
