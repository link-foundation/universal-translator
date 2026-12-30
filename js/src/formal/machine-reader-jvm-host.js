import { machineFileEffect } from './machine-io.js';
import { primitiveArray } from './machine-reader-jvm-array-ops.js';

// The JVM sees long slots for both integers and interned text handles.
const handle = 'text-handle';
const long = 'long';
const predicate = [0n, 1n];
const bindings = new Map([
  ['read_byte()J', [[], long, [-1n, 255n]]],
  ['write_byte(J)J', [[long], long, [0n, 0n]]],
  ['read_character()J', [[], handle]],
  ['read_line()J', [[], handle]],
  ['read_file(J)J', [[handle], handle]],
  ['real_path(J)J', [[handle], handle]],
  ['file_size(J)J', [[handle], long]],
  ['write_file(JJ)J', [[handle, handle], long, [0n, 0n]]],
  ['append_file(JJ)J', [[handle, handle], long, [0n, 0n]]],
  ['make_directory(J)J', [[handle], long, [0n, 0n]]],
  ['remove_file(J)J', [[handle], long, [0n, 0n]]],
  ['remove_directory(J)J', [[handle], long, [0n, 0n]]],
  ['rename_path(JJ)J', [[handle, handle], long, [0n, 0n]]],
  ['is_file(J)J', [[handle], long, predicate]],
  ['is_directory(J)J', [[handle], long, predicate]],
  ['is_symlink(J)J', [[handle], long, predicate]],
  ['try_truncate_file(JJ)J', [[long, handle], long, predicate]],
  ['list_directory(J)[J', [[handle], 'array']],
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
  if (machineFileEffect(name)) {
    body.code.push(['pop'], ['push', 0]);
  }
  if (bounds === predicate) {
    // JVM callers can print or compute with the numeric result.
    const slot = body.slotNames.length;
    const done = `jvm_predicate_done${slot}`;
    body.slotNames.push(`jvm_predicate${slot}`);
    body.code.push(
      ['push', 0],
      ['store', slot],
      ['push', 0],
      ['compare-jump', 'equal', done],
      ['push', 1],
      ['store', slot],
      ['label', done],
      ['load', slot]
    );
    body.push({ type: long, width: 2, bounds });
  } else if (result === 'array') {
    const slot = body.slotNames.length;
    body.slotNames.push(`jvm_array${slot}`);
    body.slotTypes[slot] = 'array<text>';
    body.code.push(['store', slot]);
    body.pushArray(primitiveArray('[J', slot));
  } else if (result) {
    body.push({ type: result, width: 2, bounds });
    body.materialize(result === handle ? 'text' : undefined);
  }
  return true;
}
