// Closed, homogeneous result lists can travel as one array. Keep the
// invocation at its original statement and unpack only after it returns.
import { SyntaxError } from './lexer.js';
import { node, walk } from '../meta/tree.js';
import { privateBindingName } from './loop-parser.js';
import { typeText } from './rattle-types.js';

export function beginResults(parser) {
  const enclosing = parser.resultScope;
  parser.resultScope = {};
  return enclosing;
}

function reject(parser) {
  throw new SyntaxError(
    'Unsupported multiple result binding or arity',
    parser.peek().line
  );
}

// Validate through local type aliases, but emit the declared type. Imports
// and aliases inside another module do not establish an entry point ABI.
function rattleEntryType(parser) {
  const line = parser.peek().line;
  const result = parser.typeExpression();
  const compact = result?.replaceAll(' ', '');
  const aliases = new Map();
  for (const item of parser.syntax.rattleStructures ?? []) {
    if (item.kind === 'RattleTypeAlias' && !item.parameters.length) {
      aliases.set(item.name, item.value);
    }
  }
  let name = compact?.startsWith('source:') && compact.slice(7);
  for (let remaining = aliases.size; aliases.has(name); remaining--) {
    if (!remaining) {
      // A cycle might even shadow a built-in entry type such as ExitCode.
      throw new SyntaxError(
        'Rattle main must return u8, ExitCode or Result',
        line
      );
    }
    name = typeText(aliases.get(name)).replaceAll(' ', '');
  }
  if (['u8', '!', 'ExitCode', 'std::process::ExitCode'].includes(name)) {
    return compact;
  }
  if (/^(?:std::)?(?:(?:io|result)::)?Result<.+>$/u.test(name)) {
    return result;
  }
  throw new SyntaxError('Rattle main must return u8, ExitCode or Result', line);
}

// Only homogeneous integer tuples have a known shared representation here.
export function resultType(parser, functionName) {
  const { id } = parser.syntax;
  if (id === 'rattle' && functionName === 'main' && !parser.is('u8')) {
    return rattleEntryType(parser);
  }
  const integer = id === 'go' ? 'int' : 'i64';
  if (
    !['go', 'rust'].includes(id) ||
    !parser.is('(') ||
    !parser.is(integer, 1) ||
    !parser.is(',', 2)
  ) {
    return parser.typeExpression();
  }
  parser.next();
  let count = 0;
  do {
    parser.expect(integer);
    count++;
  } while (parser.accept(','));
  parser.expect(')');
  parser.resultScope.expected = count;
  return 'array';
}

export function resultValue(parser) {
  const scope = parser.resultScope;
  const { id } = parser.syntax;
  const wrapped = id === 'rust' && scope?.expected;
  if (wrapped) {
    parser.expect('(');
  }
  const first = parser.expression();
  if (
    !wrapped &&
    !(scope && (id === 'python' || id === 'go') && parser.is(','))
  ) {
    return first;
  }
  const elements = [first];
  while (parser.accept(',')) {
    elements.push(parser.expression());
  }
  if (wrapped) {
    parser.expect(')');
  }
  if (
    scope.packed ||
    elements.length < 2 ||
    (id !== 'python' && scope.expected !== elements.length)
  ) {
    reject(parser);
  }
  scope.packed = true;
  return node('ArrayLiteral', { elements });
}

function restricted(spec) {
  return spec?.packed || spec?.unpacked;
}

export function finishResults(parser, enclosing, id, parameters, body) {
  const { packed, expected } = parser.resultScope;
  parser.resultScope = enclosing;
  if (expected && !packed) {
    reject(parser);
  }
  const last = body.statements.at(-1);
  const literal =
    last?.kind === 'Return' && last.value?.kind === 'ArrayLiteral';
  if (
    !packed &&
    !(
      literal &&
      ['javascript', 'typescript', 'python'].includes(parser.syntax.id)
    )
  ) {
    return;
  }
  let returns = 0;
  walk(body, (item) => {
    if (item.kind === 'Return') {
      returns++;
    }
  });
  if (!literal || returns !== 1) {
    if (packed) {
      reject(parser);
    }
    return;
  }
  const results = (parser.resultLists ??= new Map());
  if (restricted(results.get(id))) {
    reject(parser);
  }
  results.set(id, {
    arity: parameters.length,
    size: last.value.elements.length,
    packed,
    uses: 1,
  });
}

export function unpackCall(parser, size, returnBoundary) {
  const closing = parser.closingParenthesis(1);
  if (
    parser.peek().type !== 'name' ||
    closing === undefined ||
    !returnBoundary(parser, closing + 1)
  ) {
    return undefined;
  }
  const spec = parser.resultLists?.get(parser.peek().value);
  if (!spec || spec.size !== size) {
    reject(parser);
  }
  const value = parser.expression();
  if (value.kind !== 'Call' || value.arguments.length !== spec.arity) {
    reject(parser);
  }
  spec.unpacked = true;
  spec.uses++;
  parser.resultIndex = (parser.resultIndex ?? 0) + 1;
  return node('Declaration', {
    name: privateBindingName(parser, 'utpair', parser.resultIndex),
    value,
    mutable: false,
  });
}

// Keeping or mutating the tuple itself would expose its representation.
export function validateResults(parser) {
  const counts = new Map();
  for (const [id, info] of parser.resultLists ?? []) {
    if (restricted(info)) {
      counts.set(id, info.uses);
    }
  }
  validateDirectCalls(parser, counts, reject);
}

// Both rest arguments and multiple results change the call convention.
// A simple function name may not escape the known direct calls.
export function validateDirectCalls(parser, counts, fail) {
  if (!counts.size) {
    return;
  }
  for (const token of parser.tokens) {
    if (token.type === 'text' && token.style && token.style !== 'plain') {
      for (const id of counts.keys()) {
        if (token.value.includes(id)) {
          fail(parser);
        }
      }
    }
    if (token.type === 'name' && counts.has(token.value)) {
      const remaining = counts.get(token.value);
      if (!remaining) {
        fail(parser);
      }
      counts.set(token.value, remaining - 1);
    }
  }
}
