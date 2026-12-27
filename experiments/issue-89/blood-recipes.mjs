// bun --smol experiments/issue-89/blood-recipes.mjs
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import {
  bloodSource,
  kovaSource,
} from '../../examples/rosetta/priority/recipe-blood.mjs';
import { createTranslator } from '../../js/src/index.js';

const output = (term) => [[0, 'print-line', { value: term }]];
for (const render of [bloodSource, kovaSource]) {
  assert.throws(
    () => render(output(['list-directory', {}])),
    /list-directory/u
  );
  assert.throws(
    () => render(output(['number', '9223372036854775808'])),
    /64-bit/u
  );
  assert.ok(render(output(['text', '${literal}'])).includes('\\${literal}'));
}

// Exercise type inference, empty lists, Unicode, file writes, and loops.
const cases = new Map([
  [117, /ut_scalar_compare\(/u],
  [377, /\.filled\(/u],
  [722, /ut_write_file_bytes\((?:io, )?"output\.bin", /u],
  [955, /ut_read_character\(/u],
  [1658, /ut_format_integer_radix\(/u],
  [2221, /ut_parse_integer_radix\(/u],
  [1392, /ut_read_file_lines\(/u],
  [1606, /\.filled\((?:usize\(0\)|0), ""\)/u],
]);
const reader = createTranslator();
const input = createReadStream(
  new URL('../../examples/rosetta/priority/controlled.jsonl', import.meta.url)
);
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (!cases.has(pageid)) {
    continue;
  }
  for (const [id, render] of [
    ['blood', bloodSource],
    ['kova', kovaSource],
  ]) {
    const source = render(rows);
    assert.match(source, cases.get(pageid), String(pageid));
    const js = reader.translate(source, id, 'javascript');
    assert.match(js, /console\.log\(|writeFileBytes\(/u);
  }
  cases.delete(pageid);
  if (!cases.size) {
    break;
  }
}
assert.equal(cases.size, 0);
