// The grammar accepts a forest. Graph resolution also requires a single
// definition per decoded ID throughout one document, including nested links.
// Match links-notation's resolveReferences on our pinned, older parser.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkDefinitions, parseLinks } from '../js/src/meta/links.js';

const files = process.argv.slice(2);
if (!files.length) {
  files.push(
    ...execFileSync('git', ['ls-files', '-z', '*.lino'], {
      encoding: 'utf8',
    })
      .split('\0')
      .filter(Boolean)
  );
}

for (const path of files) {
  try {
    checkDefinitions(parseLinks(readFileSync(path, 'utf8')));
  } catch (error) {
    console.error(`${path}: ${error.message}`);
    process.exitCode = 1;
  }
}
console.log(`Checked link definitions in ${files.length} documents`);
