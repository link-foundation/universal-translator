// Compare the complete generated table with the independently generated data
// shipped by Cargo.lock's regex-syntax 0.8.12. This needs no Rust build.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(process.argv[2], 'utf8');
assert.match(source, /Unicode version: 16\.0\.0\./u);
const table = JSON.parse(
  await readFile(
    new URL('../../data/unicode-simple-folding.json', import.meta.url)
  )
);
const expected = new Map(
  table.groups.flatMap((group) =>
    [...group].map((c) => [
      c,
      new Set([...group].filter((other) => other !== c)),
    ])
  )
);
let scalars = 0;
const scalar = (text) => {
  const escaped = /^\\u\{([\da-fA-F]+)\}$/u.exec(text);
  return escaped ? String.fromCodePoint(Number.parseInt(escaped[1], 16)) : text;
};
for (const line of source.split('\n')) {
  if (!line.startsWith("    ('")) {
    continue;
  }
  const [key, ...values] = [...line.matchAll(/'([^']+)'/gu)].map((match) =>
    scalar(match[1])
  );
  assert.equal([...key].length, 1);
  assert.deepEqual(new Set(values), expected.get(key), key);
  expected.delete(key);
  scalars += 1;
}
assert.equal(
  expected.size,
  0,
  'Every simple equivalence is present in the reference'
);
console.log(
  JSON.stringify({
    unicodeVersion: table.unicodeVersion,
    groups: table.groups.length,
    scalars,
    equal: true,
  })
);
