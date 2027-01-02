import { itNative as test, translationOnly } from './translation-only.js';
import controlledProfiles from '../../examples/rosetta/priority/controlled-profiles.mjs';
import assert, { rejects } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'test-anywhere';
import { runCli } from '../../bin/universal-translator.js';
import { runZigSource } from '../../examples/programs/compiled-source.mjs';
import { runGroovy } from '../../examples/programs/java-source.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { inspectRevision } from '../../experiments/issue-57-session/rosetta-pinned-coverage.mjs';
import {
  prioritySeconds,
  selectPriorityShard,
  exampleDiagnosis,
  exampleDiagnoses,
} from '../../scripts/rosetta-coverage.mjs';
import { checkText } from '../src/index.js';
import {
  assertBehavior,
  caseProblems,
  coverageOnly,
  inventoryProblems,
  inventoryReport,
  probeProblems,
  probeTargets,
  verificationReport,
  fixtureObserver,
  javascriptEngine,
  requireMatchingTargets,
  remainingTasks,
  rosettaTargets,
  selectTaskShard,
  verifyContract,
  verifyPair,
  verifySource,
} from '../../scripts/check-rosetta.mjs';
import {
  catalogDrift,
  checkCatalog,
  fetchCatalog,
  fetchPinnedRevisions,
  parseCatalog,
  readCatalog,
  taskCategories,
} from '../../scripts/rosetta-catalog.mjs';
import empty from '../../examples/rosetta/96.json' with { type: 'json' };
import greeting from '../../examples/rosetta/19.json' with { type: 'json' };
import art from '../../examples/rosetta/6452.json' with { type: 'json' };
import unicode from '../../examples/rosetta/7349.json' with { type: 'json' };

it('shares only identical executions within a page and compares every source', () => {
  const calls = [];
  const comparisons = [];
  const engine = {
    translate: (text) => text,
    assertMeaning: (_, __, from) => comparisons.push(from),
  };
  const page = {
    source: 'same',
    sources: { python: 'same', rust: 'different' },
    runs: ['a', 'b'].map((input) => ({ input, stdout: input })),
  };
  const execute = (code, target, run) => {
    calls.push([code, target, run.input]);
    return { stdout: run.input, files: [] };
  };
  const observe = fixtureObserver(execute);
  for (const id of ['javascript', 'python', 'rust']) {
    verifySource(page, id, engine, observe);
  }
  expect(comparisons).toEqual(['javascript', 'python', 'rust']);
  expect(calls).toEqual([
    ['same', 'javascript', 'a'],
    ['same', 'javascript', 'b'],
    ['different', 'javascript', 'a'],
    ['different', 'javascript', 'b'],
  ]);
  verifySource(page, 'python', engine, fixtureObserver(execute));
  expect(calls.length).toBe(6);
});

it('preserves the indentation and line endings of the ASCII lettering', () => {
  const rows = art.runs[0].stdout.split('\n');
  expect(rows.length).toBe(14);
  expect(rows[0]).toBe('   ++++++++++      ++++++++++');
  expect(rows[12]).toBe('##########/     ##########/');
  expect(rows[13]).toBe('');
  for (const id of ['jvm', 'cil', 'nasm']) {
    verifySource(art, id, javascriptEngine());
  }
});

it('preserves both spellings of Å and a supplementary character', () => {
  const [composed, decomposed, greek, japanese, globe] = unicode.runs[0].stdout
    .trimEnd()
    .split(' ');
  expect(composed).toBe('\u00c5');
  expect(decomposed).toBe('A\u030a');
  expect(decomposed.normalize('NFC')).toBe(composed);
  expect([greek, japanese, globe]).toEqual(['Ελληνικά', '東京', '\u{1f30d}']);
  expect(globe.length).toBe(2);
  expect([...globe].length).toBe(1);
  for (const id of ['python@2', 'wat', 'cil', 'jvm']) {
    verifySource(unicode, id, javascriptEngine());
  }
});

it('preserves the independent greeting and empty program in every pinned controlled profile', () => {
  const engine = javascriptEngine();
  for (const test of [greeting, empty]) {
    for (const profile of controlledProfiles) {
      const source = test.sources[profile];
      expect(typeof source).toBe('string');
      expect(checkText(source, profile)).toEqual([]);
      const translation = engine.translate(source, profile, 'javascript');
      engine.assertMeaning(test.source, translation);
    }
  }
});

it('reads independent Lean unit actions outside do syntax', () => {
  const engine = javascriptEngine();
  for (const test of [greeting, empty]) {
    verifySource(test, 'lean', engine);
  }
  const source = 'def main : IO Unit := IO.print "café 🌍"\n';
  verifySource(
    { sources: { lean: source }, runs: [{ stdout: 'café 🌍' }] },
    'lean',
    engine
  );
});

it('preserves independent Rocq literal evaluation as exact output', () => {
  const engine = javascriptEngine();
  const source = readFileSync(
    new URL(
      '../../experiments/issue-57-session/RocqLiteralOutput.v',
      import.meta.url
    ),
    'utf8'
  );
  const translated = engine.translate(source, 'rocq', 'javascript');
  expect(typeof translated).toBe('string');
  if (!translationOnly) {
    expect(observeProgram(translated, 'javascript', {}).stdout).toBe(
      'He said "café". C:\\my folder\\new.\n\nwithout newline'
    );
  }
  for (const test of [greeting, empty]) {
    engine.assertMeaning(
      test.source,
      engine.translate(test.sources.rocq, 'rocq', 'javascript')
    );
  }
});

it('verifies integer remainder in both directions across a C translation', () => {
  const test = {
    source: 'let value = 5;\nconsole.log(value % 5);\n',
    runs: [{ stdout: '0\n' }],
  };
  const observe = (source, id, inputs) =>
    id === 'javascript'
      ? observeProgram(source, id, inputs)
      : { stdout: '0\n', files: [] };
  expect(() =>
    verifyPair(
      test,
      'c',
      javascriptEngine(),
      translationOnly ? undefined : observe
    )
  ).not.toThrow();
});

it('accepts different decimal spelling while requiring exact numeric lines', () => {
  const run = {
    stdout: '0\n-6.25\n9007199254740993\n',
    stdoutFormat: 'decimal-lines',
  };
  const verify = (stdout, expected = run) =>
    assertBehavior(() => ({ stdout, files: [] }), '', 'python', [expected]);
  expect(() =>
    verify('  -0.0\r\n-.625e1\r\n+90071992547409930e-1\r\n')
  ).not.toThrow();
  for (const stdout of [
    '0\n-6.25\n9007199254740992\n',
    '1e-999\n-6.25\n9007199254740993\n',
    '0\n-6.25\n9007199254740993',
    '0\n-6.25\n9007199254740993\nextra\n',
  ]) {
    expect(() => verify(stdout)).toThrow('stdout differs');
  }
  expect(() => verify('0.0\n', { stdout: '0\n' })).toThrow('stdout differs');
});

it('identifies the failing fixture and empty output in verbose native checks', () => {
  const original = process.env.ROSETTA_VERBOSE;
  try {
    process.env.ROSETTA_VERBOSE = '1';
    assert.throws(
      () =>
        assertBehavior(() => ({ stdout: '', files: [] }), '', 'java@1.4', [
          { stdout: '' },
          { stdout: 'bar\n' },
        ]),
      {
        message:
          'java@1.4 fixture 2/2 stdout differs at offset 0: expected "bar\\n", observed ""',
      }
    );
  } finally {
    if (original === undefined) {
      delete process.env.ROSETTA_VERBOSE;
    } else {
      process.env.ROSETTA_VERBOSE = original;
    }
  }
});

const page = (pageid, revid) => ({
  pageid,
  ns: 0,
  title: `Task ${pageid}`,
  revisions: [{ revid }],
});

async function collectPinnedRevisions(tasks, get) {
  const revisions = [];
  for await (const revision of fetchPinnedRevisions(tasks, get)) {
    revisions.push(revision);
  }
  return revisions;
}

const revisionPages = (tasks, content) =>
  tasks.map(({ pageid, revision }) => ({
    ...page(pageid, revision),
    revisions: [
      {
        revid: revision,
        sha1: createHash('sha1').update(content).digest('hex'),
        slots: { main: { contentmodel: 'wikitext', content } },
      },
    ],
  }));

it('fetches exact historical task text and verifies its digest in catalog order', async () => {
  const tasks = [
    { pageid: 1, revision: 101 },
    { pageid: 2, revision: 102 },
  ];
  const content = 'Pinned historic text\n';
  const pages = revisionPages(tasks, content).reverse();
  const actual = await collectPinnedRevisions(tasks, async (parameters) => {
    expect(parameters).toEqual({
      prop: 'revisions',
      revids: '101|102',
      rvprop: 'ids|sha1|content',
      rvslots: 'main',
    });
    return { query: { pages } };
  });
  expect(actual).toEqual(
    tasks.map((task) => ({
      ...task,
      sha1: pages[0].revisions[0].sha1,
      wikitext: content,
    }))
  );
});

it('rejects missing revisions, substituted revisions and mismatched pinned content', async () => {
  const tasks = [{ pageid: 1, revision: 101 }];
  const [substitute] = revisionPages(
    [{ pageid: 1, revision: 102 }],
    'original'
  );
  const [corrupted] = revisionPages(tasks, 'original');
  corrupted.revisions[0].slots.main.content = 'corrupted';
  for (const pages of [[], [substitute], [corrupted]]) {
    await rejects(
      collectPinnedRevisions(tasks, async () => ({ query: { pages } })),
      /Missing or invalid content for page 1, revision 101/
    );
  }
});

it('counts later source candidates after translation and read-back failures', () => {
  const task = { pageid: 1, revision: 101 };
  const python = [
    'parse error',
    'meaning changed',
    'equivalent',
    'x'.repeat(32769),
  ];
  const wikitext = [
    '=={{header|Python}}==',
    ...python.map(
      (code) => `<syntaxhighlight lang="python">${code}</syntaxhighlight>`
    ),
  ].join('\n');
  const translationLanguages = [];
  const engine = {
    translate: (code, sourceLanguage, targetLanguage) => {
      translationLanguages.push([sourceLanguage, targetLanguage]);
      if (code === 'parse error\n') {
        throw new Error(code);
      }
      return 'generated';
    },
    assertMeaning: (code) => {
      if (code === 'meaning changed\n') {
        throw new Error(code);
      }
    },
  };
  expect(inspectRevision({ ...task, wikitext }, engine)).toEqual({
    ...task,
    languages: {
      python: {
        blocks: 4,
        translated: 2,
        equivalent: 1,
        limited: 1,
        firstEquivalent: 3,
      },
    },
  });
  expect(
    inspectRevision({ ...task, wikitext: 'No candidates.' }, engine)
  ).toEqual({
    ...task,
    languages: {},
  });
  expect(translationLanguages).toEqual([
    ['python', 'javascript'],
    ['python', 'javascript'],
    ['python', 'javascript'],
  ]);
});

it('assigns every pinned task to exactly one verification shard', async () => {
  const tasks = await readCatalog();
  expect(selectTaskShard(tasks)).toEqual(tasks);
  for (const count of [2, 7, 64]) {
    const shards = Array.from({ length: count }, (_, index) =>
      selectTaskShard(tasks, `${index + 1}/${count}`)
    );
    const sizes = shards.map((shard) => shard.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(2);
    expect(
      shards.flat().sort((left, right) => left.pageid - right.pageid)
    ).toEqual(tasks);
  }
  for (const invalid of ['0/2', '3/2', '1/0', '01/2', '1/2/3', '1/999999']) {
    expect(() => selectTaskShard(tasks, invalid)).toThrow(
      'Invalid Rosetta Code shard'
    );
  }
});

describe('Rosetta Code task catalog', () => {
  it('pins every continued page from both categories by page ID and revision', async () => {
    const tasks = await fetchCatalog(async ({ gcmtitle, gcmcontinue }) => {
      if (gcmtitle.endsWith(taskCategories[1])) {
        return { query: { pages: [page(2, 12), page(3, 13)] } };
      }
      if (gcmcontinue === 'more') {
        return { query: { pages: [page(2, 12)] } };
      }
      return {
        query: { pages: [page(1, 11)] },
        continue: { gcmcontinue: 'more' },
      };
    });
    expect(tasks.map(({ pageid, revision }) => [pageid, revision])).toEqual([
      [1, 11],
      [2, 12],
      [3, 13],
    ]);
    expect(tasks[1].categories).toEqual(taskCategories);
    const text = tasks.map((task) => JSON.stringify(task)).join('\n');
    expect(parseCatalog(text)).toEqual(tasks);
    expect(() => parseCatalog(text.split('\n')[0])).toThrow(
      'both task categories'
    );
    expect(catalogDrift(tasks, tasks.slice(1))).toEqual(['removed: Task 1']);
    expect(
      catalogDrift(tasks, [
        { ...tasks[0], title: 'Renamed' },
        ...tasks.slice(1),
      ])
    ).toEqual(['changed title or categories: Renamed']);
  });

  it('allows only a confirmed Cloudflare challenge to skip live membership on a pull request', async () => {
    const challenge = () =>
      new globalThis.Response('Challenge page', {
        status: 403,
        headers: { 'cf-mitigated': 'challenge' },
      });
    await rejects(
      checkCatalog([], { fetchResponse: challenge }),
      /Ask a Rosetta Code site administrator.*then rerun the Checks and release workflow/
    );
    expect(
      await checkCatalog([], { fetchResponse: challenge, allowChallenge: true })
    ).toEqual({
      skipped: true,
      message:
        'Skipped live Rosetta Code membership verification. Could not verify Category:Programming_Tasks: Rosetta Code returned HTTP 403 (Cloudflare challenge).',
    });
    await rejects(
      checkCatalog([], {
        fetchResponse: () =>
          new globalThis.Response('Forbidden', { status: 403 }),
        allowChallenge: true,
      }),
      /Rosetta Code returned HTTP 403$/
    );
  });

  it('retries a reset while preserving the original category query', async () => {
    const requests = [];
    const fetchResponse = (url) => {
      requests.push(url);
      if (requests.length === 1) {
        throw Object.assign(new Error('reset'), { code: 'ECONNRESET' });
      }
      return new globalThis.Response('Forbidden', { status: 403 });
    };
    await rejects(checkCatalog([], { fetchResponse }), /HTTP 403$/u);
    expect(requests).toEqual([requests[0], requests[0]]);
  });

  it('still rejects upstream drift when the challenge exception is enabled', async () => {
    const fetchResponse = (url) => {
      const title = new URL(url).searchParams.get('cmtitle');
      const pageid = title === `Category:${taskCategories[0]}` ? 1 : 2;
      return globalThis.Response.json({
        query: { categorymembers: [page(pageid, 11)] },
      });
    };
    const pinned = taskCategories.map((category, i) => ({
      ...page(i + 1, 11),
      categories: [category],
    }));
    const options = { fetchResponse, allowChallenge: true };
    expect(await checkCatalog(pinned, options)).toEqual({
      skipped: false,
      message: 'Verified membership of 2 Rosetta Code tasks',
    });
    await rejects(checkCatalog(pinned.slice(0, 1), options), /added: Task 2/);
  });
});

it('builds a reusable Zig executable for batched standard input', () => {
  const calls = [];
  const file = join(tmpdir(), 'program.zig');
  const batch = { onCompiled() {} };
  runZigSource('zig', file, batch, {
    run: (tool, args) => calls.push([tool, ...args]),
    executeNativeReplay: (...args) => calls.push(args),
  });
  expect(calls.length).toBe(2);
  expect(calls[0].slice(0, 3)).toEqual(['zig', 'build-exe', file]);
  expect(calls[0]).toContain(`-femit-bin=${file}.out`);
  expect(calls[1]).toEqual([file, `${file}.out`, [], batch]);
});

test('compiles once while isolating native inputs, arguments, stderr and written files', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-compile-'));
  const path = process.env.PATH;
  try {
    writeFileSync(
      join(directory, 'swiftc'),
      `#!/bin/sh
echo build >> "$(dirname "$0")/builds"
cat > "$2" <<'END'
#!/bin/sh
test ! -e stale || exit 1
touch stale
cat
printf '%s' "$1" >&2
cp input.txt output.txt
END
chmod +x "$2"
`,
      { mode: 0o755 }
    );
    process.env.PATH = directory + delimiter + path;
    assertBehavior(
      observeProgram,
      '',
      'swift',
      ['first', 'second'].map((line) => ({
        input: line,
        args: [line],
        stdout: line,
        stderr: line,
        files: { 'input.txt': line },
        written: { 'output.txt': line },
      }))
    );
    expect(readFileSync(join(directory, 'builds'), 'utf8')).toBe('build\n');
  } finally {
    process.env.PATH = path;
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('Rosetta Code Scala argument handling', () => {
  test('runs the compiled Scala entry point with and without fixture arguments', () => {
    const home = mkdtempSync(join(tmpdir(), 'rosetta-scala-'));
    const bin = join(home, 'bin');
    const path = process.env.PATH;
    try {
      mkdirSync(bin);
      const tool = (name, body) =>
        writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, {
          mode: 0o755,
        });
      tool('scala', 'exit 1');
      tool('scalac', 'touch "$2/Main.class"');
      tool(
        'java',
        `[ "$1" = -XX:+PerfDisableSharedMem ] || exit 1
[ "$2" = -XX:ActiveProcessorCount=2 ] || exit 1
shift 2
[ "$1" = -cp ] && [ "$3" = Main ] || exit 1
[ -f "\${2%%:*}/Main.class" ] || exit 1
shift 3
[ "$#" -gt 0 ] || { echo compiled; exit 0; }
printf '%s\\n' "$@"`
      );
      process.env.PATH = `${bin}${delimiter}${path}`;
      expect(observeProgram('', 'scala', { stdout: 'compiled\n' }).stdout).toBe(
        'compiled\n'
      );
      const args = ['one two', '', '🦊', '--', '-flag', "a'b"];
      expect(observeProgram('', 'scala', { args }).stdout).toBe(
        `${args.join('\n')}\n`
      );
    } finally {
      process.env.PATH = path;
      rmSync(home, { recursive: true, force: true });
    }
  });
});

describe('Rosetta Code language editions', () => {
  for (const [target, tool, version, probe, extension, flags] of [
    ['javascript@es5', 'node-es5', 'v0.10', '-p', 'js', ''],
    ['php@5', 'php5', '5', '-n -r', 'php', '-n -d memory_limit=768M '],
  ]) {
    test(`runs ${target} with the version-checked native runtime`, () => {
      const directory = mkdtempSync(join(tmpdir(), 'rosetta-edition-'));
      const path = process.env.PATH;
      try {
        writeFileSync(
          join(directory, tool),
          `#!/bin/sh\ncase "$*" in\n  '${probe} '*) echo '${version}';;\n  '${flags}'*".${extension} fixture") pwd; echo source-ran;;\n  *) exit 1;;\nesac\n`,
          { mode: 0o755 }
        );
        process.env.PATH = `${directory}${delimiter}${path}`;
        const { stdout } = observeProgram('', target, { args: ['fixture'] });
        expect(stdout).toMatch(/rosetta-native-[^/]+\/files\nsource-ran\n$/);
      } finally {
        process.env.PATH = path;
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }

  test('pins the C# language version, passes arguments and preserves compiler diagnostics', () => {
    const directory = mkdtempSync(join(tmpdir(), 'rosetta-edition-'));
    const path = process.env.PATH;
    try {
      writeFileSync(
        join(directory, 'dotnet'),
        `#!/bin/sh
if [ "$1" = --version ]; then echo 10.0.115; exit; fi
grep -q '<LangVersion>5</LangVersion>' "$3/Program.csproj" || exit 1
if [ "$4" != -- ]; then exit 1; fi
if [ "$5" = bad ]; then
  echo 'interpolated strings require C# 6'
  echo 'build failed' >&2
  exit 1
fi
echo "$5"
`,
        { mode: 0o755 }
      );
      process.env.PATH = `${directory}${delimiter}${path}`;
      expect(observeProgram('', 'csharp@5', { args: ['ok'] }).stdout).toBe(
        'ok\n'
      );
      expect(() => observeProgram('', 'csharp@5', { args: ['bad'] })).toThrow(
        /build failed[\s\S]*interpolated strings require C# 6/
      );
    } finally {
      process.env.PATH = path;
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test('checks the Scala 2.9 compiler and executes the compiled entry point', () => {
    const directory = mkdtempSync(join(tmpdir(), 'rosetta-edition-'));
    const path = process.env.PATH;
    const compiler = join(directory, 'scalac-2.9');
    const writeCompiler = (version) =>
      writeFileSync(
        compiler,
        `#!/bin/sh\nif [ "$1" = -version ]; then echo 'Scala compiler version ${version}'; exit; fi\n[ "$1" = -d ] && [ -f "$3" ] && touch "$2/Main.class"\n`,
        { mode: 0o755 }
      );
    try {
      writeCompiler('2.13.4');
      writeFileSync(
        join(directory, 'scala-2.9'),
        '#!/bin/sh\n[ "$1" = -classpath ] && [ -f "$2/$3.class" ] && echo "$4"\n',
        { mode: 0o755 }
      );
      process.env.PATH = `${directory}${delimiter}${path}`;
      expect(() => observeProgram('', 'scala@2.9', {})).toThrow(
        /scalac-2.9 must report .*got Scala compiler version 2.13.4/
      );
      writeCompiler('2.9.3');
      expect(observeProgram('', 'scala@2.9', { args: ['ok'] }).stdout).toBe(
        'ok\n'
      );
    } finally {
      process.env.PATH = path;
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test('rejects a native Python runner from the wrong edition before execution', () => {
    const directory = mkdtempSync(join(tmpdir(), 'rosetta-edition-'));
    const path = process.env.PATH;
    try {
      writeFileSync(
        join(directory, 'python3.12'),
        '#!/bin/sh\nif [ "$1" = "-c" ]; then echo 3.13; else echo program-ran; fi\n',
        { mode: 0o755 }
      );
      process.env.PATH = `${directory}${delimiter}${path}`;
      expect(() => observeProgram('print(42)\n', 'python@3.12', {})).toThrow(
        'python3.12 must report 3.12, got 3.13'
      );
    } finally {
      process.env.PATH = path;
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('uses the language listing to detect one-sided editions and default changes', () => {
    let output = '';
    const write = (value) => (output = value);
    expect(runCli(['languages'], { write })).toBe(0);
    expect(output).toContain('python\tPython\n');
    expect(runCli(['languages', '--json'], { write })).toBe(0);
    const listing = JSON.parse(output);
    expect(listing.naturalLanguages.map(({ id }) => id)).toContain('english');
    requireMatchingTargets(listing);

    const python = listing.languages.find(({ id }) => id === 'python');
    const previousDefault = python.versions.find((edition) => edition.default);
    const formerEdition = python.versions.find(
      ({ version }) => version === '2'
    );
    formerEdition.version = 'experimental';
    expect(() => requireMatchingTargets(listing)).toThrow(
      'missing in Rust: python@2; missing in JavaScript: python@experimental'
    );

    formerEdition.version = '2';
    previousDefault.default = false;
    formerEdition.default = true;
    expect(() => requireMatchingTargets(listing)).toThrow(
      'missing in Rust: python@3 (default), python@2; missing in JavaScript: python@3, python@2 (default)'
    );
  });
});

describe('Rosetta Code standard error', () => {
  const source = "process.stderr.write('Goodbye, World!\\r\\n');";
  const run = { stdout: '', stderr: 'Goodbye, World!\r\n' };

  test('observes both streams with exact line endings', () => {
    expect(observeProgram(source, 'javascript', run)).toEqual({
      stdout: '',
      stderr: run.stderr,
      files: [],
    });
    assertBehavior(observeProgram, source, 'javascript', [run]);
    assertBehavior(observeProgram, '', 'javascript', [
      { stdout: '', stderr: '' },
    ]);
  });

  it('passes ordinary Groovy launches through the fixture executor', () => {
    const execution = { args: ['one argument'], observeStderr() {} };
    const result = runGroovy('/fixture/greeting.groovy', execution, {
      execute(tool, args, receivedExecution) {
        expect(tool).toBe('groovy');
        expect(args).toEqual(['-cp', '/fixture', '/fixture/greeting.groovy']);
        expect(receivedExecution).toBe(execution);
        return 'stdout';
      },
    });
    expect(result).toBe('stdout');
  });

  test('rejects a wrong stream, a wrong line ending, and an unobserved stream', () => {
    expect(() =>
      assertBehavior(
        observeProgram,
        "process.stdout.write('Goodbye, World!\\r\\n');",
        'javascript',
        [run]
      )
    ).toThrow('stdout differs');
    expect(() =>
      assertBehavior(observeProgram, source, 'javascript', [
        { ...run, stderr: 'Goodbye, World!\n' },
      ])
    ).toThrow('stderr differs');
    expect(() =>
      assertBehavior(() => ({ stdout: '', files: [] }), source, 'javascript', [
        run,
      ])
    ).toThrow('stderr differs');
  });

  it('accepts explicit empty stderr and rejects a non-text expectation', () => {
    const task = { ...page(1, 11), revision: 11 };
    const test = { revision: 11, source: '' };
    const problem = 'missing or malformed behavioral expectations';
    expect(
      caseProblems({ ...test, runs: [{ stdout: '', stderr: '' }] }, task)
    ).not.toContain(problem);
    expect(
      caseProblems({ ...test, runs: [{ stdout: '', stderr: null }] }, task)
    ).toContain(problem);
  });
});

describe('Rosetta Code binary files', () => {
  test('checks binary files exactly, including invalid UTF-8 and empty files', () => {
    const source =
      "require('node:fs').copyFileSync('input.bin', 'output.bin');";
    const data = { base64: '/4AAEQ==' };
    const emptyFile = { base64: '' };
    const run = {
      stdout: '',
      files: { 'input.bin': data, 'output.bin': 'stale' },
      written: { 'output.bin': data },
    };
    assertBehavior(observeProgram, source, 'javascript', [
      run,
      {
        ...run,
        files: { ...run.files, 'input.bin': emptyFile },
        written: { 'output.bin': emptyFile },
      },
    ]);
    expect(() =>
      assertBehavior(observeProgram, source, 'javascript', [
        { ...run, written: { 'output.bin': { base64: '/4AAEg==' } } },
      ])
    ).toThrow('file contents differ: output.bin');
  });

  it('validates canonical binary files for input and expected output', () => {
    const task = { ...page(1, 11), revision: 11 };
    const test = { revision: 11, source: '' };
    const binaryRun = {
      stdout: '',
      files: { 'input.bin': { base64: '/w==' } },
      written: { 'empty.bin': { base64: '' } },
    };
    const problem = 'missing or malformed behavioral expectations';
    expect(caseProblems({ ...test, runs: [binaryRun] }, task)).not.toContain(
      problem
    );
    for (const invalid of [
      { base64: '/w' },
      { base64: '/w==\n' },
      { base64: '/x==' },
      { base64: '/w==', utf8: 'extra' },
      { base64: null },
    ]) {
      expect(
        caseProblems(
          {
            ...test,
            runs: [{ ...binaryRun, written: { 'empty.bin': invalid } }],
          },
          task
        )
      ).toContain(problem);
    }
  });
});

it('requires both binary fixtures by default and supports an explicit text probe', () => {
  const task = { title: 'Text coverage' };
  const test = { source: 'source', runs: [{ stdout: 'expected' }] };
  const observe = () => ({ stdout: 'expected', files: [] });
  const problems = [];
  const report = (problem) => problems.push(problem);
  verifyContract(test, task, [], report, [], { observe, formats: [] });
  expect(problems).toEqual([]);
  verifyContract(test, task, [], report, [], { observe });
  expect(problems).toEqual([
    'Text coverage / wasm source: Missing wasm source fixtures',
    'Text coverage / jvm-class source: Missing jvm-class source fixtures',
  ]);
});

it('counts a task once even when several conformance checks fail', () => {
  const failures = [];
  const progress = [];
  const { summary, rows } = verificationReport(
    [
      { pageid: 1, title: 'One' },
      { pageid: 2, title: 'Two' },
    ],
    ({ pageid }, fail) => {
      if (pageid === 1) {
        fail('native behavior');
        fail('ontology');
      }
    },
    (message) => failures.push(message),
    (line) => progress.push(line)
  );
  expect(failures).toEqual(['native behavior', 'ontology']);
  expect(progress[1]).toContain('2/2 checked (100.0%)');
  expect(summary).toContain('1/2 passed (50.0%)');
  expect(rows).toEqual(['failed (2 errors) 1 One', 'passed 2 Two']);
});

// A synthetic complete inventory row isolates the reporting behavior from
// the language set covered by a particular pinned Rosetta Code contract.
function completeInventoryFixture() {
  return {
    ...greeting,
    sources: Object.fromEntries(
      rosettaTargets
        .filter((id) => id !== 'javascript')
        .map((id) => [id, 'fixture'])
    ),
  };
}

it('uses matching example audits for diagnosis without giving coverage credit', async () => {
  const task = { pageid: 1, title: 'Task', revision: 99 };
  const paired = { ...task, sha1: 'abc', examples: [{ stage: 'exact' }] };
  const unpaired = {
    ...paired,
    examples: [{ stage: 'translate' }, { stage: 'observe' }],
  };
  const reason = exampleDiagnosis(task, paired, unpaired);
  expect(reason).toContain('independent verification needed');
  expect(exampleDiagnosis(task, { ...paired, examples: [] }, unpaired)).toBe(
    'observation failed'
  );
  for (const stale of [
    undefined,
    { ...paired, sha1: 'xyz' },
    { ...paired, revision: 100 },
    { ...paired, pageid: 2 },
  ]) {
    expect(exampleDiagnosis(task, paired, stale)).toContain(
      'no matching audit'
    );
    expect(exampleDiagnosis(task, stale, unpaired)).toContain(
      'no matching audit'
    );
  }
  const contracts = new Map([[2, completeInventoryFixture()]]);
  const tasks = [task, { ...task, pageid: 2, revision: greeting.revision }];
  const gaps = inventoryProblems(tasks, contracts);
  const { summary, rows } = inventoryReport(
    tasks,
    contracts,
    gaps,
    new Map([
      [1, reason],
      [2, reason],
    ])
  );
  expect(summary).toContain('1/2 populated');
  expect(summary).toContain(`1 ${reason}`);
  expect(rows[0]).toContain(reason);
  expect(rows[1]).not.toContain(reason);
  const [first] = await readCatalog();
  const observations = await exampleDiagnoses([{ ...first, revision: -1 }]);
  expect(observations.get(first.pageid)).toContain('no matching audit');
});

it('keeps the terminal audit pinned and counts new profiles in the inventory', () => {
  for (const fixture of [art, unicode]) {
    const task = { revision: fixture.revision };
    const sources = { ...fixture.sources };
    expect([...probeTargets].sort()).toEqual(
      ['javascript', ...Object.keys(sources)].sort()
    );
    expect(probeProblems(fixture, task)).toEqual([]);
    expect(caseProblems(fixture, task)).toEqual([
      'missing independent source coverage (8/130 non-reference language identifiers)',
    ]);
    delete sources.french;
    expect(probeProblems({ ...fixture, sources }, task)).toEqual([
      'missing independent source coverage (1/122 non-reference language identifiers)',
    ]);
    expect(probeProblems({ ...fixture, binaries: {} }, task).length).toBe(2);
  }
});

it('distinguishes missing coverage from broken Rosetta fixtures', () => {
  const page = { pageid: 1, revision: greeting.revision };
  const draft = { ...greeting, scope: 'priority', binaries: {} };
  const warnings = (fixture) => {
    const contracts = new Map(fixture ? [[1, fixture]] : []);
    return coverageOnly(inventoryProblems([page], contracts), contracts);
  };
  expect(warnings()).toBe(true);
  expect(warnings(draft)).toBe(true);
  expect(warnings(greeting)).toBe(true);
  expect(caseProblems(greeting, page)).toEqual([
    'missing independent source coverage (8/130 non-reference language identifiers)',
  ]);
  expect(
    warnings({ ...greeting, sources: { ...greeting.sources, c: undefined } })
  ).toBe(false);
  const missingPinned = { ...greeting.sources };
  delete missingPinned.french;
  expect(warnings({ ...greeting, sources: missingPinned })).toBe(false);
  for (const broken of [
    { ...draft, revision: -1 },
    { ...draft, sources: {} },
    { ...draft, sources: { ...draft.sources, c: 42 } },
    { ...draft, runs: [{}] },
    { ...draft, binaries: { wasm: ['?'] } },
    { ...greeting, binaries: {} },
  ]) {
    expect(warnings(broken)).toBe(false);
  }
});

it('rejects a second JavaScript source that the runner would ignore', () => {
  const test = completeInventoryFixture();
  expect(caseProblems(test, test)).toEqual([]);
  test.sources.javascript = 'console.log("ignored")';
  expect(caseProblems(test, test)).toEqual([
    'sources.javascript is ignored, use the top-level source field',
  ]);
});

it('does not count blank sources or foreign binary payloads as populated', () => {
  const test = completeInventoryFixture();
  const task = { pageid: 19, revision: test.revision, title: 'Greeting' };
  for (const [profile, fixture] of [
    ['javascript', { source: '  ' }],
    ['python', { sources: { ...test.sources, python: '\r\n' } }],
    ['wasm', { binaries: { ...test.binaries, wasm: ['YQ=='] } }],
    [
      'jvm-class',
      { binaries: { ...test.binaries, 'jvm-class': test.binaries.wasm } },
    ],
  ]) {
    const contracts = new Map([[task.pageid, { ...test, ...fixture }]]);
    const gaps = inventoryProblems([task], contracts);
    expect(gaps.length).toBe(1);
    expect(coverageOnly(gaps, contracts)).toBe(false);
    const { summary } = inventoryReport([task], contracts, gaps);
    expect(summary).toContain('0/1 populated');
    expect(summary).toContain(`  ${profile} 0/1`);
  }
  expect(
    caseProblems({ ...test, source: '' }, { ...task, pageid: 96 })
  ).toEqual([]);
});

it('counts only current populated contracts in the inventory bar', () => {
  const test = completeInventoryFixture();
  const tasks = [1, 2, 3, 4].map((pageid) => ({
    revision: test.revision,
    pageid,
    title: `Task ${pageid}`,
  }));
  const contracts = new Map([
    [1, test],
    [2, { ...test, revision: 10 }],
    [3, { ...test, binaries: {} }],
  ]);
  const { summary, rows } = inventoryReport(
    tasks,
    contracts,
    inventoryProblems(tasks, contracts)
  );
  expect(summary).toContain(
    '[#######-----------------------] 1/4 populated (25.0%)'
  );
  expect(summary).toContain('1 absent, 1 stale, 1 incomplete');
  expect(rows.map((line) => line.split(' ')[0])).toEqual([
    'populated',
    'stale',
    'incomplete',
    'absent',
  ]);
  expect(rows[2]).toContain('Task 3 — missing wasm source fixtures');
});

describe('Rosetta Code conformance', () => {
  it('requires current textual fixtures and a binary fixture per observation', () => {
    const task = { ...page(1, 11), revision: 11 };
    const test = {
      ...completeInventoryFixture(),
      revision: 11,
      runs: [{ stdout: '' }],
    };
    expect(inventoryProblems([task], new Map()).length).toBe(1);
    expect(inventoryProblems([task], new Map([[1, test]])).length).toBe(0);
    expect(caseProblems({ ...test, revision: 10 }, task)).toEqual([
      'missing contract for the pinned revision',
    ]);
    delete test.sources.python;
    expect(caseProblems(test, task)).toEqual([
      `missing independent source coverage (1/${rosettaTargets.length - 1} non-reference language identifiers)`,
    ]);
    test.sources.python = 'fixture';
    expect(
      caseProblems(
        { ...test, runs: [{ stdout: '', files: { 'folder/input.txt': '' } }] },
        task
      )
    ).toEqual([]);
    expect(
      caseProblems(
        {
          ...test,
          runs: [{ stdout: '', files: { 'folder/../input.txt': '' } }],
        },
        task
      )
    ).toEqual(['missing or malformed behavioral expectations']);
    expect(
      caseProblems({ ...test, runs: [{ stdout: '' }, { stdout: '' }] }, task)
    ).toEqual([
      'missing wasm source fixtures',
      'missing jvm-class source fixtures',
    ]);
  });

  it('rejects a native output that differs even when both readers agree', () => {
    const test = { source: 'source', runs: [{ stdout: 'expected' }] };
    const engine = {
      translate: (source, from, to) =>
        to === 'javascript' ? 'source' : 'target',
      assertMeaning() {},
    };
    const observe = (source, id) => ({
      stdout: id === 'javascript' ? 'expected' : 'wrong',
      files: [],
    });
    expect(() => verifyPair(test, 'python', engine, observe)).toThrow(
      'stdout differs'
    );
  });

  it('checks original binary output independently of agreeing decoders', () => {
    const task = { title: 'Binary output' };
    const test = {
      source: 'source',
      runs: [{ stdout: 'expected' }],
      binaries: greeting.binaries,
    };
    const engine = {
      name: 'engine',
      binary: () => 'source',
      assertMeaning() {},
    };
    const observed = [];
    const observe = (source, target) => {
      observed.push([target, typeof source]);
      return {
        stdout: target === 'wasm' ? 'wrong' : 'expected',
        files: [],
      };
    };
    const problems = [];
    verifyContract(
      test,
      task,
      [engine, engine],
      (problem) => problems.push(problem),
      [],
      { observe }
    );
    expect(observed.filter(([target]) => target !== 'javascript')).toEqual([
      ['wasm', 'object'],
      ['jvm-class', 'object'],
    ]);
    expect(problems).toEqual([
      'Binary output / native wasm reference behavior: stdout differs:\nwrong',
    ]);
  });

  it('checks binary translation against the ontology of the independent bytes', () => {
    const task = { title: 'Independent binary' };
    const test = {
      source: 'text reference',
      runs: [{ stdout: 'expected' }],
      binaries: greeting.binaries,
    };
    const engine = {
      name: 'engine',
      binary: () => 'binary translation',
      assertMeaning(source, translation, from) {
        expect(source).toEqual(
          Buffer.from(greeting.binaries[from][0], 'base64')
        );
        expect(translation).toBe('binary translation');
      },
    };
    const observe = () => ({ stdout: 'expected', files: [] });
    const problems = [];
    verifyContract(
      test,
      task,
      [engine],
      (problem) => problems.push(problem),
      [],
      { observe }
    );
    expect(problems).toEqual([]);
  });

  it('requires independently written input even when generated Python reads back', () => {
    const test = {
      source: 'source',
      sources: { python: 'idiomatic Python' },
      runs: [{ stdout: 'expected' }],
    };
    const engine = {
      translate(source, from, to) {
        if (from === 'python' && source === test.sources.python) {
          throw new Error('Unsupported syntax in the Python reader');
        }
        return to === 'javascript' ? 'source' : 'generated Python';
      },
      assertMeaning() {},
    };
    const observe = () => ({ stdout: 'expected', files: [] });
    expect(() => verifyPair(test, 'python', engine, observe)).not.toThrow();
    expect(() => verifySource(test, 'python', engine, observe)).toThrow(
      'Unsupported syntax in the Python reader'
    );
    expect(() => verifySource(test, 'python@2', engine, observe)).toThrow(
      'Missing independent python@2 source fixture'
    );
  });
});

it('runs one checked translation per leg and propagates independent input failures', () => {
  const calls = [];
  const observed = [];
  const test = {
    source: 'original',
    sources: { python: 'independent' },
    runs: [{ stdout: 'expected' }],
  };
  const engine = {
    translateChecked(source, from, to) {
      calls.push([source, from, to]);
      if (source === 'independent') {
        throw new Error('Ontology read-back differs');
      }
      return to === 'python' ? 'outbound' : 'inbound';
    },
  };
  const observe = (source) => {
    observed.push(source);
    return { stdout: 'expected', files: [] };
  };
  verifyPair(test, 'python', engine, observe);
  expect(() => verifySource(test, 'python', engine, observe)).toThrow(
    'Ontology read-back differs'
  );
  expect(calls).toEqual([
    ['original', 'javascript', 'python'],
    ['outbound', 'python', 'javascript'],
    ['independent', 'python', 'javascript'],
  ]);
  expect(observed).toEqual(['inbound', 'outbound']);
});

it('decodes identical binary runs once while checking each input in order', () => {
  const fixtures = ['first', 'second', 'third', 'last'];
  const [a] = greeting.binaries.wasm;
  const [b] = empty.binaries.wasm;
  const test = {
    source: 'text reference',
    runs: fixtures.map((input) => ({ input, stdout: input })),
    binaries: { wasm: [a, a, b, a] },
  };
  const decoded = [];
  const observed = [];
  const engine = {
    name: 'engine',
    binary: (sample) => {
      decoded.push(sample.toString('base64'));
      return 'translated';
    },
    assertMeaning() {},
  };
  const observe = (source, target, { input }) => {
    if (target === 'wasm' || source === 'translated') {
      observed.push([target, input]);
    }
    return { stdout: input, files: [] };
  };
  const problems = [];
  verifyContract(
    test,
    { title: 'Reused binary' },
    [engine],
    (problem) => problems.push(problem),
    [],
    { observe, formats: ['wasm'] }
  );
  expect(problems).toEqual([]);
  expect(decoded).toEqual([a, b, a]);
  expect(observed).toEqual(
    ['wasm', 'javascript'].flatMap((target) =>
      fixtures.map((input) => [target, input])
    )
  );
});

describe('Rosetta Code filesystem observations', () => {
  test('provisions an absolute test root and checks empty directories and missing entries', () => {
    const run = {
      rootArgument: true,
      directories: ['docs', 'root/docs'],
      files: { "root/`Abdu'l-Bahá.txt": 'x' },
      emptyDirectories: ['docs', 'root/new'],
      absent: ['root/docs'],
      stdout: '',
    };
    const source = `const fs = require('node:fs');
const root = process.argv[2];
if (!require('node:path').isAbsolute(root) || fs.readFileSync(root + "\`Abdu'l-Bahá.txt", 'utf8') !== 'x') {
  throw new Error('test root missing');
}
fs.renameSync(root + 'docs', root + 'new');`;
    assertBehavior(observeProgram, source, 'javascript', [run]);
    expect(() =>
      assertBehavior(observeProgram, '', 'javascript', [
        { ...run, emptyDirectories: [] },
      ])
    ).toThrow('expected absent path');
    expect(() =>
      assertBehavior(observeProgram, source, 'javascript', [
        { ...run, emptyDirectories: ['root'] },
      ])
    ).toThrow('expected empty directory');
  });

  test('checks symbolic links after running the program, including dangling links', () => {
    const run = {
      files: { 'nested/.hidden': 'original' },
      symlinks: { visible: 'nested/.hidden', broken: 'nothing' },
      stdout: 'original\n',
    };
    const source = `const fs = require('node:fs');
console.log(fs.readFileSync('visible', 'utf8'));`;
    assertBehavior(observeProgram, source, 'javascript', [run]);
    for (const change of [
      "fs.unlinkSync('broken'); fs.writeFileSync('broken', '');",
      "fs.unlinkSync('visible'); fs.symlinkSync('other', 'visible');",
    ]) {
      expect(() =>
        assertBehavior(observeProgram, source + change, 'javascript', [run])
      ).toThrow('expected symbolic link');
    }
  });

  it('rejects invalid setup and observation paths before native execution', () => {
    const task = { ...page(1, 11), revision: 11 };
    const problem = 'missing or malformed behavioral expectations';
    for (const extra of [
      { rootArgument: '/' },
      { directories: ['../outside'] },
      { emptyDirectories: ['/docs'] },
      { absent: ['root/..'] },
      { absent: 'docs' },
      { directories: ['.'] },
      { symlinks: { '../outside': 'safe' } },
      { symlinks: { link: '/outside' } },
      { symlinks: { link: 'a/../outside' } },
      { symlinks: { link: 7 } },
      { symlinks: [] },
      { symlinks: null },
    ]) {
      expect(
        caseProblems(
          { revision: 11, source: '', runs: [{ stdout: '', ...extra }] },
          task
        )
      ).toContain(problem);
    }
  });
});

it('assigns every noninteger page to exactly one active CI shard', async () => {
  const read = (name) =>
    readFile(new URL(`../../${name}`, import.meta.url), 'utf8');
  const matrix = await read('.github/workflows/cross-language.yml');
  const script = await read('scripts/check-cross-language.sh');
  expect(
    script.split(
      'LUA="${LUA:-lua5.4}" bun scripts/check-rosetta.mjs probe-priority'
    ).length
  ).toBe(3);
  const groups = [...matrix.matchAll(/- group: rosetta-priority-(\d+)/gu)].map(
    (match) => match[1]
  );
  expect(groups).toEqual(Array.from({ length: 48 }, (_, i) => String(i + 1)));
  expect(script).toContain(
    'rosetta-priority-[1-9]|rosetta-priority-[123][0-9]|rosetta-priority-4[0-8])'
  );
  expect(script).toContain('probe-priority "$translator" "${phase##*-}/48"');
  const { tasks: integers } =
    await import('../../examples/rosetta/integer-search/tasks.mjs');
  const files = await readdir(
    new URL('../../examples/rosetta/', import.meta.url)
  );
  const contracts = new Set(
    files
      .filter((file) => /^\d+\.json$/u.test(file))
      .map((file) => Number(file.slice(0, -5)))
  );
  const pages = remainingTasks(await readCatalog(), contracts, integers);
  expect(selectPriorityShard(pages)).toEqual(pages);
  const ids = pages.map(({ pageid }) => pageid);
  const assigned = groups.flatMap((index) => {
    const shard = selectPriorityShard(pages, `${index}/${groups.length}`);
    assert(
      shard.length <= 24,
      `priority shard ${index} has ${shard.length} tasks`
    );
    const cost = shard.reduce((sum, page) => sum + prioritySeconds(page), 0);
    assert(cost < 966, `priority shard ${index} estimates ${cost} seconds`);
    return shard.map(({ pageid }) => pageid);
  });
  expect(assigned.sort((a, b) => a - b)).toEqual(ids.sort((a, b) => a - b));
});
