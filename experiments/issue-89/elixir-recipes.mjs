// bun --smol experiments/issue-89/elixir-recipes.mjs [--native]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { elixirSource } from '../../examples/rosetta/priority/recipe-elixir.mjs';
import { createTranslator } from '../../js/src/index.js';

const output = (value) => [0, 'print-line', { value }];
assert.equal(elixirSource([output(['number', '1e-5'])]), 'IO.puts 1.0e-5\n');
assert.equal(
  elixirSource([output(['text', '#{var0}'])]),
  'IO.puts "\\#{var0}"\n'
);
assert.throws(
  () => elixirSource([output(['name', 'unknown'])]),
  /Unsupported Elixir name/u
);
assert.throws(() => elixirSource([[0, 'break-loop', {}]]), /outside loop/u);

// Each for binds a new counter. A nested bound still reads the outer
// counter, and references after the inner loop recover that same binding.
const counter = ['name', 'var0'];
const range = (end) => [
  'for',
  { variable: counter, start: ['number', '0'], end },
];
const nested = elixirSource([
  [0, ...range(['number', '2'])],
  [1, ...range(counter)],
  [2, 'print-line', { value: counter }],
  [1, 'print-line', { value: counter }],
]);
assert.match(nested, /for index1 <- 0\.\.\(index0 - 1\)/u);
assert.match(nested, /IO\.puts index1[\s\S]+IO\.puts index0/u);

const samples = new Map([
  [117, [/ut_scalar_length\(var1\)/u, /console\.log/u]],
  [245, [/&var0\/1/u, /var4\(var4\(var5\)\)/u, /^81\n5\n16\n0\n$/u]],
  [796, [/&var9\/1/u, /var13\(var9,/u, /^0\.245025 0\.255025 /u]],
  [1917, [/fn var1 ->/u, /var3\(var6, var7\)\(2\)/u, /^25\n17\n36\n$/u]],
  [7434, [/&var1\/1/u, /var6\(var1,/u, /^7\n10\n16\n$/u]],
  [10163, [/&var0\/0/u, /var3\(\)/u, /^ping\nping\nping\npong\n$/u]],
  [22236, [/&var3\/2/u, /var4\(var3,/u, /^14\n8\n-8\n$/u]],
  [272, [/throw\(\{:ut_return,/u, /return 1/u, /^-1\n0\n1\n$/u]],
  [
    401,
    [
      /"#\{var2\}\\n#\{var3\}\\n#\{var4\}"/u,
      /console\.log/u,
      /^ALPHABETA\nalphabeta\nALPHAbeta\n/u,
    ],
  ],
  [
    504,
    [/Enum\.reduce_while Stream\.cycle/u, /while/u, /^17\n7\n60\n/u, '12\n5\n'],
  ],
  [
    1180,
    [/throw\(\{:ut_loop,/u, /break/u, /^1, 2, 3, 4, 5, 6, 7, 8, 9, 10\n$/u],
  ],
  [1982, [/List\.insert_at\(var18, -1, 255\)/u, /\.push\(255\)/u]],
  [7361, [/_Δ = 1/u, /console\.log/u, /^2\n$/u]],
]);
const reader = createTranslator();
const input = createReadStream(
  new URL('../../examples/rosetta/priority/controlled.jsonl', import.meta.url)
);
for await (const line of createInterface({ input })) {
  const { pageid, rows } = JSON.parse(line);
  if (!samples.has(pageid)) {
    continue;
  }
  const sample = samples.get(pageid);
  samples.delete(pageid);
  const [syntax, readback, expected, stdin = ''] = sample;
  const source = elixirSource(rows);
  assert.match(source, syntax, String(pageid));
  assert.match(
    reader.translate(source, 'elixir', 'javascript'),
    readback,
    String(pageid)
  );
  if (expected && process.argv.includes('--native')) {
    const stdout = execFileSync('elixir', ['-e', source], {
      input: stdin,
      encoding: 'utf8',
      timeout: 10000,
      stdio: 'pipe',
    });
    assert.match(stdout, expected, String(pageid));
  }
  if (!samples.size) {
    break;
  }
}
assert.equal(samples.size, 0);
