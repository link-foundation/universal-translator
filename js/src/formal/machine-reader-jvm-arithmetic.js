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
