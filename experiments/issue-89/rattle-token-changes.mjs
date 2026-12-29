// Compare a pinned library checkout to its translated copy. A changed
// inventory points to possible changes that need manual inspection.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { sourceTokens } from '../../js/src/formal/rattle-macros.js';

const [, , source, translation] = process.argv;
if (!source || !translation) {
  throw new Error('Expected pinned and translated library paths');
}
const commentsOnly = process.argv.includes('--comments-only');
const paths = readdirSync(translation, { recursive: true }).filter((p) =>
  p.endsWith('.rt')
);
for (const file of paths.sort()) {
  const diff = new Map();
  for (const [root, delta] of [
    [source, -1],
    [translation, 1],
  ]) {
    for (const [word] of sourceTokens(readFileSync(join(root, file), 'utf8'))) {
      if (/^[(,)]$/u.test(word)) {
        continue;
      }
      if (commentsOnly && !word.startsWith('//') && !word.startsWith('/*')) {
        continue;
      }
      diff.set(word, (diff.get(word) ?? 0) + delta);
    }
  }
  const changes = [...diff].filter(([, count]) => count);
  if (changes.length) {
    console.log(file, JSON.stringify(changes));
  }
}
