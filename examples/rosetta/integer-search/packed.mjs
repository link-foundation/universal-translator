// Pack the supplied inputs, including duplicates, in small integers so
// even a target with only signed 32-bit locals can read the entire list.
export function pack(values, base) {
  return values.reduceRight((rest, n) => rest * base + n, 0);
}

export function chunks(values, count, base) {
  const groups = [];
  for (let i = 0; i < values.length; i += count) {
    groups.push(pack(values.slice(i, i + count), base));
  }
  return groups;
}

export const select = (name, values) =>
  values
    .map(
      (value, i) => `if (${name} === ${i}) {
  packed = ${value};
}`
    )
    .join('\n');

export const lookup = (name, values) =>
  values
    .map(
      (value, i) => `if ${name} == ${i}:
    packed = ${value}`
    )
    .join('\n');
