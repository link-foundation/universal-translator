// Compare the executable Links grammar with the native Lua compiler.
// Only the repository's fixed samples enter the parser. Never run sample code.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import samples from '../../data/grammars/lua/bracket-samples.json' with { type: 'json' };

const workspace = createGrammarWorkspace();
const source = readFileSync(
  new URL('../../data/grammars/lua/grammar.lino', import.meta.url),
  'utf8'
);
workspace.import({ id: 'lua', language: 'lua', format: 'links', source });
for (const { feature, source: sample, contents, level = 0 } of samples) {
  const text = sample.replaceAll('@', '='.repeat(level));
  const result = workspace.parse(text, {
    sourceId: 'lua',
    limits: { maxDepth: 128, stepLimit: 160_000 },
  });
  const native = spawnSync(
    process.env.LUA ?? 'lua5.4',
    ['-e', 'os.exit(load(io.read("*a"), "sample", "t") and 0 or 1)'],
    { input: text }
  );
  if (native.error || ![0, 1].includes(native.status)) {
    throw native.error ?? new Error(native.stderr.toString());
  }
  const exact = reconstructConcrete(result.syntax) === text;
  const ok =
    result.ok === (contents !== null) &&
    result.ok === (native.status === 0) &&
    exact;
  if (!ok) {
    process.exitCode = 1;
  }
  console.log(
    JSON.stringify({
      feature,
      ok,
      exact,
      links: result.ok,
      lua: native.status === 0,
    })
  );
  if (process.env.ROSETTA_VERBOSE === '1') {
    console.error(feature, JSON.stringify(result.tree ?? result.rejection));
  }
}
