// Each step in the independent query changes only one column. Capture the
// signed operand once, before changing the magnitude in the division loop.
export function formatRadix(flow, value, base) {
  const digits = [...'0123456789abcdefghijklmnopqrstuvwxyz'];
  const table = flow.bind(
    `json_array(${digits.map((d) => `'${d}'`).join(', ')})`
  );
  const signed = flow.bind(value);
  const result = flow.bind("''");
  flow.strings.add(result);
  const valid = flow.emit({ test: `((${base} >= 2) AND (${base} <= 36))` });
  const n = flow.bind(signed);
  const negative = () => flow.emit({ test: `(${signed} < 0)` });
  const absolute = negative();
  flow.emit({ key: n, value: `(0 - ${signed})` });
  absolute.next = flow.steps.length;
  const zero = flow.emit({ test: `(${n} = 0)` });
  flow.emit({ key: result, value: "'0'" });
  zero.next = flow.steps.length;
  const start = flow.steps.length;
  const loop = flow.emit({ test: `(${n} > 0)` });
  const digit = flow.element(table, `(${n} % ${base})`);
  flow.emit({ key: result, value: `printf('%s%s', ${digit}, ${result})` });
  flow.emit({ key: n, value: `(${n} / ${base})` });
  flow.emit({ next: start });
  loop.next = flow.steps.length;
  const sign = negative();
  flow.emit({ key: result, value: `printf('%s%s', '-', ${result})` });
  sign.next = valid.next = flow.steps.length;
  return result;
}
