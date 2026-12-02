import { functionSignature } from '../meta/callables.js';

const functionTypes = {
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
    args,
    returns,
    list: args.join(', '),
    voidResult: result === 'nothing',
  });
}

export function writeFunctionReference(emitter, expression) {
  const { name } = expression;
  switch (emitter.id) {
    case 'rust':
      return `std::rc::Rc::new(${name})`;
    case 'ruby':
      return `method(:${name})`;
    case 'php':
      return emitter.quote(name);
    case 'perl':
      return `\\&${name}`;
    case 'kotlin':
      return `::${name}`;
    case 'scala':
      return `${name} _`;
    case 'groovy':
      return `this.&${name}`;
    case 'vb':
      return `CType(AddressOf ${name}, ${emitter.type(expression.type)})`;
    default:
      return name;
  }
}

export function writeInvocation(emitter, expression) {
  const { target } = expression;
  const subject = emitter.expression(target);
  const callee = ['Name', 'Call', 'Invoke'].includes(target.kind)
    ? subject
    : `(${subject})`;
  const args = expression.arguments
    .map((argument) => emitter.expression(argument))
    .join(', ');
  const suffix =
    { ruby: '.call', perl: '->', groovy: '.call', vb: '.Invoke' }[emitter.id] ??
    '';
  return `${callee}${suffix}(${args})`;
}

function lambdaBody(emitter, expression, preamble = []) {
  const start = emitter.lines.length;
  emitter.depth += 1;
  for (const line of preamble) {
    emitter.line(line);
  }
  if (expression.kind === 'BlockLambda') {
    emitter.body(expression.body);
  } else {
    emitter.statement({ kind: 'Return', value: expression.body });
  }
  const lines = emitter.lines.splice(start);
  emitter.depth -= 1;
  return `\n${lines.join('\n')}\n${emitter.unit.repeat(emitter.depth)}`;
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
  r: ({ args, body }) => `function(${args}) {${body()}}`,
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
  const body = (...preamble) => lambdaBody(emitter, expression, preamble);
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
    voidResult: signature?.result === 'nothing',
    prefix,
    suffix,
    value,
    body,
    isBlock,
    compact,
    grouped,
  });
}
