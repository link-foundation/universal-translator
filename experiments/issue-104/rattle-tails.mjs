// Compare actual return keywords, excluding comments and quoted strings.
// Stage the same validated sources and vendor links as the native proof jobs.
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sourceTokens } from '../../js/src/formal/rattle-macros.js';
import { stagePrograms } from '../../scripts/check-rattle-language.mjs';

function returns(path) {
  let count = 0;
  for (const [word] of sourceTokens(readFileSync(path, 'utf8'))) {
    if (word === 'return') {
      count++;
    }
  }
  return count;
}

const root = realpathSync(join(process.env.RATTLE_LIBRARY, '..'));
const libraries = JSON.parse(
  execFileSync('python3', ['scripts/rattle-language-inputs.py', root])
).filter((rule) => rule.package.startsWith('library/'));
const work = mkdtempSync(join(tmpdir(), 'rattle-tails-'));
try {
  stagePrograms(root, work, libraries);
  let changed = 0;
  let total = 0;
  let extra = 0;
  for (const path of readdirSync(join(work, 'library'), { recursive: true })) {
    if (!/\.r[ts]$/u.test(path)) {
      continue;
    }
    total++;
    const input = returns(join(root, 'library', path));
    const output = returns(join(work, 'library', path));
    if (input !== output) {
      changed++;
      extra += output - input;
      if (process.env.RATTLE_VERBOSE === '1') {
        console.error(path, input, '->', output);
      }
    }
  }
  console.log(
    libraries.length,
    'libraries,',
    total,
    'modules,',
    changed,
    'with changed return counts, net change',
    extra
  );
  if (!total || changed) {
    process.exitCode = 1;
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
