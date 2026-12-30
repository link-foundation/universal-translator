import { readdirSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { libraryFiles } from './contract-libraries.mjs';
import { ioFixtures } from './io-fixtures.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
export const extensions = {
  javascript: '.js',
  typescript: '.ts',
  python: '.py',
  ruby: '.rb',
  lua: '.lua',
  php: '.php',
  c: '.c',
  cpp: '.cpp',
  csharp: '.cs',
  java: '.java',
  go: '.go',
  rust: '.rs',
  kotlin: '.kt',
  swift: '.swift',
  perl: '.pl',
  dart: '.dart',
  scala: '.scala',
  julia: '.jl',
  r: '.R',
  groovy: '.groovy',
  objc: '.m',
  nim: '.nim',
  d: '.d',
  pascal: '.pas',
  fortran: '.f90',
  ada: '.adb',
  vb: '.vb',
  bash: '.sh',
  // .m is Objective-C's; Octave runs a script with any extension.
  matlab: '.matlab',
  zig: '.zig',
  lean: '.lean',
  rocq: '.v',
  gml: '.gml',
  nasm: '.asm',
  gas: '.s',
  arm64: '.arm64',
  cil: '.il',
  jvm: '.j',
  llvm: '.ll',
  wat: '.wat',
};

const scalaKotlin = new Set(['scala', 'kotlin']);
const groovyDotnet = new Set(['groovy', 'csharp', 'vb']);
const managed = new Set([...scalaKotlin, ...groovyDotnet]);
const targetGroups = new Map([
  ['scala', new Set(['scala'])],
  ['kotlin', new Set(['kotlin'])],
  ['scala-kotlin', scalaKotlin],
  ['groovy-dotnet', groovyDotnet],
  // Keep the combined selection available to existing CLI callers.
  ['jvm-dotnet', managed],
  ['other', new Set(Object.keys(extensions).filter((id) => !managed.has(id)))],
]);

// Derive the complement from the full list so a new target is checked by CI
// without having to update a second list in the workflow.
export function selectTargets({
  targets = Object.keys(extensions),
  group,
  commonLibrary = false,
} = {}) {
  const members = targetGroups.get(group);
  if (group !== undefined && !members) {
    throw new Error(
      `Unknown target group: ${group}; expected ${[...targetGroups.keys()].join(', ')}`
    );
  }
  for (const target of targets) {
    if (!Object.hasOwn(extensions, target)) {
      throw new Error(`Unknown native target: ${target}`);
    }
  }
  return targets.filter(
    (target) =>
      (!members || members.has(target)) &&
      (!commonLibrary || libraryFiles[target])
  );
}

const languageOf = (file) =>
  Object.keys(extensions).find((id) => extensions[id] === extname(file));

export const collectionTasks = new Set([
  'associative-array-creation',
  'associative-array-iteration',
  'stack',
  'queue-definition',
]);

const runtimeTasks = new Set(['concurrent-computing', 'sockets']);

// The JavaScript programs, formal-only fixtures and idiomatic hand-written versions.
export function programFiles({
  callables = true,
  collections = true,
  io = true,
  objects = true,
} = {}) {
  const listed = (directory) =>
    readdirSync(join(folder, directory))
      .filter((file) => languageOf(file) && !file.endsWith('.mjs'))
      .map((file) => ({
        path: join(folder, directory, file),
        file: join(directory, file),
        task: basename(file, extname(file)),
        language: languageOf(file),
      }));
  return [
    ...listed('.').filter(
      ({ task }) =>
        (collections || !collectionTasks.has(task)) &&
        (io || !ioFixtures.has(task))
    ),
    ...listed('hand-written'),
    ...listed('independent'),
    ...(callables ? listed('callables') : []),
    ...(objects ? listed('objects-and-concurrency') : []),
  ];
}

export function referencePrograms(options) {
  return programFiles(options).filter(
    ({ language, task }) => language === 'javascript' || runtimeTasks.has(task)
  );
}

/**
 * The shard that checks a (task, target) pair, by the position of each in
 * its list. The deal starts one shard further along for each task, so a
 * target is checked by every shard in turn: when the number of targets is
 * a multiple of the shards, a target always falls to the same shard, and
 * the slow compilers of a few targets then queue on one worker while the
 * others sit idle.
 */
export const shardOf = (taskIndex, targetIndex, shards) =>
  (taskIndex + targetIndex) % shards;

export { folder, runtimeTasks };
