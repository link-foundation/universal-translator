// Only the fixed, closed programs below are sent to native interpreters.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { checkEquivalence, createTranslator } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';

const probes = [
  ['store', 'const xs = [1, 2]; xs[0] = 7;', '7'],
  ['rebind', 'let xs = [1, 2]; xs = [8, 9];', '8'],
  ['forward', 'const xs = [1, 2]; const ys = xs; ys[0] = 7;', '7'],
  ['reverse', 'const ys = [1, 2]; const xs = ys; ys[0] = 7;', '7'],
  ['chain', 'const xs = [1, 2]; const ys = xs; const zs = ys; zs[0] = 7;', '7'],
  [
    'detach',
    'let xs = [1, 2]; const ys = xs; xs = [8, 9]; ys[0] = 7;',
    '8\n7',
    'console.log(ys[0]);',
  ],
  [
    'store-before-detach',
    'let xs = [1, 2]; const ys = xs; ys[0] = 7;',
    '7\n7\n8',
    'xs = [8, 9]; console.log(ys[0]); console.log(xs[0]);',
  ],
  [
    'branch',
    'const xs = [1, 2]; const ys = xs; if (ys[0] === 1) { ys[0] = 7; if (xs[0] === 7) ys.push(ys[0]); } else { ys[0] = 5; }',
    '7\n3',
    'console.log(xs.length);',
  ],
  [
    'computed-rebind',
    'let xs = [1]; const ys = xs; if (xs[0] === 1) { ys[0] = 4; xs = [xs[0]]; } ys[0] = 7;',
    '4',
  ],
  [
    'successive-rebind',
    'let xs = [1]; const ys = xs; if (xs[0] === 2) xs = [3]; if (ys[0] === 2) xs = [4]; ys[0] = 7;',
    '7',
  ],
  [
    'read-after-rebind',
    'let xs = [1]; const ys = xs; if (xs[0] === 1) xs = [3]; if (xs[0] === 3) xs = [xs[0] + 1]; ys[0] = 7;',
    '4',
  ],
  ...[4, 5].map((count) => [
    `offset-rebind-${count}`,
    [
      'let xs = [1, 2]; const ys = xs;',
      'if (xs[0] === 1) { xs = [xs[0] + 1, xs[1] + 1]; } else { xs = ys; } '.repeat(
        count
      ),
      'ys[0] = 7;',
    ].join(' '),
    count % 2 ? '2\n3' : '7\n2',
    'console.log(xs[1]);',
  ]),
  [
    'grow',
    'const xs = [1, 2]; const ys = xs; ys.push(7);',
    '3',
    '',
    'xs.length',
  ],
].map(([name, body, value, extra = '', expression = 'xs[0]']) => ({
  name,
  from: 'javascript',
  source: [body, `console.log(${expression});`, extra].join(' ').trim(),
  stdout: `${value}\n`,
}));
probes.push({
  name: 'copy',
  from: 'php',
  source: '<?php $xs = [1, 2]; $ys = $xs; $ys[0] = 7; echo $xs[0] . "\\n";',
  stdout: '1\n',
});
probes.push({
  name: 'snapshot',
  from: 'php',
  source:
    '<?php $xs = [1, 2]; if ($xs[0] === 1) { $xs[0] = 7; } $ys = $xs; $xs[0] = 5; $zs = $ys; $ys[1] = 3; echo $zs[1] . "\\n"; echo $ys[0] . "\\n";',
  stdout: '2\n7\n',
});
probes.push({
  name: 'indexed-snapshot',
  from: 'php',
  source:
    '<?php $xs = [1]; $i = 0; $xs[$i] = 4; $ys = $xs; $xs[0] = 7; echo $ys[0] . "\\n";',
  stdout: '4\n',
});
const runtimes = new Map([
  ['javascript', ['node', '--permission', '--no-addons', '-']],
  ['python', ['/usr/bin/python3', '-IS']],
  ['php', ['php', '-n']],
  ['ruby', ['ruby', '--disable-gems']],
  ['perl', ['perl']],
  ['sql', ['sqlite3', '-batch', '-bail', '-init', '/dev/null', ':memory:']],
]);

function observe(profile, source) {
  const [command, ...args] = runtimes.get(profile);
  const result = spawnSync(command, args, {
    input: source,
    encoding: 'utf8',
    maxBuffer: 4096,
    env: { PATH: process.env.PATH },
  });
  if (result.error) {
    throw result.error;
  }
  const { status, stdout, stderr } = result;
  return { status, stdout, stderr };
}
function check(translator, probe, meta, target, native) {
  const row = { probe: probe.name, from: probe.from, target };
  let output;
  try {
    output = translator.translate(probe.source, probe.from, target);
  } catch (error) {
    return { ...row, result: 'rejected', message: error.message };
  }
  try {
    const difference = meaningDifference(
      meta,
      translator.toMeta(output, target)
    );
    row.result = difference ? 'changed' : 'equal';
    if (difference) {
      row.difference = difference;
    }
  } catch (error) {
    row.result = 'unreadable';
    row.message = error.message;
  }
  try {
    const { equivalent, differences } = checkEquivalence(translator, {
      source: probe.source,
      from: probe.from,
      to: target,
      translation: output,
    });
    row.semantic = equivalent ? 'equivalent' : 'different';
    if (!equivalent) {
      row.differences = differences;
    }
  } catch (error) {
    row.semantic = 'unchecked';
    row.semanticError = error.message;
  }
  if (native && runtimes.has(target)) {
    const actual = observe(target, output);
    row.native =
      actual.status === 0 && !actual.stderr && actual.stdout === probe.stdout
        ? 'matched'
        : 'failed';
    if (row.native === 'failed') {
      Object.assign(row, { actual, expected: probe.stdout, output });
    }
  }
  return row;
}
const translator = createTranslator();
const profiles = translator
  .languages()
  .flatMap(({ id, versions = [] }) => [
    id,
    ...versions.map(({ version }) => `${id}@${version}`),
  ]);
const native = process.argv.includes('--native');
const strictTree = process.argv.includes('--strict-tree');
let failed = false;
const selected = process.argv
  .filter((arg) => arg.startsWith('--probe='))
  .map((arg) => arg.slice('--probe='.length));
for (const key of selected) {
  assert.ok(
    probes.some(({ name }) => name === key),
    `Unknown probe ${key}`
  );
}
for (const probe of probes) {
  if (selected.length && !selected.includes(probe.name)) {
    continue;
  }
  if (native) {
    assert.deepEqual(observe(probe.from, probe.source), {
      status: 0,
      stdout: probe.stdout,
      stderr: '',
    });
  }
  const meta = translator.toMeta(probe.source, probe.from);
  const counts = {};
  for (const target of profiles) {
    const row = check(translator, probe, meta, target, native);
    for (const key of [row.result, row.semantic, row.native].filter(Boolean)) {
      counts[key] = (counts[key] ?? 0) + 1;
    }
    failed ||=
      (strictTree && row.result !== 'equal') ||
      row.result === 'unreadable' ||
      row.semantic !== 'equivalent' ||
      row.native === 'failed';
    console.log(JSON.stringify(row));
  }
  console.error(
    JSON.stringify({ probe: probe.name, profiles: profiles.length, ...counts })
  );
}
if (failed) {
  process.exitCode = 1;
}
