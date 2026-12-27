import { node, rewrite } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

// Only C-ABI machine entries can return an integer directly. JVM, CIL and
// WebAssembly main functions are void and must not receive a value return.
const nativeStatus = new Set(['llvm', 'arm64', 'gas', 'nasm']);
const exits = new Map(
  Object.entries({
    python: 'sys.exit',
    javascript: 'process.exit',
    typescript: 'process.exit',
    rust: 'std::process::exit',
    go: 'os.Exit',
    java: 'System.exit',
    csharp: 'System.Environment.Exit',
    kotlin: 'kotlin.system.exitProcess',
    scala: 'scala.sys.exit',
    ruby: 'exit',
    php: 'exit',
    julia: 'exit',
    nim: 'quit',
    perl: 'exit',
    lua: 'os.exit',
  })
);

const reserved = new Set([
  'process',
  'sys',
  'os',
  'std',
  'fmt',
  'len',
  'print',
  'console',
  'system',
  'kotlin',
  'scala',
  'exit',
  'quit',
  'common-library',
  'process-arguments',
  'ut-process-arguments',
  'ut-native-args',
]);

function natural(item, max = 32767) {
  return (
    item?.kind === 'Number' &&
    item.type === 'integer' &&
    Number.isInteger(item.value) &&
    item.value >= 0 &&
    item.value <= max
  );
}

function named(item, id) {
  return item?.kind === 'Name' && item.name === id;
}

// Each result is a guaranteed minimum argc on the true and false paths.
function bounds(test, count) {
  if (
    test.kind !== 'Binary' ||
    !named(test.left, count) ||
    !natural(test.right)
  ) {
    return;
  }
  const n = test.right.value;
  switch (test.operator) {
    case 'equal':
    case 'greaterOrEqual':
      return [n, 0];
    case 'notEqual':
    case 'less':
      return [0, n];
    case 'greater':
      return [n + 1, 0];
    case 'lessOrEqual':
      return [0, n + 1];
  }
}

function printable(item, entry, minimum) {
  if (item.kind === 'Interpolation') {
    return item.parts.every((part) => printable(part, entry, minimum));
  }
  if (item.kind === 'Text' || natural(item) || named(item, entry.count)) {
    return true;
  }
  // The program name differs across launchers, and argv[argc] is a null
  // pointer in C. Only proven user arguments are portable array elements.
  return (
    item.kind === 'Index' &&
    named(item.array, entry.vector) &&
    natural(item.index) &&
    item.index.value > 0 &&
    item.index.value < minimum
  );
}

function safeBlock(block, entry, minimum) {
  if (block.kind !== 'Block') {
    return;
  }
  for (const item of block.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    if (item.kind === 'Print' && printable(item.value, entry, minimum)) {
      continue;
    }
    if (item.kind === 'Return' && natural(item.value, 255)) {
      minimum = Infinity;
      continue;
    }
    if (item.kind !== 'If') {
      return;
    }
    const limits = bounds(item.condition, entry.count);
    if (!limits) {
      return;
    }
    const [yes, no] = limits.map((n) => Math.max(n, minimum));
    const left = safeBlock(item.then, entry, yes);
    const right = item.otherwise ? safeBlock(item.otherwise, entry, no) : no;
    if (left === undefined || right === undefined) {
      return;
    }
    // An exited branch contributes no path to the following statements.
    minimum = Math.min(left, right);
  }
  return minimum;
}

function status(item, callee, writing) {
  if (item.kind !== 'Return' || !callee) {
    return item;
  }
  // The emitter needs a resolved standard-library binding. The reader
  // represents native calls by their qualified names and argument trees.
  return inheritOrigin(
    node('Evaluate', {
      expression: node('Call', {
        callee,
        arguments: [item.value],
        ...(writing && { library: 'standard' }),
      }),
    }),
    item
  );
}

function declaration(parameter, value) {
  return inheritOrigin(
    node('Declaration', {
      name: parameter.name,
      type: parameter.type,
      value,
      mutable: false,
    }),
    parameter
  );
}

function valid(program, count, vector) {
  return (
    program.mainParameters?.length === 2 &&
    count.kind === 'Parameter' &&
    vector.kind === 'Parameter' &&
    count.type === 'integer' &&
    vector.type === 'array<text>' &&
    count.name !== vector.name &&
    !program.functions?.length &&
    !program.definitions?.length &&
    program.main &&
    ![count, vector].some((p) => reserved.has(p.name.toLowerCase()))
  );
}

export function lowerCEntry(program, to, { writing = false } = {}) {
  if (!program.mainParameters || (!exits.has(to) && !nativeStatus.has(to))) {
    return program;
  }
  const [count, vector] = program.mainParameters;
  if (!valid(program, count, vector)) {
    return program;
  }
  const entry = { count: count.name, vector: vector.name };
  if (safeBlock(program.main, entry, 0) === undefined) {
    return program;
  }
  const args = node('ProcessArguments', {
    includeProgram: true,
    type: vector.type,
  });
  const length = node('Length', {
    array: node('Name', { name: vector.name, type: vector.type }),
    type: count.type,
  });
  const body = rewrite(program.main, (item) =>
    status(item, exits.get(to), writing)
  );
  const main = inheritOrigin(
    {
      ...body,
      statements: [
        declaration(vector, args),
        declaration(count, length),
        ...body.statements,
      ],
    },
    program.main
  );
  const result = { ...program, main };
  delete result.mainParameters;
  return inheritOrigin(result, program);
}
