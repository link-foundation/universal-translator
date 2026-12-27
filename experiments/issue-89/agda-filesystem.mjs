import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';
import { compileAgda } from '../../examples/programs/agda-source.mjs';

const source = `import { appendFile, isFile, isDirectory, isSymlink, listDirectory, realPath, fileSize, makeDirectory, removeDirectory, removeFile, renamePath, tryTruncateFile, readFile } from './common-library.mjs';
makeDirectory("docs");
makeDirectory("docs");
console.log(isDirectory("docs"));
console.log(isFile("missing"));
console.log(tryTruncateFile("missing", 0));
console.log(isSymlink("link"));
appendFile("docs/𐀀", "é");
appendFile("docs/𐀀", "abc");
appendFile("docs/", "z");
console.log(isFile("link"));
console.log(realPath("link") === realPath("docs/𐀀"));
const names = listDirectory("docs");
console.log(names[0]);
console.log(names[1]);
console.log(fileSize("link"));
console.log(tryTruncateFile("link", 8));
console.log(tryTruncateFile("link", 5));
console.log(tryTruncateFile("link", -1));
console.log(tryTruncateFile("link", 2));
renamePath("docs/𐀀", "new");
console.log(readFile("new"));
removeFile("new");
removeFile("docs/");
removeFile("link");
removeDirectory("docs");
`;
const engine = process.env.UT_RUST
  ? rustEngine(process.env.UT_RUST)
  : javascriptEngine();
const root = mkdtempSync(join(tmpdir(), 'ut-agda-path-'));
try {
  compileAgda(root, checkedTranslation(engine, source, 'javascript', 'agda'));
  const cwd = join(root, 'files');
  mkdirSync(cwd);
  symlinkSync('docs/𐀀', join(cwd, 'link'));
  const actual = execFileSync(join(root, 'agda'), [], {
    cwd,
    encoding: 'utf8',
  });
  assert.equal(
    actual,
    'true\nfalse\nfalse\ntrue\ntrue\ntrue\n\n𐀀\n5\nfalse\nfalse\nfalse\ntrue\né\n'
  );
  assert.deepEqual(readdirSync(cwd), []);
  console.log('ok', engine.name, 'Agda filesystem');
} finally {
  rmSync(root, { recursive: true, force: true });
}
