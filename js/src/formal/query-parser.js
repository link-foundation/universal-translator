import { sigiled } from './callbacks.js';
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

function expectTokens(parser, ...tokens) {
  for (const token of tokens) {
    parser.expect(token);
  }
}

function phpName(parser) {
  if (!sigiled(parser.peek())) {
    throw new Error('Expected a PHP variable');
  }
  return parser.expectName();
}

function phpMap(parser, eager) {
  if (eager) {
    expectTokens(
      parser,
      'array_values',
      '(',
      'array_map',
      '(',
      'function',
      '('
    );
  } else {
    expectTokens(parser, '(', 'function', '(');
    if (phpName(parser) !== '_values') {
      throw new Error('Expected the generator input');
    }
    expectTokens(parser, ')', '{', 'foreach', '(');
    if (phpName(parser) !== '_values') {
      throw new Error('Expected the captured input');
    }
    parser.expect('as');
  }
  const variable = phpName(parser);
  expectTokens(parser, ')', '{', eager ? 'return' : 'yield');
  const start = parser.position;
  const projection = parser.expression();
  if (
    parser.tokens
      .slice(start, parser.position)
      .some((token) => token.type === 'name' && !sigiled(token))
  ) {
    throw new Error('Expected a PHP variable');
  }
  expectTokens(parser, ';', '}');
  if (eager) {
    parser.expect(',');
  } else {
    expectTokens(parser, '}', ')', '(');
  }
  const source = name(phpName(parser));
  parser.expect(')');
  if (eager) {
    parser.expect(')');
  }
  return query(source, variable, projection, undefined, eager);
}

function generatorMap(parser) {
  expectTokens(parser, '(', 'function', '*', '(', '_values');
  let type;
  if (parser.syntax.id === 'typescript') {
    expectTokens(parser, ':', 'typeof');
    type = parser.expectName();
  }
  expectTokens(parser, ')', '{', 'for', '(', 'const');
  const variable = parser.expectName();
  expectTokens(parser, 'of', '_values', ')', '{', 'yield');
  const projection = parser.expression();
  expectTokens(parser, ';', '}', '}', ')', '(');
  const source = parser.expectName();
  parser.expect(')');
  if (type && type !== source) {
    throw new Error('Expected the generator input type');
  }
  return query(name(source), variable, projection, undefined, false);
}

function callbackMap(parser) {
  const { id } = parser.syntax;
  const starts = (...tokens) =>
    tokens.every((token, index) => parser.is(token, index));
  let mapped;
  if (id === 'php' && !sigiled(parser.peek())) {
    if (starts('array_values', '(', 'array_map', '(', 'function', '(')) {
      mapped = phpMap(parser, true);
    } else if (
      starts('(', 'function', '(') &&
      parser.peek(3).value === '_values' &&
      parser.is('foreach', 6)
    ) {
      mapped = phpMap(parser, false);
    }
  } else if (
    ['javascript', 'typescript'].includes(id) &&
    starts('(', 'function', '*', '(', '_values')
  ) {
    mapped = generatorMap(parser);
  }
  if (
    mapped &&
    (mapped.variable === '_values' ||
      !mapProjection(mapped.projection, mapped.variable, id))
  ) {
    throw new Error('Expected a direct collection projection');
  }
  return mapped;
}

function luaProjection(parser, variable) {
  if (parser.accept('{')) {
    expectTokens(parser, 'n', '=');
    const width = parser.next();
    const elements = [];
    while (parser.accept(',')) {
      elements.push(luaProjection(parser, variable));
    }
    parser.expect('}');
    if (width.type !== 'number' || width.value !== String(elements.length)) {
      throw new Error('Expected the packed projection width');
    }
    return node('ArrayLiteral', { elements });
  }
  parser.expect(variable);
  const array = name(variable);
  if (!parser.accept('[')) {
    return array;
  }
  const index = parser.expression();
  parser.expect(']');
  return node('Index', { array, index });
}

function luaTokens(parser, syntax) {
  for (const part of syntax.split(' ')) {
    if (part === '1' || part === '0') {
      const token = parser.next();
      if (token.type !== 'number' || token.value !== part) {
        throw new Error('Invalid Lua projection index');
      }
    } else {
      parser.expect(part);
    }
  }
}

function luaMap(parser) {
  if (
    parser.syntax.id !== 'lua' ||
    !['(', 'function', '(', '_values', ')', 'local'].every((token, i) =>
      parser.is(token, i)
    )
  ) {
    return undefined;
  }
  parser.position += 6;
  const eager = parser.is('_result');
  luaTokens(
    parser,
    eager
      ? '_result = { n = # _values } ; for _index = 1 , # _values do'
      : '_index = 0 ; return function ( ) if _index < # _values then _index = _index + 1 ;'
  );
  parser.expect('local');
  const variable = parser.expectName();
  expectTokens(parser, '=', '_values', '[', '_index', ']', ';');
  if (eager) {
    expectTokens(parser, '_result', '[', '_index', ']', '=');
  } else {
    expectTokens(parser, 'return', '_index', ',');
  }
  const projection = luaProjection(parser, variable);
  if (variable.startsWith('_') || !mapProjection(projection, variable, 'lua')) {
    throw new Error('Expected a direct collection projection');
  }
  if (eager) {
    expectTokens(parser, 'end', ';', 'return', '_result');
  } else {
    expectTokens(parser, 'end', 'end');
  }
  expectTokens(parser, 'end', ')', '(');
  const source = parser.expectName();
  parser.expect(')');
  return query(name(source), variable, projection, undefined, eager);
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
      const mapped = luaMap(this) ?? callbackMap(this) ?? collectionMap(this);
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
