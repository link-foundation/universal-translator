// Query clauses retain ordinary expressions and a scoped range variable.
import { name, node, text, walk, rewrite } from '../meta/tree.js';
import { mapProjection } from '../meta/map-selections.js';
import { rewriteFree } from '../meta/queries.js';

export const query = (source, variable, projection, condition, eager = true) =>
  node('Query', {
    source,
    variable,
    projection,
    condition: condition ?? node('Boolean', { value: true }),
    eager,
  });

// A row member is represented by an indexed record field.
function rowMembers(expression, variable) {
  return rewriteFree(expression, variable, (current) => {
    const prefix = `${variable}.`;
    return current.kind === 'Name' && current.name.startsWith(prefix)
      ? node('Index', {
          array: name(variable),
          index: text(current.name.slice(prefix.length)),
        })
      : current;
  });
}

const memberCall = (expression) => {
  if (expression.kind !== 'Call') {
    return undefined;
  }
  const { callee, arguments: args } = expression;
  const dot = callee.lastIndexOf('.');
  return dot < 0
    ? undefined
    : {
        method: callee.slice(dot + 1),
        source: dot === 0 ? args[0] : name(callee.slice(0, dot)),
        arguments: dot === 0 ? args.slice(1) : args,
      };
};

function pure(expression) {
  let result = true;
  walk(expression, (current) => {
    if (
      ![
        'Number',
        'Text',
        'Boolean',
        'Name',
        'Index',
        'Binary',
        'Unary',
        'ArrayLiteral',
        'Null',
        'SqlBinary',
        'SqlUnary',
        'SqlTruth',
        'SqlBetween',
        'SqlIn',
      ].includes(current.kind)
    ) {
      result = false;
    }
  });
  return result;
}

// Verified value-library calls become pure operations after understanding.
export function mergePureQueries(program) {
  return rewrite(program, (current) => {
    const inner = current.source;
    if (
      current.kind !== 'Query' ||
      inner?.kind !== 'Query' ||
      !inner.eager ||
      !current.eager ||
      current.condition.kind !== 'Boolean' ||
      !current.condition.value ||
      inner.projection.kind !== 'Name' ||
      inner.projection.name !== inner.variable ||
      !pure(inner.condition) ||
      !pure(current.projection)
    ) {
      return current;
    }
    return {
      ...current,
      source: inner.source,
      variable: inner.variable,
      condition: inner.condition,
      projection: rewriteFree(current.projection, current.variable, (part) =>
        part.kind === 'Name' && part.name === current.variable
          ? name(inner.variable)
          : part
      ),
    };
  });
}

function queryCall(expression) {
  const call = memberCall(expression);
  if (!call) {
    return expression;
  }
  call.source = queryCall(call.source);
  if (
    ['ToArray', 'AsEnumerable'].includes(call.method) &&
    !call.arguments.length &&
    call.source.kind === 'Query'
  ) {
    return { ...call.source, eager: call.method === 'ToArray' };
  }
  const [lambda] = call.arguments;
  if (
    !['filter', 'map'].includes(call.method) ||
    call.arguments.length !== 1 ||
    lambda.kind !== 'Lambda' ||
    lambda.parameters.length !== 1
  ) {
    return expression;
  }
  const [variable] = lambda.parameters;
  const body = rowMembers(lambda.body, variable);
  if (call.method === 'filter') {
    return query(call.source, variable, name(variable), body);
  }
  if (
    call.source.kind !== 'Query' ||
    call.source.projection.kind !== 'Name' ||
    call.source.projection.name !== call.source.variable ||
    !pure(call.source.condition) ||
    !pure(body)
  ) {
    return query(call.source, variable, body);
  }
  const projection = rewriteFree(body, variable, (current) =>
    current.kind === 'Name' && current.name === variable
      ? name(call.source.variable)
      : current
  );
  return { ...call.source, projection };
}

function comprehension(parser, closing, eager) {
  const projection = parser.expression();
  parser.expect('for');
  const variable = parser.expectName();
  parser.expect('in');
  const source = parser.expression(true);
  const condition = parser.accept('if') ? parser.expression() : undefined;
  parser.expect(closing);
  return query(
    source,
    variable,
    rowMembers(projection, variable),
    condition && rowMembers(condition, variable),
    eager
  );
}

function containsFor(parser, closing) {
  let depth = 0;
  for (let offset = 1; ; offset++) {
    const token = parser.peek(offset);
    if (token.type === 'end' || (!depth && parser.is(closing, offset))) {
      return false;
    }
    if (!depth && parser.is('for', offset)) {
      return true;
    }
    if (token.type !== 'symbol') {
      continue;
    }
    if (['(', '[', '{'].includes(token.value)) {
      depth++;
    } else if ([')', ']', '}'].includes(token.value)) {
      depth--;
    }
  }
}

function linqProjection(parser) {
  if (
    ['new', 'object', '[', ']', '{'].every((token, i) => parser.is(token, i))
  ) {
    parser.position += 5;
    return node('ArrayLiteral', { elements: parser.elementList('}') });
  }
  return parser.expression();
}

function collectionMap(parser) {
  const { id } = parser.syntax;
  if (
    !['ruby', 'kotlin', 'swift'].includes(id) ||
    parser.peek().type !== 'name'
  ) {
    return undefined;
  }
  const lazy = id === 'kotlin' ? ['.', 'asSequence', '(', ')'] : ['.', 'lazy'];
  const matches = (tokens) =>
    tokens.every((token, i) => parser.is(token, i + 1));
  const eager = !matches(lazy);
  const prefix = [...(eager ? [] : lazy), '.', 'map', '{'];
  if (!matches(prefix)) {
    return undefined;
  }
  const source = name(parser.expectName());
  parser.position += prefix.length;
  if (id === 'ruby') {
    parser.expect('|');
  }
  const variable = parser.expectName();
  parser.expect({ ruby: '|', kotlin: '->', swift: 'in' }[id]);
  const projection = parser.expression();
  parser.expect('}');
  if (!mapProjection(projection, variable, id)) {
    throw new Error('Expected a direct collection projection');
  }
  return query(source, variable, projection, undefined, eager);
}

export const withQueryParser = (Base) =>
  class QueryParser extends Base {
    // A single generator argument shares its parentheses with the call.
    // The comprehension must consume the closing delimiter itself.
    callArguments() {
      if (this.syntax.id === 'python' && containsFor(this, ')')) {
        this.expect('(');
        return [comprehension(this, ')', false)];
      }
      return super.callArguments();
    }

    primary() {
      const mapped = collectionMap(this);
      if (mapped) {
        return mapped;
      }
      if (this.syntax.id === 'csharp' && this.is('from') && this.is('in', 2)) {
        this.next();
        const variable = this.expectName();
        this.expect('in');
        const source = this.expression();
        const condition = this.accept('where') ? this.expression() : undefined;
        this.expect('select');
        const projection = linqProjection(this);
        return query(
          source,
          variable,
          rowMembers(projection, variable),
          condition && rowMembers(condition, variable),
          false
        );
      }
      if (
        this.syntax.id === 'python' &&
        this.is('(') &&
        containsFor(this, ')')
      ) {
        this.next();
        return comprehension(this, ')', false);
      }
      return super.primary();
    }

    bracketPrimary() {
      if (this.syntax.id !== 'python' || !containsFor(this, ']')) {
        return super.bracketPrimary();
      }
      this.next();
      return comprehension(this, ']', true);
    }

    postfix() {
      // Rust map/filter may be lazy iterators or methods on other types.
      const value = super.postfix();
      return this.syntax.id === 'rust' ? value : queryCall(value);
    }
  };
