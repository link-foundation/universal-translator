import { documentationProperty } from './questions.js';
import { sigiled } from './callbacks.js';
// Query clauses retain ordinary expressions and a scoped range variable.
import { name, node, text, rewrite } from '../meta/tree.js';
import { mapProjection } from '../meta/map-selections.js';
import { pureQueryExpression as pure, rewriteFree } from '../meta/queries.js';

export const query = (source, variable, projection, condition, eager = true) =>
  node('Query', {
    source,
    variable,
    projection,
    condition: condition ?? node('Boolean', { value: true }),
    eager,
  });

// A row member is represented by an indexed record field.
function rowMembers(expression, variable, reflect = true) {
  return rewriteFree(expression, variable, (current) => {
    const prefix = `${variable}.`;
    if (
      reflect &&
      current.kind === 'Name' &&
      current.name === prefix + documentationProperty
    ) {
      return node('Method', {
        receiver: name(variable),
        name: documentationProperty,
      });
    }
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

// Substituting the filter variable must not capture an unrelated outer
// reference in the map. Pure projections cannot contain nested binders.
const safeProjection = (body, variable, range) =>
  pure(body, variable === range ? undefined : range);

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
      !safeProjection(current.projection, current.variable, inner.variable)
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

function singleStatement(block, kind) {
  const statements = block?.statements;
  return block?.kind === 'Block' &&
    statements.length === 1 &&
    statements[0].kind === kind
    ? statements[0]
    : undefined;
}

function returnedElements(block) {
  const value = singleStatement(block, 'Return')?.value;
  return value?.kind === 'ArrayLiteral' ? value.elements : undefined;
}

// A singleton wrapper protects nulls and nested arrays from flattening.
function singlePassQuery(call) {
  const [lambda] = call.arguments;
  if (
    call.arguments.length !== 1 ||
    lambda.kind !== 'BlockLambda' ||
    lambda.parameterTypes ||
    lambda.returnType ||
    lambda.parameters.length !== 1
  ) {
    return undefined;
  }
  const branch = singleStatement(lambda.body, 'If');
  const selected = returnedElements(branch?.then);
  if (
    selected?.length !== 1 ||
    returnedElements(branch.otherwise)?.length !== 0
  ) {
    return undefined;
  }
  const [row] = lambda.parameters;
  return query(
    call.source,
    row,
    rowMembers(selected[0], row),
    rowMembers(branch.condition, row)
  );
}

// Older runtimes can discard empty chunks and take the sole element.
function chunkIndex(value, row, kind, key) {
  return (
    value.kind === 'Index' &&
    value.array.kind === 'Name' &&
    value.array.name === row &&
    value.index.kind === kind &&
    value.index.value === key
  );
}

function unpackChunks(result, language) {
  if (
    result.kind !== 'Query' ||
    !chunkIndex(result.condition, result.variable, 'Text', 'length') ||
    !chunkIndex(result.projection, result.variable, 'Number', 0)
  ) {
    return result;
  }
  const mapped = memberCall(result.source);
  if (mapped?.method !== 'map') {
    return result;
  }
  mapped.source = queryCall(mapped.source, language);
  return singlePassQuery(mapped) ?? result;
}

function queryCall(expression, language) {
  const call = memberCall(expression);
  if (!call) {
    return expression;
  }
  call.source = queryCall(call.source, language);
  if (
    call.method === 'flatMap' &&
    ['javascript', 'typescript'].includes(language)
  ) {
    return singlePassQuery(call) ?? expression;
  }
  if (
    ['ToArray', 'AsEnumerable'].includes(call.method) &&
    !call.arguments.length &&
    call.source.kind === 'Query'
  ) {
    return { ...call.source, eager: call.method === 'ToArray' };
  }
  const result = simpleMap(call, expression);
  return call.method === 'map' &&
    ['javascript', 'typescript'].includes(language)
    ? unpackChunks(result, language)
    : result;
}

function simpleMap(call, expression) {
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
    !safeProjection(body, variable, call.source.variable)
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

// A second filter is evaluated only for rows that passed all earlier ones.
// Python's bare 'if' here starts a clause, not a conditional expression.
function filters(parser, keyword) {
  let condition;
  while (parser.accept(keyword)) {
    const next = parser.expression(keyword === 'if');
    condition = condition
      ? node('Binary', { operator: 'and', left: condition, right: next })
      : next;
  }
  return condition;
}

function comprehension(parser, closing, eager) {
  const projection = parser.expression();
  parser.expect('for');
  const variable = parser.expectName();
  parser.expect('in');
  const source = parser.expression(true);
  const condition = filters(parser, 'if');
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

function sigiledName(parser) {
  if (!sigiled(parser.peek())) {
    throw new Error('Expected a sigiled variable');
  }
  return parser.expectName();
}

function pullMap(parser, php) {
  mapTokens(
    parser,
    php
      ? 'call_user_func ( function ( $_values ) { $_index = 0 ; return function ( ) use ( $_values , & $_index ) { if ( $_index >= count ( $_values ) ) { return array ( false ) ; }'
      : '( function ( _values ) { var _index = 0 ; return { next : function ( ) { if ( _index >= _values . length ) { _values = [ ] ; return { done : true } ; } var'
  );
  const variable = php ? sigiledName(parser) : parser.expectName();
  if (variable === '_index') {
    throw new Error('Cannot shadow the projection index');
  }
  mapTokens(
    parser,
    php
      ? '= $_values [ $_index ++ ] ; return array ( true ,'
      : '= _values [ _index ++ ] ; return { done : false , value :'
  );
  const projection = php
    ? keyedProjection(parser, variable)
    : parser.expression();
  mapTokens(parser, php ? ') ; } ; } , array_values (' : '} ; } } ; } ) (');
  const source = php ? sigiledName(parser) : parser.expectName();
  mapTokens(parser, php ? ') )' : ')');
  return query(name(source), variable, projection, undefined, false);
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
    if (sigiledName(parser) !== '_values') {
      throw new Error('Expected the generator input');
    }
    expectTokens(parser, ')', '{', 'foreach', '(');
    if (sigiledName(parser) !== '_values') {
      throw new Error('Expected the captured input');
    }
    parser.expect('as');
  }
  const variable = sigiledName(parser);
  expectTokens(parser, ')', '{', eager ? 'return' : 'yield');
  const projection = keyedProjection(parser, variable);
  expectTokens(parser, ';', '}');
  if (eager) {
    parser.expect(',');
  } else {
    expectTokens(parser, '}', ')', '(');
  }
  const source = name(sigiledName(parser));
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

function phpCallback(parser, starts) {
  if (
    starts('call_user_func', '(', 'function', '(') &&
    parser.peek(4).value === '_values' &&
    parser.peek(7).value === '_index'
  ) {
    return pullMap(parser, true);
  } else if (starts('array_values', '(', 'array_map', '(', 'function', '(')) {
    return phpMap(parser, true);
  } else if (
    starts('(', 'function', '(') &&
    parser.peek(3).value === '_values' &&
    parser.is('foreach', 6)
  ) {
    return phpMap(parser, false);
  }
  return undefined;
}

function callbackMap(parser) {
  const { id } = parser.syntax;
  const starts = (...tokens) =>
    tokens.every((token, index) => parser.is(token, index));
  let mapped;
  if (id === 'php' && !sigiled(parser.peek())) {
    mapped = phpCallback(parser, starts);
  } else if (
    id === 'javascript' &&
    starts('(', 'function', '(', '_values', ')', '{', 'var', '_index')
  ) {
    mapped = pullMap(parser, false);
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
  return directProjection(parser, variable);
}

function directProjection(parser, variable) {
  const r = parser.syntax.id === 'r';
  parser.expect(variable);
  const array = name(variable);
  if (!parser.accept('[')) {
    return array;
  }
  if (r) {
    parser.expect('[');
  }
  const index = parser.expression();
  if (r) {
    parser.expect(']');
  }
  parser.expect(']');
  return node('Index', { array, index });
}

function checkedProjection(parser, variable) {
  const projection = directProjection(parser, variable);
  if (!mapProjection(projection, variable, parser.syntax.id)) {
    throw new Error('Expected a direct collection projection');
  }
  return projection;
}

function gmlProjection(parser, variable) {
  const result = parser.expression();
  const projection =
    result.kind === 'Call' &&
    result.callee === 'struct_get' &&
    result.arguments.length === 2
      ? node('Index', {
          array: result.arguments[0],
          index: result.arguments[1],
        })
      : result;
  if (
    variable.startsWith('_') ||
    !mapProjection(projection, variable, 'gml') ||
    result.kind === 'Index'
  ) {
    throw new Error('Expected a direct GML struct projection');
  }
  return projection;
}

function gmlMap(parser) {
  if (parser.syntax.id !== 'gml') {
    return;
  }
  const eager = parser.is('array_map') && parser.is('_ut_index', 8);
  if (!eager && !(parser.is('method') && parser.is('_ut_rows', 3))) {
    return;
  }
  mapTokens(parser, eager ? 'array_map (' : 'method ( { _ut_rows :');
  const source = name(parser.expectName());
  mapTokens(
    parser,
    eager
      ? ', function ('
      : ', _ut_index : 0 } , function ( ) { if ( self . _ut_index >= array_length ( self . _ut_rows ) ) { return [ false , undefined ] ; } var'
  );
  const variable = parser.expectName();
  mapTokens(
    parser,
    eager
      ? ', _ut_index ) { return'
      : '= self . _ut_rows [ self . _ut_index ] ; self . _ut_index += 1 ; return [ true ,'
  );
  const projection = gmlProjection(parser, variable);
  mapTokens(parser, eager ? '; } )' : '] ; } )');
  return query(source, variable, projection, undefined, eager);
}

function startsRustMap(parser) {
  return (
    parser.syntax.id === 'rust' &&
    parser.is('iter', 2) &&
    parser.is('map', 6) &&
    parser.is('|', 8) &&
    (parser.is('clone', 16) || parser.is('clone', 13))
  );
}

function typedMap(parser) {
  if (startsRustMap(parser)) {
    const source = name(parser.expectName());
    mapTokens(parser, '. iter ( ) . map ( |');
    const variable = parser.expectName();
    parser.expect('|');
    const projection = checkedProjection(parser, variable);
    mapTokens(parser, '. clone ( ) )');
    const eager = parser.is('.') && parser.is('collect', 1);
    if (eager) {
      mapTokens(parser, '. collect :: < Vec < _ >> ( )');
    }
    return query(source, variable, projection, undefined, eager);
  }
  if (
    parser.syntax.id !== 'go' ||
    !parser.is('(') ||
    !parser.is('func', 1) ||
    !(parser.is('_rows', 10) || parser.is('_rows', 15))
  ) {
    return undefined;
  }
  parser.expect('(');
  const eager = parser.is('[', 3);
  mapTokens(
    parser,
    eager
      ? 'func ( ) [ ] interface { } { _rows :='
      : 'func ( ) func ( ) ( interface { } , bool ) { _rows :='
  );
  const source = name(parser.expectName());
  mapTokens(
    parser,
    eager
      ? '; _values := make ( [ ] interface { } , len ( _rows ) ) ; for _i ,'
      : '; _i := 0 ; return func ( ) ( interface { } , bool ) { if _i >= len ( _rows ) { return nil , false } ;'
  );
  const variable = parser.expectName();
  mapTokens(
    parser,
    eager
      ? ':= range _rows { _values [ _i ] ='
      : ':= _rows [ _i ] ; _i ++ ; return'
  );
  const projection = checkedProjection(parser, variable);
  mapTokens(parser, eager ? '} ; return _values } ) ( )' : ', true } } ) ( )');
  return query(source, variable, projection, undefined, eager);
}

function startsRMap(parser) {
  return (
    parser.is('(', 1) &&
    ((parser.is('lapply') && parser.is('function', 4)) ||
      (parser.is('local') && parser.is('Rows', 3)))
  );
}

function functionalMap(parser) {
  const { id } = parser.syntax;
  let source, variable, eager, projection;
  if (
    id === 'julia' &&
    parser.is('Base') &&
    parser.is('.', 1) &&
    (parser.is('map', 2) || parser.is('Generator', 2)) &&
    parser.is('->', 5)
  ) {
    eager = parser.is('map', 2);
    mapTokens(parser, eager ? 'Base . map (' : 'Base . Generator (');
    variable = parser.expectName();
    parser.expect('->');
    projection = checkedProjection(parser, variable);
    parser.expect(',');
    source = name(parser.expectName());
    parser.expect(')');
  } else if (id === 'r' && startsRMap(parser)) {
    eager = parser.is('lapply');
    mapTokens(parser, eager ? 'lapply (' : 'local ( { Rows <-');
    source = name(parser.expectName());
    mapTokens(
      parser,
      eager
        ? ', function ('
        : '; Cursor <- 0 ; function ( ) { if ( Cursor >= length ( Rows ) ) return ( list ( done = TRUE ) ) ; Cursor << - Cursor + 1 ;'
    );
    variable = parser.expectName();
    mapTokens(
      parser,
      eager ? ')' : '<- Rows [ [ Cursor ] ] ; list ( done = FALSE , value ='
    );
    projection = checkedProjection(parser, variable);
    mapTokens(parser, eager ? ')' : ') } } )');
  } else {
    return undefined;
  }
  return query(source, variable, projection, undefined, eager);
}

function mapTokens(parser, syntax) {
  for (const part of syntax.split(' ')) {
    if (part.startsWith('$')) {
      if (sigiledName(parser) !== part.slice(1)) {
        throw new Error('Expected the bound iterator variable');
      }
    } else if (part === '1' || part === '0') {
      const token = parser.next();
      if (token.type !== 'number' || token.value !== part) {
        throw new Error('Invalid projection index');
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
  mapTokens(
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

function projectionList(parser) {
  const { id } = parser.syntax;
  if (id !== 'scala' && parser.accept('[')) {
    return ']';
  }
  if (id !== 'perl' && parser.accept(id === 'php' ? 'array' : 'List')) {
    parser.expect('(');
    return ')';
  }
  return undefined;
}

function keyedProjection(parser, variable) {
  const perl = parser.syntax.id === 'perl';
  const php = parser.syntax.id === 'php';
  const close = projectionList(parser);
  if (close) {
    const elements = [];
    do {
      elements.push(keyedProjection(parser, variable));
    } while (parser.accept(','));
    parser.expect(close);
    return node('ArrayLiteral', { elements });
  }
  const row = perl || php ? sigiledName(parser) : parser.expectName();
  if (row !== variable) {
    throw new Error('Expected the bound query variable');
  }
  const array = name(row);
  if (!parser.accept(perl ? '->' : php ? '[' : '(')) {
    return array;
  }
  if (perl) {
    parser.expect('{');
  }
  const index = parser.expression();
  parser.expect(perl ? '}' : php ? ']' : ')');
  return node('Index', { array, index });
}

function perlMap(parser) {
  const eager =
    parser.is('[') &&
    parser.is('map', 1) &&
    parser.is('{', 2) &&
    parser.is('my', 3);
  if (
    !eager &&
    !(
      parser.is('do') &&
      parser.is('{', 1) &&
      parser.is('my', 2) &&
      parser.peek(3).value === '_values'
    )
  ) {
    return undefined;
  }
  let source;
  if (eager) {
    mapTokens(parser, '[ map { my');
  } else {
    mapTokens(parser, 'do { my $_values =');
    source = sigiledName(parser);
    mapTokens(
      parser,
      '; my $_index = 0 ; sub { return if $_index >= @ { $_values } ; my'
    );
  }
  const variable = sigiledName(parser);
  mapTokens(
    parser,
    eager ? '= $_ ;' : '= $_values -> [ $_index ++ ] ; return ('
  );
  const projection = keyedProjection(parser, variable);
  if (eager) {
    mapTokens(parser, '} @ {');
    source = sigiledName(parser);
    mapTokens(parser, '} ]');
  } else {
    mapTokens(parser, ') ; } }');
  }
  if (
    variable.startsWith('_') ||
    !mapProjection(projection, variable, 'perl')
  ) {
    throw new Error('Expected a direct collection projection');
  }
  return query(name(source), variable, projection, undefined, eager);
}

const methodPatterns = {
  dart: [['map ( (', ') =>', ')']],
  scala: [['iterator . map {', '=>', '}']],
  groovy: [
    ['collect {', '->', '}'],
    ['stream ( ) . map {', '->', '}'],
  ],
};

function methodMap(parser) {
  const { id } = parser.syntax;
  if (id === 'perl') {
    return perlMap(parser);
  }
  if (parser.peek().type !== 'name' || !parser.is('.', 1)) {
    return undefined;
  }
  const syntax = methodPatterns[id]?.find(([prefix]) =>
    prefix.split(' ').every((part, i) => parser.is(part, i + 2))
  );
  if (!syntax) {
    return undefined;
  }
  const [prefix, binding, end] = syntax;
  const source = name(parser.expectName());
  parser.expect('.');
  mapTokens(parser, prefix);
  const variable = parser.expectName();
  mapTokens(parser, binding);
  const projection =
    id === 'scala' ? keyedProjection(parser, variable) : parser.expression();
  parser.expect(end);
  let eager = prefix === 'collect {';
  if (id !== 'groovy' && parser.is('.') && parser.is('toList', 1)) {
    mapTokens(parser, id === 'dart' ? '. toList ( )' : '. toList');
    eager = true;
  }
  if (!mapProjection(projection, variable, id)) {
    throw new Error('Expected a direct collection projection');
  }
  return query(source, variable, projection, undefined, eager);
}

// Swift 1 uses the global lazy(collection) function. The reader accepts
// either spelling, while the target version determines what we emit.
function collectionReceiver(parser, id) {
  const matches = (tokens, offset) =>
    tokens.every((token, i) => parser.is(token, i + offset));
  if (
    id === 'swift' &&
    matches(['lazy', '('], 0) &&
    matches([')', '.', 'map', '{'], 3)
  ) {
    parser.position += 2;
    const source = name(parser.expectName());
    parser.position += 4;
    return { source, eager: false };
  }
  const lazy = id === 'kotlin' ? ['.', 'asSequence', '(', ')'] : ['.', 'lazy'];
  const eager = !matches(lazy, 1);
  const offset = eager ? 1 : 1 + lazy.length;
  if (!matches(['.', 'map', '{'], offset)) {
    return;
  }
  const source = name(parser.expectName());
  parser.position += offset + 2;
  return { source, eager };
}

function collectionMap(parser) {
  const { id } = parser.syntax;
  if (
    !['ruby', 'kotlin', 'swift'].includes(id) ||
    parser.peek().type !== 'name'
  ) {
    return undefined;
  }
  const receiver = collectionReceiver(parser, id);
  if (!receiver) {
    return;
  }
  const { source, eager } = receiver;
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

function mappedCollection(parser) {
  return (
    gmlMap(parser) ??
    typedMap(parser) ??
    functionalMap(parser) ??
    methodMap(parser) ??
    luaMap(parser) ??
    callbackMap(parser) ??
    collectionMap(parser)
  );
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
      const mapped = mappedCollection(this);
      if (mapped) {
        return mapped;
      }
      if (this.syntax.id === 'csharp' && this.is('from') && this.is('in', 2)) {
        this.next();
        let variable = this.expectName();
        this.expect('in');
        let source = this.expression();
        // Each continuation binds the previous projection as a fresh range.
        // Only a terminal ToArray can materialize the outermost query.
        for (;;) {
          const condition = filters(this, 'where');
          this.expect('select');
          source = query(
            source,
            variable,
            rowMembers(linqProjection(this), variable, false),
            condition && rowMembers(condition, variable, false),
            false
          );
          if (!this.accept('into')) {
            return source;
          }
          variable = this.expectName();
        }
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
      return this.syntax.id === 'rust'
        ? value
        : queryCall(value, this.syntax.id);
    }
  };
