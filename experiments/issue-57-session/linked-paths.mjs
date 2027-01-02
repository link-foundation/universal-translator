// Exercise links, directory ordering and file mutations in one temporary tree.
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const [
  rust,
  targets = 'ada,pascal,nim,julia,dart,csharp,csharp@5,vb,kotlin,scala,scala@2.9,groovy,swift,python@2,python@3.5,python@3.12,python@3.13,r,lua,lua@5.1',
] = process.argv.slice(2);
const source = `import { isFile, isDirectory, isSymlink, listDirectory, realPath, fileSize, makeDirectory, removeDirectory, removeFile, renamePath, tryTruncateFile, writeFile } from './common-library.mjs';
const names = listDirectory("tree");
for (const name of names) {
  console.log(name);
}
if (isFile("alias") && isSymlink("alias") && isDirectory("folder")) {
  if (isSymlink("dangling") && !isFile("dangling") && !isDirectory("dangling")) {
    console.log(fileSize("alias"));
  }
}
if (!tryTruncateFile("missing", 0) && !tryTruncateFile("alias", -1)) {
  if (!tryTruncateFile("alias", 5) && !tryTruncateFile("alias", 7)) {
    if (tryTruncateFile("alias", 3)) {
      console.log(fileSize("alias"));
    }
  }
}
const target = realPath("folder/file");
writeFile(target + ".copy", "saved");
makeDirectory("out");
makeDirectory("out");
renamePath("extra", "out/temp");
removeFile("out/temp");
removeDirectory("out");
`;
const runs = [
  {
    files: {
      'tree/.hidden': '',
      'tree/Ａ': '',
      'tree/𐐀': '',
      'tree/file': 'café',
      extra: '',
    },
    symlinks: { folder: 'tree', alias: 'tree/file', dangling: 'missing' },
    absent: ['extra', 'out', 'missing'],
    written: { 'tree/file': 'caf', 'tree/file.copy': 'saved' },
    stdout: '.hidden\nfile\nＡ\n𐐀\n5\n3\n',
  },
];

for (const engine of [
  javascriptEngine(),
  ...(rust && rust !== '-' ? [rustEngine(rust)] : []),
]) {
  for (const target of targets.split(',')) {
    try {
      // A narrowing cast would turn this attempted extension into a one-byte file.
      const program = ['csharp', 'csharp@5', 'kotlin'].includes(target)
        ? source.replace(
            '!tryTruncateFile("alias", 7)',
            '!tryTruncateFile("alias", 7) && !tryTruncateFile("alias", 4294967297)'
          )
        : source;
      verifyPair({ source: program, runs }, target, engine);
      console.log('PASS', engine.name, target);
    } catch (error) {
      console.error('FAIL', engine.name, target, error.stderr || error.message);
      process.exitCode = 1;
    }
  }
}
