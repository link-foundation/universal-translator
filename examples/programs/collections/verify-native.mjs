import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import collectionRegistry from '../../../data/collection-targets.json' with { type: 'json' };
import { createTranslator } from '../../../js/src/index.js';
import {
  available,
  collectionTasks,
  extensions,
  libraryFiles,
  runners,
} from '../verify-native.mjs';

const directory = dirname(fileURLToPath(import.meta.url));
const libraries = resolve(directory, '../../../common-library');
const baseTargets = ['javascript', 'typescript', 'python', 'ruby', 'rust'];
const collectionTargets = process.argv.includes('--all-collections')
  ? Object.keys(collectionRegistry).filter(
      (id) => id === 'typescript' || available(runners[id].tool)
    )
  : baseTargets;
const extraArrayTargets = [
  'swift',
  'nim',
  'bash',
  'objc',
  'fortran',
  'matlab',
  'gml',
];
const [rustBinary] = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith('--'));
const extendedArrays = process.argv.includes('--extended-arrays');
const arrayTargets = extendedArrays
  ? extraArrayTargets
  : [
      ...baseTargets,
      'cpp',
      'go',
      ...extraArrayTargets.filter((target) => available(runners[target].tool)),
    ];
const arrayCases = [
  ['array-growth', '3\n3\n', arrayTargets, false],
  ['empty-array-growth', '1\n3\n', arrayTargets, false, 'rust'],
];
const cases = extendedArrays
  ? arrayCases
  : [
      ['associative-array-creation', '2\n3\n', collectionTargets, true],
      [
        'associative-array-iteration',
        'amber 1\nblue 2\nred 3\n',
        collectionTargets,
        true,
      ],
      ['stack', '2\n2\n1\n0\n', collectionTargets, true],
      ['stack-in-branch', 'one\n', collectionTargets, true],
      ['queue-definition', '1\n1\n2\n0\n', collectionTargets, true],
      ['empty-collections', '0 0 0\n', collectionTargets, true],
      ...arrayCases,
      [
        'numeric-array-arguments',
        '9.25\n7\n0\n8\n',
        ['ada', 'arm64', 'cil', 'gas', 'jvm', 'llvm', 'nasm', 'wat'].filter(
          (target) =>
            (!['gas', 'nasm'].includes(target) || process.arch === 'x64') &&
            available(runners[target].tool)
        ),
        false,
      ],
      [
        'numeric-array-counts',
        '0\n2.25\n23.3125\n7.3125\n8\n',
        ['c', 'objc'].filter((target) => available(runners[target].tool)),
        false,
      ],
      [
        'numeric-array-lengths',
        '2.25\n1.5\n4\n0\n1\n0\n0\n',
        ['c', 'objc', 'pascal'].filter((target) =>
          available(runners[target].tool)
        ),
        false,
      ],
      [
        'numeric-array-assumed-shape',
        '4\n0\n8\n',
        ['fortran'].filter((target) => available(runners[target].tool)),
        false,
      ],
      ['record-write', '9 2\n', ['rust', 'typescript'], false],
      ['record-write', '9 2\n', ['rust'], true],
      [
        'record-sorts',
        'south false 3.5\n',
        ['javascript', 'rust', 'typescript'],
        false,
        'rust',
      ],
    ];

function run(command, args, input) {
  const result = spawnSync(command, args, { input, encoding: 'utf8' });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
}

const translator = createTranslator();
const implementations = [
  [
    'JavaScript',
    (source, from, to, commonLibrary) =>
      translator.translate(source, from, to, {
        commonLibrary,
        allowPartial: false,
      }),
  ],
];
if (rustBinary) {
  const binary = resolve(rustBinary);
  implementations.push([
    'Rust',
    (source, from, to, commonLibrary) =>
      run(
        binary,
        [
          'translate',
          from,
          to,
          '-',
          '--all-or-nothing',
          ...(commonLibrary ? ['--common-library'] : []),
        ],
        source
      ),
  ]);
}

function verify(folder, code, target, expected, commonLibrary) {
  mkdirSync(folder, { recursive: true });
  const library = [];
  if (commonLibrary) {
    for (const name of [libraryFiles[target]].flat()) {
      copyFileSync(join(libraries, name), join(folder, name));
      library.push(join(folder, name));
    }
  }
  const stem = { ada: 'main', java: 'Main' }[target] ?? 'program';
  const output = join(folder, `${stem}${extensions[target]}`);
  writeFileSync(output, code);
  // Node 24 runs the TypeScript surface emitted by this verifier.
  const actual =
    target === 'typescript'
      ? run(process.execPath, [output])
      : runners[target].run(output, library);
  assert.equal(actual, expected, code);
}

const temporary = mkdtempSync(join(tmpdir(), 'translator-collections-'));
try {
  for (const [
    name,
    expected,
    targets,
    commonLibrary,
    from = 'javascript',
  ] of cases) {
    const file = join(
      directory,
      collectionTasks.has(name) ? '..' : '.',
      `${name}${extensions[from]}`
    );
    const source = readFileSync(file, 'utf8');
    if (from === 'javascript') {
      assert.equal(run(process.execPath, [file]), expected, file);
    } else {
      verify(join(temporary, name, 'original'), source, from, expected, false);
    }
    for (const [implementation, translate] of implementations) {
      for (const target of targets) {
        const folder = join(temporary, name, implementation, target);
        const emitted = translate(source, from, target, commonLibrary);
        verify(folder, emitted, target, expected, commonLibrary);
        const recovered = translate(
          emitted,
          target,
          'javascript',
          commonLibrary
        );
        verify(
          join(folder, 'recovered'),
          recovered,
          'javascript',
          expected,
          commonLibrary
        );
        console.log(
          `PASS ${implementation}: ${name} (${from} → ${target} → javascript)`
        );
      }
    }
  }
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
