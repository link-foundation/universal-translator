// The JVM sees long slots for both integers and interned text handles.
const handle = 'text-handle';
const long = 'long';
const bindings = new Map([
  ['read_byte()J', [[], long, [-1n, 255n]]],
  ['write_byte(J)J', [[long], long, [0n, 0n]]],
  ['read_character()J', [[], handle]],
  ['read_line()J', [[], handle]],
  ['random_below(J)J', [[long], long, [0n, 2147483646n]]],
  ['text_scalar_length(J)J', [[handle], long, [0n, 2147483647n]]],
  ['text_scalar_at(JJ)J', [[long, handle], handle]],
  ['text_scalar_slice(JJJ)J', [[long, long, handle], handle]],
  ['text_scalar_compare(JJ)J', [[handle, handle], long, [-1n, 1n]]],
  ['text_value(Ljava/lang/String;)J', [['text'], handle]],
  ['print_text_value(J)V', [[handle]]],
]);

export function invokeJvmHostMethod(body, owner, name, descriptor) {
  const binding =
    owner === 'MachineHostIO' &&
    owner !== body.owner &&
    bindings.get(name + descriptor);
  if (!binding) {
    return false;
  }
  const [parametersInStackOrder, result, bounds] = binding;
  for (const type of parametersInStackOrder) {
    body.pop(type);
  }
  if (name === 'print_text_value') {
    body.code.push(['print-text-value']);
  } else if (name !== 'text_value') {
    body.code.push(['host-io', name]);
  }
  if (result) {
    body.push({ type: result, width: 2, bounds });
    body.materialize(result === handle ? 'text' : undefined);
  }
  return true;
}
