// bun --smol experiments/issue-89/blood-recipes.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  createReadStream,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import {
  bloodSource,
  kovaSource,
} from '../../examples/rosetta/priority/recipe-blood.mjs';
import { createTranslator } from '../../js/src/index.js';
import {
  assertBehavior,
  fixtureObserver,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

// Kova formats its input in place. Keep both compilers away from fixtures.
function checkNative(id, source, pageid) {
  const { runs } = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  const cwd = mkdtempSync(join(tmpdir(), 'ut-recipe-'));
  try {
    const file = `recipe.${id}`;
    writeFileSync(join(cwd, file), source);
    const actual = execFileSync(id, ['run', file], { cwd, encoding: 'utf8' });
    assert.equal(actual, runs[0].stdout, `${id} page ${pageid}`);
    console.log('ok', id, pageid);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

const output = (term) => [[0, 'print-line', { value: term }]];
for (const render of [bloodSource, kovaSource]) {
  assert.match(
    render(
      output(['length', { array: ['list-directory', { path: ['text', '.'] }] }])
    ),
    /ut_list_directory\("\."/u
  );
  assert.throws(
    () => render(output(['number', '9223372036854775808'])),
    /64-bit/u
  );
  assert.ok(render(output(['text', '${literal}'])).includes('\\${literal}'));
}

// Exercise type inference, empty lists, Unicode, file writes, and loops.
const cases = new Map([
  [7456, /ut_try_truncate_file\(/u],
  [7796, /ut_append_file\(/u],
  [11404, /ut_list_directory\(/u],
  [117, /ut_scalar_compare\(/u],
  [245, /return pos\d+\(var\d+, pos\d+\(/u],
  [796, /fn pos\d+\(pos\d+: i64, pos\d+: f64\)/u],
  [1917, /return pos\d+\(pos\d+\(pos\d+\)\)/u],
  [7434, /return var\d+\(var\d+\)/u],
  [10163, /fn pos\d+\([^)]*\).*IoError/u],
  [22236, /fn pos\d+\(pos\d+: i64, pos\d+: i64, pos\d+: i64\)/u],
  [377, /\.filled\(/u],
  [722, /ut_write_file_bytes\((?:io, )?"output\.bin", /u],
  [955, /ut_read_character\(/u],
  [1658, /ut_format_integer_radix\(/u],
  [2221, /ut_parse_integer_radix\(/u],
  [1392, /ut_read_file_lines\(/u],
  [1606, /\.filled\((?:usize\(0\)|0), ""\)/u],
  [
    20284,
    /var8: (?:str|String) = var5\.clone\(\)[\s\S]*var6 = var8\.clone\(\)/u,
  ],
]);
const arrayCopies = [889, 2337, 9408, 9712, 9753, 9920, 12998, 13007, 18610];
for (const pageid of arrayCopies) {
  cases.set(pageid, / = (?:input_)?var\d+\.clone\(\)/u);
}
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
    if (id === 'kova' && pageid === 20284) {
      assert.match(source, /var5->append\(var6\)/u);
      assert.doesNotMatch(source, /let var(?:13|16)\b/u);
    }
    if (id === 'kova' && (arrayCopies.includes(pageid) || pageid === 20284)) {
      assert.doesNotMatch(source, /(var\d+) = "\$\{\1\}/u);
    }
    const js = reader.translate(source, id, 'javascript');
    assert.match(js, /console\.log\(|writeFileBytes\(/u);
    if (
      arrayCopies.includes(pageid) ||
      [245, 796, 1917, 7434, 7456, 7796, 10163, 11404, 20284, 22236].includes(
        pageid
      )
    ) {
      const { runs } = JSON.parse(
        readFileSync(
          new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
          'utf8'
        )
      );
      assertBehavior(fixtureObserver(), js, 'javascript', runs);
    }
    if (
      [117, ...arrayCopies, 245, 1917, 7434, 10163, 20284].includes(pageid) &&
      process.argv.includes('--native')
    ) {
      checkNative(id, source, pageid);
    }
  }
  cases.delete(pageid);
  if (!cases.size) {
    break;
  }
}
assert.equal(cases.size, 0);

// These translations exercise closures and the shared collection library.
// They are separate from independent recipes, which start from controlled rows.
if (process.argv.includes('--native')) {
  const engines = [reader];
  if (process.env.UT_RUST) {
    engines.push(rustEngine(process.env.UT_RUST));
  }
  for (const pageid of [245, 1917, 7434, 20284]) {
    const { sources } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
        'utf8'
      )
    );
    for (const engine of engines) {
      for (const id of ['kova', 'blood']) {
        const program = engine.translate(sources.python, 'python', id);
        checkNative(id, program, pageid);
      }
    }
  }
}
