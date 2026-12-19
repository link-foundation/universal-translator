import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { Script } from 'node:vm';
import { stripTypeScriptTypes } from 'node:module';
import {
  composeEcmaScriptGrammar,
  importEcmaScriptGrammar,
} from '../../scripts/ecmascript-tree-sitter-grammar.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import {
  importTreeSitterNative,
  renderTreeSitterNative,
} from '../../scripts/tree-sitter-native.mjs';
import samples from '../../data/grammars/javascript/scanner-samples.json' with { type: 'json' };

const [directory] = process.argv.slice(2);
let failures = 0;
for (const language of ['javascript', 'typescript']) {
  const source = readFileSync(
    join(directory, language, 'grammar.json'),
    'utf8'
  );
  const workspace = createGrammarWorkspace();
  const native = importTreeSitterNative(source);
  const { links, report } = await importEcmaScriptGrammar(source, language);
  console.log(language, JSON.stringify(report));
  assert.equal(report.unsupported.length, 0);
  const shared = readFileSync(
    join(directory, `native-${language}`, 'grammar.lino'),
    'utf8'
  );
  for (const [id, text] of [
    ['original', renderTreeSitterNative(native)],
    [language, links],
    ['shared', shared],
    ['corrected', await composeEcmaScriptGrammar(shared)],
  ]) {
    workspace.import({ id, language, format: 'links', source: text });
  }
  for (const { feature, source: text, ok, language: only } of samples) {
    if (
      only &&
      only !== language &&
      !(language === 'javascript' && only === 'jsx')
    ) {
      continue;
    }
    const check = (sourceId) => {
      const parsed = workspace.parse(text, {
        sourceId,
        limits: {
          maxDepth: 128,
          stepLimit: 800_000,
          memoLimit: 35000,
          memoryLimit: 60000,
        },
      });
      assert.equal(reconstructConcrete(parsed.syntax), text);
      if (
        process.env.ROSETTA_VERBOSE &&
        sourceId === language &&
        parsed.ok !== ok
      ) {
        console.error(JSON.stringify(parsed).slice(0, 600));
      }
      return parsed.ok;
    };
    let node = null;
    if (/^(?:import|export)\s/u.test(text)) {
      const result = spawnSync(
        process.execPath,
        ['--input-type=module', '--check'],
        {
          input: text,
          encoding: 'utf8',
        }
      );
      if (result.status !== 0 && !result.stderr?.includes('SyntaxError')) {
        throw result.error ?? new Error(result.stderr);
      }
      node = result.status === 0;
    } else if (only !== 'jsx') {
      try {
        new Script(
          language === 'typescript' ? stripTypeScriptTypes(text) : text
        );
        node = true;
      } catch (error) {
        if (!(error instanceof SyntaxError)) {
          throw error;
        }
        node = false;
      }
    }
    const result = {
      language,
      feature,
      ok,
      node,
      original: check('original'),
      shared: check('shared'),
      corrected: check('corrected'),
      links: check(language),
    };
    console.log(JSON.stringify(result));
    if ((node ?? ok) !== ok || ok !== result.links || ok !== result.corrected) {
      failures++;
    }
  }
}
assert.equal(failures, 0);
