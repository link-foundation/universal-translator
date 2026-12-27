import { block, name, node, number, rewrite, walk } from '../meta/tree.js';
import { inferTypes } from '../meta/types.js';
import { runtimeOperation } from '../meta/runtime-operations.js';
import { inheritOrigin } from '../translation/source-origins.js';

// A successful UTF-8 substring search starts and ends at scalar boundaries.
// This preserves presence, not the byte index returned by std::string::find.
function search(receiver, needle, hit, miss) {
  const offset = 'utposition';
  const length = (id) => runtimeOperation('TextLength', [name(id)]);
  const binary = (operator, left, right) =>
    node('Binary', { operator, left, right });
  const end = () => binary('add', name(offset), length(needle));
  const part = runtimeOperation('TextSlice', [
    name(receiver),
    name(offset),
    end(),
  ]);
  const comparison = runtimeOperation('TextCompare', [part, name(needle)]);
  return block([
    node('Declaration', {
      name: offset,
      type: 'integer',
      value: number(0),
      mutable: true,
    }),
    node('While', {
      condition: binary('lessOrEqual', end(), length(receiver)),
      body: block([
        node('If', {
          condition: binary('equal', comparison, number(0)),
          then: block([hit]),
        }),
        node('Assignment', {
          name: offset,
          operator: '=',
          value: binary('add', name(offset), number(1)),
        }),
      ]),
    }),
    miss,
  ]);
}

function findOperator(test, first, second) {
  const { left, right, operator } = test.condition;
  if (
    !['equal', 'notEqual'].includes(operator) ||
    left?.kind !== 'Call' ||
    left.callee !== `${first.name}.find` ||
    left.arguments.length !== 1 ||
    left.arguments[0].kind !== 'Name' ||
    left.arguments[0].name !== second.name ||
    right?.kind !== 'Name' ||
    right.name !== 'std::string::npos'
  ) {
    return;
  }
  return operator;
}

function resultBranches(fn) {
  const [test, fallback] = fn.body.statements;
  const choice = test?.then?.statements;
  if (
    fn.body.statements.length !== 2 ||
    test.kind !== 'If' ||
    test.otherwise ||
    choice?.length !== 1 ||
    ![choice[0], fallback].every(
      (s) => s.kind === 'Return' && s.value?.kind === 'Number'
    )
  ) {
    return;
  }
  return { test, choice, fallback };
}

function predicate(fn) {
  const [first, second] = fn.parameters;
  if (
    fn.parameters.length !== 2 ||
    first.cppType !== 'source:const std :: string &' ||
    second.cppType !== 'source:const char *' ||
    fn.returnType !== 'integer' ||
    new Set(
      [first.name, second.name, 'utposition'].map((id) => id.toLowerCase())
    ).size !== 3
  ) {
    return;
  }
  const returns = resultBranches(fn);
  if (!returns) {
    return;
  }
  const { test, choice, fallback } = returns;
  const operator = findOperator(test, first, second);
  if (!operator) {
    return;
  }
  const results =
    operator === 'equal' ? [fallback, choice[0]] : [choice[0], fallback];
  return inheritOrigin(
    {
      ...fn,
      parameters: fn.parameters.map(({ name: id }) => ({
        name: id,
        type: 'text',
      })),
      body: inheritOrigin(search(first.name, second.name, ...results), fn.body),
    },
    fn
  );
}

// Only remove block imports after all potentially dependent names have
// resolved to printing or direct calls. Reject overloads and shadowing.
// Literal arguments prove both const char* conversions are NUL-free.
function literalCall(item, callee) {
  return (
    item.callee === callee &&
    item.arguments.length === 2 &&
    item.arguments.every((a) => a.kind === 'Text' && !a.value.includes('\0'))
  );
}

function resolved(main, callee) {
  let safe = true;
  let calls = 0;
  walk(main, (item) => {
    switch (item.kind) {
      case 'Block':
      case 'Boolean':
      case 'Text':
      case 'Blank':
      case 'Comment':
        break;
      case 'Import':
        safe &&= [
          'using namespace std',
          'using std::cout',
          'using std::endl',
        ].includes(item.text);
        break;
      case 'If':
        safe &&= item.condition.kind === 'Boolean';
        break;
      case 'Print':
        safe &&= item.value.kind === 'Call';
        break;
      case 'Call':
        calls++;
        safe &&= literalCall(item, callee);
        break;
      default:
        safe = false;
    }
  });
  return safe && calls > 0;
}

export function lowerCppScoped(program, to) {
  if (
    to === 'cpp' ||
    program.functions?.length !== 1 ||
    !program.main ||
    program.mainParameters?.length ||
    !program.imports?.includes('#include <string>') ||
    !program.imports.includes('#include <iostream>')
  ) {
    return program;
  }
  const fn = predicate(program.functions[0]);
  if (!fn || !resolved(program.main, fn.name)) {
    return program;
  }
  const main = rewrite(program.main, (s) =>
    s.kind === 'Import' ? undefined : s
  );
  return inferTypes(
    inheritOrigin({ ...program, functions: [fn], main }, program)
  );
}
