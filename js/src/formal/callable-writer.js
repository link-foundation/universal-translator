import { conditionalInvocation, functionSignature } from '../meta/callables.js';
import { walk } from '../meta/tree.js';
import { declaredNames } from '../meta/names.js';

export function prepareCallableWriter(emitter, program) {
  if (
    emitter.id === 'pascal' &&
    program.functions.some((fn) =>
      fn.parameters?.some(({ type }) => functionSignature(type))
    )
  ) {
    emitter.callbackNames = new Set(
      [...declaredNames(program)].map((name) => name.toLowerCase())
    );
  }
  if (emitter.id === 'r') {
    walk(program, ({ kind }) => {
      if (
        ['Lambda', 'BlockLambda', 'FunctionReference', 'Invoke'].includes(kind)
      ) {
        emitter.uses.add('eager-calls');
      }
    });
  }
}

function subprogramType({ emitter, type, args, returns, voidResult }) {
  const ada = emitter.id === 'ada';
  const argsList = args.map((part, i) => `Arg${i} : ${part}`).join('; ');
  const list = args.length ? ` (${argsList})` : '';
  const signature = voidResult
    ? `procedure${list}`
    : `function${list}${ada ? ' return ' : ': '}${returns}`;
  if (ada) {
    return `access ${signature}`;
  }
  const aliases = (emitter.callbackTypes ??= new Map());
  if (!aliases.has(type)) {
    let name = `UtCallback${aliases.size}`;
    while (emitter.callbackNames.has(name.toLowerCase())) {
      name += '_';
    }
    aliases.set(type, { name, declaration: `type ${name} = ${signature};` });
  }
  return aliases.get(type).name;
}

const functionTypes = {
  zig: ({ list, returns }) => `*const fn (${list}) ${returns}`,
  ada: subprogramType,
  pascal: subprogramType,
  c: ({ list, returns }) => `${returns} (*)(${list || 'void'})`,
  typescript: ({ args, returns }) =>
    `(${args.map((part, index) => `arg${index}: ${part}`).join(', ')}) => ${returns}`,
  go: ({ list, returns, voidResult }) =>
    `func(${list})${voidResult ? '' : ` ${returns}`}`,
  rust: ({ list, returns }) => `std::rc::Rc<dyn Fn(${list}) -> ${returns}>`,
  cpp: ({ emitter, list, returns }) => {
    emitter.uses.add('functional');
    return `std::function<${returns}(${list})>`;
  },
  csharp: ({ args, list, returns, voidResult }) =>
    voidResult
      ? args.length
        ? `System.Action<${list}>`
        : 'System.Action'
      : `System.Func<${[...args, returns].join(', ')}>`,
  vb: ({ args, list, returns, voidResult }) =>
    voidResult
      ? args.length
        ? `System.Action(Of ${list})`
        : 'System.Action'
      : `System.Func(Of ${[...args, returns].join(', ')})`,
  kotlin: ({ list, returns }) => `(${list}) -> ${returns}`,
  swift: ({ list, returns }) => `(${list}) -> ${returns}`,
  scala: ({ list, returns }) => `(${list}) => ${returns}`,
  dart: ({ list, returns }) => `${returns} Function(${list})`,
  groovy: () => 'groovy.lang.Closure',
  d: ({ list, returns }) => `${returns} delegate(${list})`,
  nim: ({ args, returns, voidResult }) =>
    `(proc (${args.map((type, i) => `arg${i}: ${type}`).join(', ')})${voidResult ? '' : `: ${returns}`} {.closure.})`,
  lean: ({ args, returns, voidResult }) =>
    `(${[...(args.length ? args : ['Unit']), voidResult ? 'IO Unit' : returns].join(' → ')})`,
  rocq: ({ args, returns, voidResult }) =>
    `(${[...(args.length ? args : ['unit']), voidResult ? 'Action unit unit' : returns].join(' -> ')})`,
  java: ({ emitter, type, args, returns }) => {
    const interfaces = (emitter.callableInterfaces ??= new Map());
    if (!interfaces.has(type)) {
      const name = `Callable$${interfaces.size}`;
      const parameters = args.map((kind, i) => `${kind} arg${i}`);
      interfaces.set(type, {
        name,
        declaration: `private interface ${name} { ${returns} invoke(${parameters.join(', ')}); }`,
      });
    }
    return interfaces.get(type).name;
  },
};

export function callableType(emitter, type) {
  const write = functionTypes[emitter.id];
  const signature = write && functionSignature(type);
  if (!signature) {
    return undefined;
  }
  const { parameters, result } = signature;
  const args = parameters.map((part) => emitter.type(part));
  const returns = emitter.type(result);
  return write({
    emitter,
    type,
    args,
    returns,
    list: args.join(', '),
    voidResult: result === 'nothing',
  });
}

function writeDelegate(emitter, expression) {
  const { name } = expression;
  const { parameters, result } = functionSignature(expression.type);
  const args = parameters.map((_, i) => `arg${i}`);
  const typed = parameters.map((type, i) => `${emitter.type(type)} ${args[i]}`);
  const owner = emitter.id === 'java' ? 'Main.' : '.';
  const call = `${result === 'nothing' ? '' : 'return '}${owner}${name}(${args.join(', ')});`;
  return emitter.id === 'java'
    ? `new ${emitter.type(expression.type)}() { public ${emitter.type(result)} invoke(${typed.join(', ')}) { ${call} } }`
    : `delegate (${typed.join(', ')}) { ${call} }`;
}

// A named argument coerces to a function pointer at its call site. Use
// explicit addresses for the runtime constructors checked by the reader.
const zigReference = ({ closureEntry, name }) =>
  closureEntry ? `&${name}` : name;

export function writeFunctionReference(emitter, expression) {
  const { name } = expression;
  switch (emitter.id) {
    case 'zig':
      return zigReference(expression);
    case 'rust':
      return `std::rc::Rc::new(${name})`;
    case 'ruby':
      return `method(:${name})`;
    case 'php':
      return emitter.quote(name);
    case 'perl':
      return `\\&${name}`;
    case 'ada':
      return `${name}'Access`;
    case 'pascal':
    case 'matlab':
      return `@${name}`;
    case 'kotlin':
      return `::${name}`;
    case 'scala':
      return `${name} _`;
    case 'groovy':
      return `this.&${name}`;
    case 'vb':
      return `CType(AddressOf ${name}, ${emitter.type(expression.type)})`;
    case 'd':
    case 'java':
      return writeDelegate(emitter, expression);
    default:
      return name;
  }
}

function writeChoice(emitter, branch) {
  if (branch.kind === 'Block') {
    return writeChoice(emitter, branch.statements[0]);
  }
  if (branch.kind === 'Return') {
    return emitter.expression(branch.value);
  }
  const test = emitter.expression(branch.condition);
  const yes = writeChoice(emitter, branch.then);
  const no = writeChoice(emitter, branch.otherwise);
  if (emitter.id === 'python') {
    return `(${yes} if ${test} else ${no})`;
  }
  if (['c', 'objc'].includes(emitter.id)) {
    return `(${test} ? ${yes} : ${no})`;
  }
  const other = branch.otherwise.kind === 'If' ? no : `{ ${no} }`;
  return `if ${test} { ${yes} } else ${other}`;
}

function fitsChoiceType(branch, type, target) {
  if (branch.kind === 'Block') {
    return fitsChoiceType(branch.statements[0], type, target);
  }
  if (branch.kind === 'Return') {
    const { value } = branch;
    return (
      !value.type ||
      value.type === type ||
      (target === 'go' && type === 'real' && value.kind === 'Number')
    );
  }
  return (
    fitsChoiceType(branch.then, type, target) &&
    fitsChoiceType(branch.otherwise, type, target)
  );
}

function writeConditional(emitter, expression) {
  const branch = conditionalInvocation(expression);
  if (!branch) {
    return undefined;
  }
  if (
    ['go', 'rust', 'c', 'objc'].includes(emitter.id) &&
    expression.type &&
    !fitsChoiceType(branch, expression.type, emitter.id)
  ) {
    throw new Error('Conditional branches require a common result type');
  }
  if (['python', 'rust', 'c', 'objc'].includes(emitter.id)) {
    const value = writeChoice(emitter, branch);
    return emitter.id === 'rust' ? `(${value})` : value;
  }
  return undefined;
}

export function writeInvocation(emitter, expression) {
  const choice = writeConditional(emitter, expression);
  if (choice) {
    return choice;
  }
  const { target } = expression;
  if (['lean', 'rocq'].includes(emitter.id)) {
    return emitter.application(
      emitter.expression(target, 8),
      expression.arguments,
      8
    );
  }
  const subject = emitter.expression(target);
  let callee = ['Name', 'Call', 'Invoke'].includes(target.kind)
    ? subject
    : `(${subject})`;
  if (
    emitter.id === 'csharp' &&
    ['Lambda', 'BlockLambda'].includes(target.kind)
  ) {
    callee = `((${emitter.type(target.type)}) ${callee})`;
  }
  const args = expression.arguments
    .map((argument) => emitter.expression(argument))
    .join(', ');
  // PHP 5 accepts $f(x), but not factory()(x) or (function () {...})().
  if (
    emitter.id === 'php' &&
    emitter.syntax.version === '5' &&
    target.kind !== 'Name'
  ) {
    return `call_user_func(${[subject, args].filter(Boolean).join(', ')})`;
  }
  if (emitter.id === 'matlab') {
    return `feval(${[subject, args].filter(Boolean).join(', ')})`;
  }
  if (emitter.id === 'ada') {
    return args ? `${callee} (${args})` : `${callee}.all`;
  }
  const suffix =
    {
      ruby: '.call',
      perl: '->',
      groovy: '.call',
      vb: '.Invoke',
      java: '.invoke',
    }[emitter.id] ?? '';
  return `${callee}${suffix}(${args})`;
}

function lambdaBody(emitter, expression, voidResult, preamble) {
  const start = emitter.lines.length;
  emitter.depth += 1;
  for (const line of preamble) {
    emitter.line(line);
  }
  if (expression.kind === 'BlockLambda') {
    emitter.body(expression.body);
  } else if (voidResult) {
    emitter.statement({ kind: 'Evaluate', expression: expression.body });
  } else {
    emitter.statement({ kind: 'Return', value: expression.body });
  }
  const lines = emitter.lines.splice(start);
  emitter.depth -= 1;
  return `\n${lines.join('\n')}\n${emitter.unit.repeat(emitter.depth)}`;
}

function javaClosure({ emitter, expression, prefix, returns, body }) {
  const factories = (emitter.closureFactories ??= []);
  const captures = expression.captures ?? [];
  const environment = captures.map(
    (name, index) =>
      `final ${emitter.type(expression.captureTypes[index])} ${name}`
  );
  const signature = emitter.type(expression.type);
  const name = `closure$${factories.length}`;
  const index = factories.push([]) - 1;
  const depth = emitter.depth;
  const unit = emitter.unit;
  emitter.depth = 3;
  const written = body().trimEnd();
  emitter.depth = depth;
  factories[index] = [
    `private static ${signature} ${name}(${environment.join(', ')}) {`,
    `${unit}return new ${signature}() {`,
    `${unit.repeat(2)}public ${returns} invoke(${prefix}) {${written}`,
    `${unit.repeat(2)}}`,
    `${unit}};`,
    '}',
  ];
  return `${name}(${captures.join(', ')})`;
}

function proofLambda({ emitter, names, types, value }) {
  const parameters = names.length
    ? names.map((name, i) => `(${name} : ${types[i]})`).join(' ')
    : emitter.id === 'lean'
      ? '(_ : Unit)'
      : '(_ : unit)';
  return `(fun ${parameters} => ${value()})`;
}

export function writeJavaCallableDeclarations(emitter) {
  for (const { declaration } of emitter.callableInterfaces?.values() ?? []) {
    emitter.line();
    emitter.line(declaration);
  }
  for (const factory of emitter.closureFactories ?? []) {
    emitter.line();
    for (const line of factory) {
      emitter.line(line);
    }
  }
}

const callableWriters = {
  javascript: ({ emitter, args, body, compact, grouped }) =>
    emitter.syntax.declarationKeyword === 'var'
      ? `function (${args}) {${body()}}`
      : grouped(`(${args}) => ${compact()}`),
  typescript: ({ suffix, compact, grouped }) =>
    grouped(`(${suffix}) => ${compact()}`),
  python: ({ args, value, grouped }) =>
    grouped(`lambda${args ? ` ${args}` : ''}: ${value()}`),
  ruby: ({ args, isBlock, body, value }) =>
    isBlock ? `->(${args}) {${body()}}` : `->(${args}) { ${value()} }`,
  lua: ({ args, body }) => `function(${args})${body()}end`,
  php: ({ expression, emitter, args, body }) => {
    const captures = (expression.captures ?? []).map(
      (name) =>
        `${expression.mutableCaptures?.includes(name) ? '&' : ''}${emitter.variable(name)}`
    );
    const imports = captures.length ? ` use (${captures.join(', ')})` : '';
    return `function (${args})${imports} {${body()}}`;
  },
  perl: ({ args, body }) =>
    `sub {${body(...(args ? [`my (${args}) = @_;`] : []))}}`,
  go: ({ names, types, returns, voidResult, body }) => {
    const parameters = names
      .map((name, index) => `${name} ${types[index]}`)
      .join(', ');
    return `func(${parameters})${voidResult ? '' : ` ${returns}`} {${body()}}`;
  },
  rust: ({ expression, suffix, returns, body }) => {
    const closure = `std::rc::Rc::new(move |${suffix}| -> ${returns} {${body()}})`;
    const clones = (expression.callableCaptures ?? []).map(
      (name) => `let ${name} = ${name}.clone();`
    );
    return clones.length ? `{ ${clones.join(' ')} ${closure} }` : closure;
  },
  cpp: ({ prefix, returns, body }) =>
    `[=](${prefix}) -> ${returns} {${body()}}`,
  csharp: ({ prefix, compact, grouped }) =>
    grouped(`(${prefix}) => ${compact()}`),
  vb: ({ names, types, returns, voidResult, body }) => {
    const parameters = names
      .map((name, index) => `${name} As ${types[index]}`)
      .join(', ');
    const kind = voidResult ? 'Sub' : 'Function';
    const result = voidResult ? '' : ` As ${returns}`;
    return `${kind}(${parameters})${result}${body()}End ${kind}`;
  },
  kotlin: ({ suffix, returns, body }) =>
    `fun(${suffix}): ${returns} {${body()}}`,
  swift: ({ suffix, returns, body }) =>
    `{ (${suffix}) -> ${returns} in${body()}}`,
  dart: ({ prefix, isBlock, body, value, grouped }) =>
    grouped(isBlock ? `(${prefix}) {${body()}}` : `(${prefix}) => ${value()}`),
  scala: ({ suffix, value, grouped }) => grouped(`(${suffix}) => ${value()}`),
  julia: ({ args, isBlock, body, value, grouped }) =>
    grouped(
      isBlock ? `(${args}) -> begin${body()}end` : `(${args}) -> ${value()}`
    ),
  r: ({ names, args, body }) =>
    `function(${args}) {${body(...names.map((name) => `base::force(${name})`))}}`,
  matlab: ({ args, value }) => `@(${args}) ${value()}`,
  d: ({ prefix, body }) => `delegate (${prefix}) {${body()}}`,
  nim: ({ suffix, returns, voidResult, body }) =>
    `(proc (${suffix})${voidResult ? '' : `: ${returns}`} {.closure.} =${body()})`,
  java: javaClosure,
  lean: proofLambda,
  rocq: proofLambda,
  groovy: ({ args, body }) => `{ ${args} ->${body()}}`,
};

export function writeCallable(emitter, expression, parent) {
  const signature = functionSignature(expression.type);
  const names = expression.parameters.map((name) => emitter.variable(name));
  const args = names.join(', ');
  const types = signature?.parameters.map((type) => emitter.type(type)) ?? [];
  const returns = signature ? emitter.type(signature.result) : '';
  const prefix = names
    .map((name, index) => `${types[index]} ${name}`)
    .join(', ');
  const suffix = names
    .map((name, index) => `${name}: ${types[index]}`)
    .join(', ');
  const value = () => emitter.expression(expression.body);
  const voidResult = signature?.result === 'nothing';
  const body = (...preamble) =>
    lambdaBody(emitter, expression, voidResult, preamble);
  const isBlock = expression.kind === 'BlockLambda';
  const compact = () => (isBlock ? `{${body()}}` : value());
  const grouped = (written) => (parent > 0 ? `(${written})` : written);
  const write = callableWriters[emitter.id];
  if (!write) {
    throw new Error(`${emitter.syntax.label} has no function-value emitter`);
  }
  return write({
    emitter,
    expression,
    names,
    args,
    types,
    returns,
    voidResult,
    prefix,
    suffix,
    value,
    body,
    isBlock,
    compact,
    grouped,
  });
}
