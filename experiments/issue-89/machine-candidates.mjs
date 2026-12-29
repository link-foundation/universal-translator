// Locate the first failing stage without executing any candidate.
import { readFileSync } from 'node:fs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import { profiles } from '../../examples/rosetta/priority/verified-recipes.mjs';
import { renderStackWat } from '../../examples/rosetta/priority/wasm-stack.mjs';
import {
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();
const requested = new Set(process.argv.slice(2).map(Number));
for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const { pageid, rows } = JSON.parse(line);
  if (!requested.delete(pageid)) {
    continue;
  }
  const failures = new Map();
  for (const profile of ['llvm', 'jvm', 'cil', 'gas', 'arm64', 'nasm', 'wat']) {
    let stage = 'render';
    try {
      const source =
        profile === 'wat'
          ? renderStackWat(rows)
          : profiles[profile].render(rows);
      stage = 'translate';
      checkedTranslation(engine, source, profile, 'javascript');
    } catch (error) {
      const key = [stage, error.message.split('\n')[0].slice(0, 125)].join(' ');
      const affected = failures.get(key) ?? [];
      affected.push(profile);
      failures.set(key, affected);
    }
  }
  if (!failures.size) {
    console.log(pageid, 'readback passed');
  }
  for (const [error, ids] of failures) {
    console.log(pageid, ids.join(','), error);
  }
}
if (requested.size) {
  throw new Error(`Unknown pages: ${[...requested].join(',')}`);
}
