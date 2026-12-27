// A branch can skip an append. Reserve one slot per static append site
// and keep a separate logical length. No loop may revisit a site and no
// reference may expose spare capacity to another part of the program.
import { add, name, number, rewrite, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

const local = new Set([
  'Declaration',
  'If',
  'Block',
  'ArrayLiteral',
  'IndexAssignment',
  'ArrayAppend',
  'Print',
  'Number',
  'Text',
  'Boolean',
  'Name',
  'Index',
  'Length',
  'Binary',
  'Unary',
]);
const cursor = 'utcount0';
const integer = (value) => ({ ...value, type: 'integer' });
const literal = (value) => integer(number(value));
const used = () => integer(name(cursor));
const natural = (item) =>
  item.kind === 'Number' &&
  item.type === 'integer' &&
  Number.isSafeInteger(item.value) &&
  item.value >= 0;

function candidate(main) {
  let array;
  for (const line of main.statements) {
    if (line.kind === 'If') {
      walk(line, (item) => {
        if (item.kind === 'ArrayAppend' && !array) {
          array = item.array.name;
        }
      });
    }
  }
  return array;
}

function available(item) {
  return (
    local.has(item.kind) &&
    !(typeof item.name === 'string' && item.name.toLowerCase() === cursor)
  );
}

function capacity(main, declaration, size) {
  const array = declaration.name;
  let allowed = true;
  let defined = false;
  let appends = 0;
  let stores = 0;
  let lengthRead = false;
  let references = 0;
  const initialized = (index) => natural(index) && index.value < size;
  function checkAccess(item) {
    const receiver = item.array?.kind === 'Name' && item.array.name === array;
    if (item.kind === 'ArrayAppend') {
      allowed &&= receiver && item.value.type === 'integer';
      appends++;
      references--;
    } else if (receiver && ['Length', 'Index'].includes(item.kind)) {
      lengthRead ||= item.kind === 'Length';
      allowed &&= item.kind === 'Length' || initialized(item.index);
      references--;
    }
  }
  walk(main, (item) => {
    if (!available(item)) {
      allowed = false;
      return;
    }
    const known = item.name === array;
    if (known) {
      if (item.kind === 'Declaration') {
        defined = item === declaration;
        allowed &&= defined;
      } else if (item.kind === 'Name') {
        allowed &&= defined;
        references++;
      } else if (item.kind === 'IndexAssignment') {
        allowed &&= defined && initialized(item.index);
        stores++;
      }
    }
    checkAccess(item);
  });
  return allowed &&
    defined &&
    stores &&
    lengthRead &&
    !references &&
    size + appends <= 16384
    ? appends
    : 0;
}

function expand(statement, array, slots) {
  if (statement.kind === 'Declaration' && statement.name === array) {
    const { elements } = statement.value;
    const size = elements.length;
    for (let i = 0; i < slots; i++) {
      elements.push(literal(0));
    }
    statement.mutable = false;
    statement.elementsAssigned = true;
    return [
      statement,
      {
        kind: 'Declaration',
        name: cursor,
        type: 'integer',
        mutable: true,
        value: literal(size),
      },
    ];
  }
  if (statement.kind === 'ArrayAppend') {
    return [
      inheritOrigin(
        {
          kind: 'IndexAssignment',
          name: array,
          index: used(),
          value: statement.value,
        },
        statement
      ),
      {
        kind: 'Assignment',
        name: cursor,
        operator: '=',
        value: integer(add(used(), literal(1))),
      },
    ];
  }
  return [statement];
}

export function conditionalGrowth(program) {
  if (program.functions?.length || !program.main?.statements) {
    return program;
  }
  const { main } = program;
  const array = candidate(main);
  if (!array) {
    return program;
  }
  const declaration = main.statements.find(
    (s) => s.kind === 'Declaration' && s.name === array
  );
  if (
    declaration?.type !== 'array' ||
    declaration.value?.kind !== 'ArrayLiteral'
  ) {
    return program;
  }
  const { elements } = declaration.value;
  if (!elements.length || !elements.every(natural)) {
    return program;
  }
  const slots = capacity(main, declaration, elements.length);
  if (!slots) {
    return program;
  }
  const lowered = rewrite(main, (item) => {
    if (item.kind === 'Length' && item.array.name === array) {
      return used();
    }
    if (item.kind === 'Block') {
      item.statements = item.statements.flatMap((s) => expand(s, array, slots));
    }
    return item;
  });
  return inheritOrigin({ ...program, main: lowered }, program);
}
