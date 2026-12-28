// Compile a closed sequence of calls to ordered integer bindings. The
// compiler tracks identities and environments, SQLite evaluates every
// arithmetic operation. There are no runtime choices of callable or class.
import { booleanCalls } from './sqlite-boolean-calls.js';
import { block, name, node, number, walk } from './tree.js';

function requireKnown(value) {
  if (!value) {
    throw new RangeError('Expected static SQLite binding');
  }
  return value;
}
function indexed(nodes) {
  const table = new Map(nodes.map((n) => [n.name, n]));
  requireKnown(table.size === nodes.length);
  return table;
}
function bind(keys, args, scope = new Map()) {
  requireKnown(
    keys.length === args.length && new Set(keys).size === keys.length
  );
  keys.forEach((id, i) => scope.set(id, args[i]));
  return scope;
}
function scalar(value) {
  requireKnown(['Name', 'Number'].includes(value?.kind));
  return value;
}
class Specialization {
  constructor(program) {
    this.classes = indexed(program.definitions ?? []);
    this.functions = indexed(program.functions);
    this.output = [];
    this.budget = 256;
    this.count = 0;
    this.prints = false;
  }
  slot() {
    requireKnown(this.count < 32);
    return `utslot${this.count++}`;
  }
  column(value) {
    const key = this.slot();
    this.output.push(
      node('Declaration', { name: key, type: 'integer', mutable: true, value })
    );
    return name(key);
  }
  construct(id, args) {
    const def = requireKnown(this.classes.get(id));
    requireKnown(def.kind === 'ClassDefinition');
    const params = bind(def.parameters, args.map(scalar));
    const fields = new Map();
    for (const field of def.fields) {
      requireKnown(!fields.has(field.name));
      fields.set(
        field.name,
        this.column(requireKnown(params.get(field.parameter)))
      );
    }
    return { fields, methods: indexed(def.methods) };
  }
  call(expr, scope, depth) {
    const get = (v) => this.expression(v, scope, depth + 1);
    let fn;
    let self;
    if (expr.kind === 'Call') {
      fn = this.functions.get(expr.callee);
    }
    if (expr.kind === 'MethodCall') {
      self = get(expr.object);
      fn = self?.methods?.get(expr.property);
    }
    if (expr.kind === 'Invoke') {
      fn = get(expr.target);
    }
    const args = expr.arguments.map((v) => requireKnown(get(v)));
    if (expr.kind === 'ObjectConstruction') {
      return this.construct(expr.className, args);
    }
    requireKnown(fn);
    if (fn.lambda) {
      const local = bind(fn.lambda.parameters, args, new Map(fn.scope));
      return this.expression(fn.lambda.body, local, depth + 1);
    }
    requireKnown(['Function', 'InstanceMethod'].includes(fn.kind));
    const local = bind(
      fn.parameters.map((p) => p.name),
      args
    );
    return this.statements(fn.body, local, depth + 1, self);
  }
  expression(expr, scope, depth, self) {
    requireKnown(depth <= 16 && --this.budget >= 0);
    const get = (v) => this.expression(v, scope, depth + 1, self);
    switch (expr.kind) {
      case 'Number':
        requireKnown(
          expr.type !== 'real' &&
            Number.isSafeInteger(expr.value) &&
            !Object.is(expr.value, -0)
        );
        return expr;
      case 'Name':
        return requireKnown(scope.get(expr.name));
      case 'FunctionReference':
        return requireKnown(this.functions.get(expr.name));
      case 'Lambda':
        return { lambda: expr, scope: new Map(scope) };
      case 'ObjectFieldRead':
        requireKnown(expr.object.kind === 'ObjectSelf');
        // Snapshot the field before a subsequent call mutates the receiver.
        return this.column(
          node('Binary', {
            operator: 'add',
            left: requireKnown(self?.fields.get(expr.property)),
            right: number(0),
          })
        );
      case 'ArrayLiteral':
        requireKnown(expr.elements.length <= 16);
        return expr.elements.map((v) => scalar(get(v)));
      case 'Index': {
        const array = get(expr.array);
        const index = get(expr.index);
        requireKnown(
          Array.isArray(array) &&
            index?.kind === 'Number' &&
            index.value >= 0 &&
            index.value < array.length
        );
        return array[index.value];
      }
      case 'Binary': {
        requireKnown(['multiply', 'add', 'subtract'].includes(expr.operator));
        const left = scalar(get(expr.left));
        const right = scalar(get(expr.right));
        return this.column(
          node('Binary', { operator: expr.operator, left, right })
        );
      }
      default:
        requireKnown(
          ['Call', 'Invoke', 'MethodCall', 'ObjectConstruction'].includes(
            expr.kind
          )
        );
        return this.call(expr, scope, depth);
    }
  }
  statements(body, scope, depth, self) {
    requireKnown(depth <= 16);
    for (const item of body.statements) {
      requireKnown(--this.budget >= 0);
      const get = (v) => this.expression(v, scope, depth + 1, self);
      switch (item.kind) {
        case 'Declaration':
          requireKnown(!scope.has(item.name));
          scope.set(item.name, requireKnown(get(item.value)));
          break;
        case 'ObjectFieldWrite': {
          requireKnown(item.object.kind === 'ObjectSelf');
          const key = requireKnown(self?.fields.get(item.property));
          const value = scalar(get(item.value));
          this.output.push(
            node('Assignment', { name: key.name, operator: '=', value })
          );
          break;
        }
        case 'CountingLoop': {
          // Bind the callback once and leave the iteration to SQLite.
          requireKnown(!item.step);
          const start = scalar(get(item.start));
          const end = scalar(get(item.end));
          const variable = this.slot();
          const local = new Map(scope).set(item.variable, name(variable));
          const offset = this.output.length;
          requireKnown(!this.statements(item.body, local, depth + 1, self));
          const body = block(this.output.splice(offset));
          this.output.push(
            node('CountingLoop', { variable, start, end, body })
          );
          break;
        }
        case 'ForEach': {
          const values = get(item.array);
          requireKnown(Array.isArray(values));
          for (const value of values) {
            const local = new Map(scope).set(item.variable, value);
            requireKnown(!this.statements(item.body, local, depth + 1, self));
          }
          break;
        }
        case 'Evaluate':
          get(item.expression);
          break;
        case 'Print':
          requireKnown(item.newline);
          this.prints = true;
          this.output.push(
            node('Print', {
              value:
                item.value.kind === 'Text'
                  ? item.value
                  : scalar(get(item.value)),
              newline: true,
            })
          );
          break;
        case 'Return':
          requireKnown(item === body.statements.at(-1));
          return requireKnown(get(item.value));
        default:
          requireKnown(['Blank', 'Comment'].includes(item.kind));
      }
    }
  }
}
export function specializeCalls(program) {
  if (
    !program.main?.statements ||
    program.imports?.length ||
    program.main.parameters?.length ||
    program.mainParameters?.length
  ) {
    return;
  }
  let needed = false;
  walk(program, (part) => {
    if (
      ['ObjectConstruction', 'Lambda', 'FunctionReference'].includes(part.kind)
    ) {
      needed = true;
    }
  });
  if (!needed) {
    return booleanCalls(program);
  }
  try {
    const compiler = new Specialization(program);
    requireKnown(!compiler.statements(program.main, new Map(), 0));
    requireKnown(compiler.count && compiler.prints);
    return {
      ...program,
      definitions: [],
      functions: [],
      main: { ...program.main, statements: compiler.output },
    };
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
  }
}
