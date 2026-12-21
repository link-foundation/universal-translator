// Rebuild the fixture recipes without importing a production reader or writer.
import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  controlledFile,
  expand,
} from '../../examples/rosetta/priority/controlled.mjs';

const reader = fileURLToPath(
  new URL('./controlled-python.py', import.meta.url)
);
const lines = execFileSync(process.env.PYTHON ?? 'python3', [reader], {
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
})
  .trimEnd()
  .split('\n');
let count = 0;
const output = `${lines
  .map((line) => {
    const page = JSON.parse(line);
    if (page.unsupported) {
      throw new Error(`Page ${page.pageid}: ${page.unsupported}`);
    }
    const { sources, sha256 } = expand(page.rows);
    count += Object.keys(sources).length;
    return JSON.stringify({ ...page, sha256 });
  })
  .join('\n')}\n`;
if (process.argv[2] === '--check') {
  if ((await readFile(controlledFile, 'utf8')) !== output) {
    throw new Error('Regenerate controlled priority fixtures');
  }
} else {
  await writeFile(controlledFile, output);
}
console.log(
  `${lines.length} priority pages, ${count} independent controlled and ECMAScript inputs`
);
