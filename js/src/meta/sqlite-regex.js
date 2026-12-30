// Recognize a single isolated regex predicate over a text parameter.
export const identifier = /^[A-Za-z_][A-Za-z0-9_]*$/u;

function literal(item) {
  return item?.kind === 'Declaration' && item.value?.kind === 'RegexLiteral'
    ? item.value.value
    : undefined;
}

function functionPattern(fn, main) {
  const body = fn.body.statements;
  const last = body.at(-1);
  if (
    fn.parameters.length !== 1 ||
    last?.kind !== 'Return' ||
    last.value?.kind !== 'RegexTest' ||
    main.length + body.length > 2
  ) {
    return;
  }
  const parameter = fn.parameters[0].name;
  const [receiver, subject] = last.value.arguments;
  if (subject?.kind !== 'Name' || subject.name !== parameter) {
    return;
  }
  const binding = main[0] ?? (body.length === 2 ? body[0] : undefined);
  return receiverPattern(binding, receiver);
}

function receiverPattern(binding, receiver) {
  const raw = literal(binding);
  if (binding && !raw) {
    return;
  }
  if (
    receiver.kind === 'RegexLiteral' &&
    (!binding || raw === receiver.value)
  ) {
    return receiver.value;
  }
  return receiver.kind === 'Name' && receiver.name === binding?.name
    ? raw
    : undefined;
}

function isolatedQuery(program, target) {
  if (
    target !== 'sql' ||
    program.imports?.length ||
    program.definitions?.length ||
    program.comments?.length ||
    program.functions?.length > 1 ||
    !program.main
  ) {
    return false;
  }
  return true;
}

export function planRegexQuery(program, target) {
  if (!isolatedQuery(program, target)) {
    return;
  }
  const main = program.main.statements;
  const fn = program.functions?.[0];
  const raw = fn
    ? functionPattern(fn, main)
    : main.length === 1 && literal(main[0]);
  if (!raw) {
    return;
  }
  const parameter = fn ? fn.parameters[0].name : 'subject';
  const result = fn ? fn.name : main[0].name;
  if (identifier.test(parameter) && identifier.test(result)) {
    return { raw, parameter, result };
  }
}
