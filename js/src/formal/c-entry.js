import { caughtInteger } from './c-exceptions.js';
import { isNaturalTarget } from '../meta/ontology.js';
import { name, node, number, rewrite, text, walk } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

// Managed machine targets convert main's integer return into a process exit.
const nativeStatus = new Set([
  'agda',
  'rocq',
  'jvm',
  'cil',
  'llvm',
  'arm64',
  'gas',
  'nasm',
  'objc',
  'fortran',
]);
// Returning a status from main runs Zig's deferred stdout flush and
// lets Lean finish its IO action before the runtime exits.
const typedStatus = new Set(['zig', 'lean', 'wat', 'kova']);
const exits = new Map(
  Object.entries({
    ada: 'Ada.Command_Line.Set_Exit_Status',
    elixir: 'System.halt',
    gml: 'external_call',
    groovy: 'System.exit',
    vb: 'System.Environment.Exit',
    pascal: 'Halt',
    swift: 'exit',
    dart: 'exit',
    d: 'exit',
    bash: 'exit',
    r: 'quit',
    crystal: 'exit',
    blood: 'std.sys.Process.exit',
    python: 'sys.exit',
    javascript: 'process.exit',
    typescript: 'process.exit',
    rust: 'std::process::exit',
    rattle: 'std::process::exit',
    matlab: 'exit',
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

function exitArguments(target, value, writing) {
  if (target === 'gml') {
    const handle = node('Call', {
      callee: 'external_define',
      arguments: [
        text('./ut_gml_system.so'),
        text('ut_gml_exit'),
        name('dll_cdecl'),
        name('ty_real'),
        number(1),
        name('ty_real'),
      ],
      ...(writing && { library: 'standard' }),
    });
    return [handle, value];
  }
  if (target === 'r') {
    return [
      text('no'),
      value,
      node('Boolean', { value: false, type: 'boolean' }),
    ];
  }
  return [value];
}

function status(item, callee, writing, target) {
  if (item.kind !== 'Return' || !callee) {
    return item;
  }
  // The emitter needs a resolved standard-library binding. The reader
  // represents native calls by their qualified names and argument trees.
  const call = inheritOrigin(
    node('Evaluate', {
      expression: node('Call', {
        callee,
        arguments: exitArguments(target, item.value, writing),
        ...(writing && { library: 'standard' }),
      }),
    }),
    item
  );
  // Ada sets the status independently of leaving the main procedure.
  return target === 'ada' ? [call, inheritOrigin(node('Return'), item)] : call;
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

const localBindings = {
  pascal: ['halt'],
  kova: ['ut-args', 'io', 'stdout'],
  bash: ['reply', 'reply-bytes', 'ut-script-arguments'],
  zig: ['out', 'buffer', 'writer'],
  ada: ['ada'],
  gml: [
    'external-call',
    'external-define',
    'dll-cdecl',
    'ty-real',
    'array-length',
    'show-debug-message',
  ],
};

// Kova rejects unused I/O parameters and unused local argument counts.
function usesEntry(program, count) {
  let prints = false;
  let readsCount = false;
  walk(program.main, (item) => {
    prints ||= item.kind === 'Print';
    readsCount ||= named(item, count);
  });
  return prints && readsCount;
}

function valid(program, count, vector, target) {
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
    (target !== 'kova' || usesEntry(program, count.name)) &&
    ![count, vector].some((p) => {
      const name = p.name.toLowerCase();
      return reserved.has(name) || localBindings[target]?.includes(name);
    })
  );
}

function lowerStatus(main, to, writing) {
  return rewrite(main, (item) =>
    item.kind === 'Block'
      ? {
          ...item,
          statements: item.statements.flatMap((statement) =>
            status(statement, exits.get(to), writing, to)
          ),
        }
      : item
  );
}

// Replace only returns in main, never those in a nested callable.
function statusTree(block) {
  return (
    block?.kind === 'Block' &&
    block.statements.every((item) => {
      if (item.kind === 'Return') {
        return natural(item.value, 255);
      }
      return (
        item.kind === 'If' &&
        statusTree(item.then) &&
        (!item.otherwise || statusTree(item.otherwise))
      );
    })
  );
}

function localCatch(program, to, writing) {
  if (['c', 'cpp', 'python', 'javascript', 'typescript'].includes(to)) {
    return program;
  }
  let result = program;
  const functions = program.functions?.map((fn) => {
    const body =
      fn.returnType === 'integer' && caughtInteger(fn.body, fn.parameters);
    return body ? inheritOrigin({ ...fn, body }, fn) : fn;
  });
  if (functions?.some((fn, i) => fn !== program.functions[i])) {
    result = inheritOrigin({ ...program, functions }, program);
  }
  const caught =
    caughtInteger(program.main) ?? (result !== program && program.main);
  if (statusTree(caught)) {
    const main = lowerStatus(caught, to, writing);
    if (writing && typedStatus.has(to)) {
      main.returnType = 'integer';
    }
    result = inheritOrigin({ ...result, main }, result);
  }
  return result;
}

export function lowerCEntry(program, to, { writing = false } = {}) {
  if (
    !exits.has(to) &&
    !nativeStatus.has(to) &&
    !typedStatus.has(to) &&
    !isNaturalTarget(to)
  ) {
    return program;
  }
  if (!program.mainParameters) {
    return localCatch(program, to, writing);
  }
  const [count, vector] = program.mainParameters;
  if (!valid(program, count, vector, to)) {
    return program;
  }
  const entry = { count: count.name, vector: vector.name };
  const minimum = safeBlock(program.main, entry, 0);
  if (minimum === undefined) {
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
  const body = lowerStatus(program.main, to, writing);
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
  const typed = writing && typedStatus.has(to);
  if (typed) {
    main.returnType = 'integer';
  }
  // WAT preserves the success result explicitly when read back.
  if (minimum !== Infinity && (typed || to === 'wat')) {
    main.statements.push(node('Return', { value: number(0) }));
  }
  const result = { ...program, main };
  delete result.mainParameters;
  return inheritOrigin(result, program);
}
