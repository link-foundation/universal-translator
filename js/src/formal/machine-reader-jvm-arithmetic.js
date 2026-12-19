const minInt = -2147483648n;
const maxInt = 2147483647n;

export function readJvmIntegerConversion(body, opcode) {
  if (opcode === 0x85) {
    const { value } = body.pop('int');
    body.push({
      type: 'long',
      width: 2,
      value,
      bounds: value === undefined ? [minInt, maxInt] : undefined,
    });
    return;
  }
  const { value, bounds } = body.pop('long');
  const [lower, upper] = value === undefined ? (bounds ?? []) : [value, value];
  if (lower === undefined || lower < minInt || upper > maxInt) {
    throw body.reader.error('l2i requires a proven signed 32-bit value');
  }
  // The target already represents these values as portable integers.
  body.push({ type: 'int', width: 1, value });
}

export function pushJvmLongBounds(body, bounds, instruction) {
  const [lower, upper] = bounds;
  if (lower === upper) {
    body.pushInteger('long', lower, instruction, true);
    return;
  }
  const maximum = BigInt(Number.MAX_SAFE_INTEGER);
  if (lower < -maximum || upper > maximum) {
    throw body.reader.error('integer result exceeds the portable signed range');
  }
  body.push({ type: 'long', width: 2, bounds });
  body.code.push(instruction);
  body.materialize();
}

export function readJvmLongAddition(body) {
  const right = body.pop('long');
  const left = body.pop('long');
  const [leftLower, leftUpper] = left.bounds ?? [left.value, left.value];
  const [rightLower, rightUpper] = right.bounds ?? [right.value, right.value];
  if (leftLower === undefined || rightLower === undefined) {
    throw body.reader.error('arithmetic with variable integers is unsupported');
  }
  pushJvmLongBounds(
    body,
    [leftLower + rightLower, leftUpper + rightUpper],
    ['arithmetic', 'add']
  );
}
