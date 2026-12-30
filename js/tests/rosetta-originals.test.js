import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { gunzipSync } from 'node:zlib';
import { describe, it } from 'test-anywhere';

import { downloadOriginal } from '../../experiments/issue-89/mirror-download.mjs';
import { itUnless, sandboxed } from './helpers/skip.js';
import { observePortableStreams } from '../../experiments/issue-57-session/observe-portable-output.mjs';
import { createTranslator } from '../src/index.js';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';
import { extractSolutions } from '../../scripts/rosetta-code.mjs';

const studies = new URL('../../docs/case-studies/', import.meta.url);

function records(path) {
  return readFileSync(new URL(path, studies), 'utf8')
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line));
}

const catalog = records('issue-57/data/task-catalog.jsonl');
const translator = createTranslator();
const engine = javascriptEngine(translator);

function pinnedTask(pageid, revision) {
  const page = catalog.find((entry) => entry.pageid === pageid);
  assert.equal(page.revision, revision);
  assert.ok(page.categories.includes('Programming_Tasks'));
  const task = JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${pageid}.json`, import.meta.url),
      'utf8'
    )
  );
  assert.equal(task.revision, revision);
  return task;
}

// The page digests come from the archived Issue 57 pinned source catalog.
function archivedSolutions(revision) {
  const archive = new URL(
    // eslint-disable-next-line local/no-changelog-comments -- literal archive path
    `issue-57/data/2026-12-07-continuation/rosetta-revision-${revision}.wikitext.gz`,
    studies
  );
  const wiki = gunzipSync(readFileSync(archive), { maxOutputLength: 300000 });
  return {
    sha1: createHash('sha1').update(wiki).digest('hex'),
    originals: extractSolutions(wiki.toString('utf8')),
  };
}

function archivedTask(pageid, revision, sha1) {
  const task = pinnedTask(pageid, revision);
  const archive = archivedSolutions(revision);
  assert.equal(archive.sha1, sha1);
  return { task, originals: archive.originals };
}

function roundTrip(source, language, expected) {
  const pivot = language === 'javascript' ? 'python' : 'javascript';
  const translated = checkedTranslation(engine, source, language, pivot);
  const back = checkedTranslation(engine, translated, pivot, language);
  if (!translationOnly && expected) {
    const observe = (text, from) =>
      observePortableStreams(translator.toMeta(text, from));
    const streams = { stderr: '', ...expected };
    assert.deepEqual(observe(source, language), streams, language);
    assert.deepEqual(observe(translated, pivot), streams, pivot);
    assert.deepEqual(observe(back, language), streams, language);
  }
}

function checkLoop({ task, originals }, languages) {
  assert.equal(task.runs.length, 1);
  for (const language of languages) {
    roundTrip(originals[language][0], language, task.runs[0]);
  }
}

// Source digests from the matching page, revision and language in the
// Issue 57 published directions archive. Its blocks lack the fixture's
// final file newline. No other whitespace or spelling changes are allowed.
function checkBlock(pageid, revision, language, sha256) {
  const task = pinnedTask(pageid, revision);
  const file = language === 'javascript' ? task.source : task.sources[language];
  assert.ok(file.endsWith('\n'));
  const source = file.slice(0, -1);
  assert.equal(createHash('sha256').update(source).digest('hex'), sha256);
  assert.equal(task.runs.length, 1);
  roundTrip(source, language, task.runs[0]);
}

function checkArchivedNativeBlocks(verified) {
  const blocks = JSON.parse(
    readFileSync(
      new URL(
        '../../experiments/issue-89/original-blocks.json',
        import.meta.url
      ),
      'utf8'
    )
  );
  const expected = new Map([
    [1175, '1\n2\n3\n4\n5\n6\n'],
    [1185, '1, 2, 3, 4, 5\n6, 7, 8, 9, 10\n\n'],
    [8845, '1\n15\n15\n29\n29\n'],
  ]);
  const digest = (program) =>
    createHash('sha256').update(program).digest('hex');
  assert.deepEqual(
    blocks.map(({ pageid }) => pageid),
    [...expected.keys()]
  );
  for (const row of blocks) {
    const { pageid, revision, language, index } = row;
    pinnedTask(pageid, revision);
    const { originals } = archivedSolutions(revision);
    const program = originals[language][index];
    const translated = translator.translate(program, language, language);
    const streams = { status: 0, stdout: expected.get(pageid), stderr: '' };
    assert.match(row.baselineError, /^(Unexpected|Expected) .+ \(line \d+\)$/);
    assert.deepEqual(row.original, { sha256: digest(program), ...streams });
    assert.deepEqual(row.javascript, {
      sha256: digest(translated),
      ...streams,
    });
    assert.deepEqual(row.rust, row.javascript);
    verified.add(pageid);
  }
}

function checkNativeRegressions(verified) {
  const rows = JSON.parse(
    readFileSync(
      new URL(
        '../../experiments/issue-89/original-identifiers.json',
        import.meta.url
      ),
      'utf8'
    )
  );
  const digest = (source) => createHash('sha256').update(source).digest('hex');
  assert.deepEqual(
    rows.map(({ pageid, revision, language, pivot }) => [
      pageid,
      revision,
      language,
      pivot,
    ]),
    [
      [6667, 415689, 'rust', 'rust'],
      [7485, 415862, 'python', 'ruby'],
    ]
  );
  for (const row of rows) {
    const {
      pageid,
      revision,
      language,
      pivot,
      original,
      baseline,
      javascript,
      rust,
    } = row;
    const task = pinnedTask(pageid, revision);
    const source = task.sources[language].slice(0, -1);
    const expected = { status: 0, stderr: '', stdout: task.runs[0].stdout };
    assert.deepEqual(original, { ...expected, sha256: digest(source) });
    let written = translator.translate(source, language, pivot);
    if (pageid === 7485) {
      assert.deepEqual(javascript.intermediate, {
        ...expected,
        sha256: digest(written),
      });
      assert.deepEqual(baseline.intermediate, javascript.intermediate);
      written = translator.translate(written, pivot, language);
    } else {
      assert.equal(
        original.sha256,
        '45ba0a0c95fb74e4f9f8b16a16cd97d4621d640f9e74d93cef1374e46b422c1d'
      );
    }
    assert.deepEqual(javascript.result, {
      ...expected,
      sha256: digest(written),
    });
    assert.deepEqual(rust, javascript);
    assert.equal(baseline.result.status, 0);
    assert.equal(baseline.result.stderr, '');
    assert.equal(
      baseline.result.stdout,
      pageid === 7485
        ? 'Goodbye, World!\n'
        : 'The three dogs are named Bernie, Bernie and Bernie.\n'
    );
    verified.add(pageid);
  }
}

function checkPublishedMirror(verified) {
  const rows = JSON.parse(
    readFileSync(
      new URL(
        '../../experiments/issue-89/original-mirror.json',
        import.meta.url
      ),
      'utf8'
    )
  );
  const extended = JSON.parse(
    readFileSync(
      new URL(
        '../../experiments/issue-89/original-extended.json',
        import.meta.url
      ),
      'utf8'
    )
  );
  const archive = new URL(
    // eslint-disable-next-line local/no-changelog-comments -- literal archive path
    'issue-57/data/2026-12-20/published-directions.jsonl.gz',
    studies
  );
  const published = new Map(
    gunzipSync(readFileSync(archive), { maxOutputLength: 2000000 })
      .toString('utf8')
      .trim()
      .split('\n')
      .map((line) => {
        const record = JSON.parse(line);
        return [record.pageid, record];
      })
  );
  const outputs = publishedOutputs();
  const combined = [...rows, ...extended];
  assert.deepEqual(
    combined.map((row) => row.pageid),
    [...outputs.keys()]
  );
  for (const row of combined) {
    checkPublishedResult(row, verified, published, outputs);
  }
}

function publishedOutputs() {
  return new Map([
    [780, '133\n'],
    [977, '1.6439345666815615\n'],
    [1170, '*<br>**<br>***<br>****<br>*****<br>'],
    [1172, '512\n256\n128\n64\n32\n16\n8\n4\n2\n1\n'],
    [1173, 'alpha\nbeta\ngamma\ndelta\n'],
    [1181, '10\n9\n8\n7\n6\n5\n4\n3\n2\n1\n0\n'],
    [1182, '|a|CBa|edoc attesoR\n'],
    [1331, '6402373705728000\n'],
    [5330, 'false,true,true,false,false,true\n'],
    [
      6328,
      `[\n  ${Array.from({ length: 11 }, (_, i) => -1 + i / 10).join(
        ',\n  '
      )}\n]\n`,
    ],
    [1341, '[6, 28, 496, 8128]\n'],
    [2331, '2, 4, 6, 8, who do we appreciate?\n'],
    [781, '2.3\n0.0\n'],
    [149, '2,4\n'],
    [245, 'second,third\n'],
    [
      250,
      "[\n  'left -> right',\n  'left -> mid',\n  'right -> mid',\n  'left -> right',\n  'mid -> left',\n  'mid -> right',\n  'left -> right'\n]\n",
    ],
    [344, 'strings sample sorted Here some are be to\n'],
    [552, '-12,0,6\n'],
    [560, '[[],[1],[1,3,10,11,15,19],[-1,2,2]]\n'],
    [
      563,
      `${Array.from({ length: 100 }, (_, i) => {
        const n = i + 1;
        return (n % 3 === 0 ? 'Fizz' : '') + (n % 5 === 0 ? 'Buzz' : '') || n;
      }).join('\n')}\n`,
    ],
    [564, '[\n   1,  4,  9, 16,  25,\n  36, 49, 64, 81, 100\n]\n'],
    [594, 'false,8,3,true\n'],
    [612, '[0,1,null,2]\n'],
    [634, 'αβγδ 中间来点中文 🐫 אבגד\n'],
    [748, '15 120\n'],
    [953, '0\nInfinity,-Infinity,4\n'],
    [1022, '0,1,1,2,21,144\n'],
    [1130, '[[1,3],[1,4],[2,4],[1,2,4],[1,3,4]]\n'],
    [1219, '4\n3\n5\n6\n4\n3\n4\n3\n5\nRosetta\nCode\nIs\nAwesome!\n'],
    [
      1228,
      '[[],[1],[2],[1,2],[3],[1,3],[2,3],[1,2,3],[4],[1,4],[2,4],[1,2,4],[3,4],[1,3,4],[2,3,4],[1,2,3,4]]\n',
    ],
    [
      1357,
      '[\n  <1 empty item>, 2,\n  3,              5,\n  6,              7,\n  8,              10,\n  11,             12,\n  13,             14,\n  15,             17,\n  18,             19,\n  20,             21,\n  22,             23,\n  24,             26,\n  27\n]\n',
    ],
    [1473, '[[],[5],[-2,0,1,3,3]]\n'],
    [1914, '1,1,6,720,3628800\n'],
    [1990, '|AAABAA\n'],
    [2478, 'aA1\nbB2\ncC3\n\n'],
    [2641, '1,2,3,4,5,6\n'],
    [3026, "[ 'DBAC' ]\n"],
    [3160, '[ false, true ]\n'],
    [3839, '6.2048368229954285\n'],
    [
      5877,
      '[["Aardvarks","eat","ants"],["Aardvarks","ants","eat"],["eat","Aardvarks","ants"],["eat","ants","Aardvarks"],["ants","Aardvarks","eat"],["ants","eat","Aardvarks"]]\n',
    ],
    [6686, '[\n  7, 0, 5, 4,\n  3, 2, 1, 6\n]\n'],
    [6688, '1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 '],
    [7241, 'Sh ws  soul strppr. Sh took my hrt!\n'],
    [7255, 'false,true,true,false,true,true,true,false\n'],
    [7293, '2,3,0\n'],
    [7434, '1,4,9\n'],
    [7461, '9\n'],
    [7977, '1,1,2,4,242\n'],
    [8617, 'f77f7b8bdea56bc51ab7fd91c3f73aeb60b80d678e2f26bb3d8829ee1d2eef62'],
    [8727, '8d43ea37e860b1a09fe4931d64a74d16c1e53ed422db5a6841a3b241ea1fa1de'],
    [9083, '3628800,3840,280,120\n'],
    [
      9224,
      '123 123\n12345 234\n1234567 345\n987654321 654\n10001 000\n-10001 000\n-123 123\n-100 100\n100 100\n-12345 234\n',
    ],
    [9566, '0,23,60,233168\n'],
    [
      10409,
      'lasrever esarhp edoc attesor\nattesor edoc esarhp lasrever\nreversal phrase code rosetta\n',
    ],
    [10466, 'Deficient:15043, Perfect:4, Abundant:4953<br>'],
    [10486, '2x3x4=24\n'],
    [10539, 'true,true,false,true\n'],
    [11415, '1. first\n2. second\n3. third\n\n'],
    [11650, 'b3b61f5464bd2d050804f2313692b6243d30c58b876c4c9a119a92055582a2e5'],
  ]);
}

function checkPublishedResult(row, verified, published, outputs) {
  const { pageid, revision, title, original } = row;
  assert.equal(verified.has(pageid), [780, 1182, 1331].includes(pageid), title);
  const page = catalog.find((entry) => entry.pageid === pageid);
  assert.equal(page.title, title);
  assert.equal(page.revision, revision);
  assert.ok(page.categories.includes('Programming_Tasks'));
  const record = published.get(pageid);
  assert.equal(record.revision, revision);
  assert.ok(
    record.groups.some((group) =>
      group.programs.some(
        (p) =>
          p.from === (row.language ?? 'javascript') &&
          p.sha256 === original.sha256
      )
    ),
    title
  );
  if (pageid === 1914) {
    assert.equal(
      row.baselineError,
      'Only named functions can be called (line 0)'
    );
  } else if ([9566, 11415].includes(pageid)) {
    assert.equal(row.baselineError, 'Cannot emit Function as a statement');
  } else {
    assert.match(row.baselineError, /^(Expected|Unexpected) .+ \(line \d+\)$/);
  }
  for (const { sha256, ...streams } of [original, row.javascript, row.rust]) {
    assert.match(sha256, /^[a-f0-9]{64}$/);
    assert.deepEqual(streams, {
      status: 0,
      ...([8617, 8727, 11650].includes(pageid)
        ? { stdoutSha256: outputs.get(pageid) }
        : { stdout: outputs.get(pageid) }),
      stderr:
        pageid === 9224
          ? '1: Invalid length 1\n2: Invalid length 1\n-1: Invalid length 1\n-10: Invalid length 2\n2002: Invalid length 4\n-2002: Invalid length 4\n0: Invalid length 1\n'
          : '',
    });
  }
  verified.add(pageid);
}

describe('Rosetta Code mirror', () => {
  itUnless(sandboxed)(
    'mirror retries a temporary outage but rejects a missing source',
    async () => {
      let requests = 0;
      const server = createServer((_request, response) => {
        requests += 1;
        if (requests === 1) {
          response.writeHead(503).end('temporarily unavailable');
        } else if (requests === 3) {
          response.writeHead(404).end('missing');
        } else {
          response.end('print(1)\n');
        }
      });
      try {
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        const url = `http://127.0.0.1:${server.address().port}/source.py`;
        assert.equal(await downloadOriginal(url), 'print(1)\n');
        await assert.rejects(downloadOriginal(url));
        assert.equal(requests, 3);
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
    }
  );
});

describe('Original Rosetta Code evidence', () => {
  it('counts historical native results once per page across engines, sources and routes', () => {
    const pages = new Map(catalog.map(({ title, pageid }) => [title, pageid]));
    const native = (file) => records(`issue-16/logs/${file}`);
    const results = [
      // The two single-task logs omit titles. See issue-16/ROSETTA-CODE.md.
      ...native('ascending-primes-native.txt').map((row) => ({
        title: 'Ascending primes',
        revid: 419038,
        ...row,
      })),
      ...native('rosetta-c-stdio.txt').map((row) => ({
        title: 'Copy stdin to stdout',
        ...row,
      })),
      ...native('rosetta-containers-native.txt'),
      ...native('rosetta-initializer-native.jsonl'),
      ...native('rosetta-rust-print-native.txt').filter(
        ({ title }) => title === 'String interpolation (included)'
      ),
    ];
    const observations = (name) =>
      results
        .filter(({ engine }) => engine === name)
        .map((row) => ({ ...row, engine: undefined }));
    const pairs = observations('JavaScript');
    assert.deepEqual(pairs, observations('Rust'));
    assert.equal(pairs.length, 42);
    for (const row of pairs) {
      assert.ok(pages.has(row.title), row.title);
      assert.ok(row.revid && row.sourceSha256);
      assert.ok(
        row.stdout || row.assertions || row.observed || row.bytes,
        row.title
      );
    }
    assert.equal(new Set(pairs.map((row) => row.sourceSha256)).size, 40);
    const verified = new Set(pairs.map((row) => pages.get(row.title)));
    assert.equal(verified.size, 39);

    const task = pinnedTask(1623, 413243);
    const nativeStreams = JSON.parse(
      readFileSync(
        new URL(
          '../../experiments/issue-89/original-streams.json',
          import.meta.url
        ),
        'utf8'
      )
    );
    const { original, baseline, javascript, rust } = nativeStreams;
    const source = task.sources.python.slice(0, -1);
    assert.deepEqual(original, { program: source, status: 0, ...task.runs[0] });
    assert.deepEqual(baseline, {
      program: 'print("Goodbye, World!")\n',
      status: 0,
      stdout: original.stderr,
      stderr: '',
    });
    assert.deepEqual(javascript, {
      ...original,
      program: translator.translate(source, 'python', 'python'),
    });
    assert.deepEqual(rust, javascript);
    verified.add(1623);
    assert.equal(verified.size, 40);

    checkArchivedNativeBlocks(verified);
    assert.equal(verified.size, 43);
    checkNativeRegressions(verified);
    assert.equal(verified.size, 45);
    checkPublishedMirror(verified);
    assert.equal(verified.size, 101);
  });

  it('checks Hello world/Text, Standard error and Newline omission independently', () => {
    checkBlock(
      19,
      420471,
      'python',
      '720ad93a070ca1889b939d639e469171d3020b6b9b79b31323354da0a3ef23f4'
    );
    checkBlock(
      1623,
      413243,
      'python',
      '307adcf470b273d77c6db5d1388a9bf990937412f18ed430f067540414716a9c'
    );
    checkBlock(
      7485,
      415862,
      'python',
      '197274f37f2d8ee49de7de010750c44a0da1506884aaee432fb5babdf323bbc7'
    );
    checkBlock(
      7485,
      415862,
      'javascript',
      'f840ca85942aed10963d9f8543dab6cbb127e01e4eae5f189bbb12a2c698a3a5'
    );
  });

  it('checks two original Loops/Do-while blocks against the task output', () => {
    const page = archivedTask(
      1175,
      419876,
      '085874558ffe0102300b5a04d5e8b2e3298b20fe'
    );
    checkLoop(page, ['c', 'csharp']);
  });

  it('checks fourteen original Loops/Continue blocks against the task output', () => {
    const page = archivedTask(
      1185,
      418313,
      '0155c29482da3131a9c0a82b6cf96c8c4e1c9d42'
    );
    const matches = [
      'd',
      'go',
      'groovy',
      'julia',
      'kotlin',
      'nim',
      'r',
      'swift',
    ];
    for (const language of matches) {
      assert.equal(
        page.originals[language][0],
        page.task.sources[language],
        language
      );
    }
    checkLoop(page, [
      ...matches,
      'c',
      'cpp',
      'csharp',
      'java',
      'python',
      'rust',
    ]);
  });

  it('reads back the original TypeScript Sum digits of an integer block via JavaScript', () => {
    const page = archivedTask(
      8845,
      420382,
      'a333190b80dd07edaed1805f3280b9d241efe5f9'
    );
    roundTrip(page.originals.typescript[0], 'typescript');
  });
});
