import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runs, source } from '../issue-57-session/character-samples.mjs';
import {
  checkedTranslation,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';
import { compileAgda } from '../../examples/programs/agda-source.mjs';

const engine = process.env.UT_RUST
  ? rustEngine(process.env.UT_RUST)
  : javascriptEngine();
const cwd = mkdtempSync(join(tmpdir(), 'ut-agda-input-'));
try {
  compileAgda(cwd, checkedTranslation(engine, source, 'javascript', 'agda'));
  for (const { input, stdout } of runs) {
    const actual = execFileSync('./agda', [], { cwd, input, encoding: 'utf8' });
    assert.equal(actual, stdout);
  }
  console.log('ok', engine.name, 'Agda character input');
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
