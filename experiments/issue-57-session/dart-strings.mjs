// Compare syntax only. Dart's formatter parses without running sample code.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import samples from '../../data/grammars/dart/string-samples.json' with { type: 'json' };

const workspace = createGrammarWorkspace();
const source = readFileSync(
  new URL('../../data/grammars/dart/grammar.lino', import.meta.url),
  'utf8'
);
workspace.import({ id: 'dart', language: 'dart', format: 'links', source });
for (const { feature, source: text, ok } of samples) {
  const result = workspace.parse(text, {
    sourceId: 'dart',
    limits: { maxDepth: 128, stepLimit: 160_000 },
  });
  const native = spawnSync('dart', ['format', '--output=none'], {
    env: { ...process.env, DART_SUPPRESS_ANALYTICS: 'true' },
    encoding: 'utf8',
    input: text,
  });
  const parsed = native.status === 0;
  if (!parsed && !native.stderr?.includes('could not be parsed')) {
    throw native.error ?? new Error(native.stderr);
  }
  const exact = reconstructConcrete(result.syntax) === text;
  if (result.ok !== ok || parsed !== ok || !exact) {
    process.exitCode = 1;
    console.error(native.stderr);
  }
  console.log(
    JSON.stringify({
      feature,
      expected: ok,
      exact,
      links: result.ok,
      dart: parsed,
    })
  );
}
