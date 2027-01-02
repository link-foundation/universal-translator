// Select a small set of pinned program_test inputs for local native replays.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  checkPrograms,
  stagePrograms,
} from '../../scripts/check-rattle-language.mjs';

const root = realpathSync(join(process.env.RATTLE_LIBRARY, '..'));
const rules = JSON.parse(
  execFileSync('python3', ['scripts/rattle-language-inputs.py', root])
);
if (process.env.FREESTANDING === '1') {
  for (const rule of rules) {
    rule.uses_core = false;
  }
}
const names = new Set(process.argv.slice(2));
const cases = rules.filter((rule) => !rule.binary || names.has(rule.name));
const stage = names.size === 1 && names.has('--stage');
if (
  !stage &&
  (!names.size || cases.filter((rule) => rule.binary).length !== names.size)
) {
  throw new Error('Choose unique binary target names from the pinned suite');
}
const work = mkdtempSync(join(tmpdir(), 'rattle-language-'));
try {
  if (stage) {
    const { sources } = stagePrograms(root, work, rules);
    console.log(
      sources.size,
      'crates staged,',
      rules.filter((rule) => rule.binary).length,
      'programs. No execution.'
    );
  } else {
    checkPrograms(root, work, cases);
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
