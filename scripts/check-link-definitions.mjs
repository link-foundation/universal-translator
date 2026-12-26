import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { checkLinkDocument } from './link-policy.mjs';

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
    const diagnostics = checkLinkDocument(path, readFileSync(path, 'utf8'));
    for (const { rule, id, message, start, first } of diagnostics) {
      const prior = first
        ? ` First definition at ${first.line}:${first.column}.`
        : '';
      const name = id === undefined ? '' : ` ${JSON.stringify(id)}`;
      console.error(
        `${path}:${start.line}:${start.column}: ${rule}${name}. ${message}${prior}`
      );
      process.exitCode = 1;
    }
  } catch (error) {
    console.error(`${path}: ${error.message}`);
    process.exitCode = 1;
  }
}
console.log(`Checked link definitions in ${files.length} documents`);
