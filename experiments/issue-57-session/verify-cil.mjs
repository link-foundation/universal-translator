import { readFileSync } from 'node:fs';
import { cilInputs as files } from './cil-words.mjs';
import {
  createGrammarWorkspace,
  reconstructConcrete,
} from '../../js/src/grammar/index.js';
import { importCilGrammar } from '../../scripts/cil-grammar.mjs';
import { cilSamples } from './cil-samples.mjs';

const { links } = await importCilGrammar(files.get('asmparse.y'), files);
const workspace = createGrammarWorkspace();
workspace.import({
  id: 'cil',
  language: 'cil',
  format: 'links',
  source: links,
});
const pages = process.argv.slice(2);
const samples = pages.length
  ? pages.map((pageid) => ({
      source: JSON.parse(
        readFileSync(`examples/rosetta/${pageid}.json`, 'utf8')
      ).sources.cil,
      pageid,
      ok: true,
    }))
  : cilSamples();
for (const { source, ok, pageid } of samples) {
  const result = workspace.parse(source, {
    sourceId: 'cil',
    limits: { stepLimit: 4_000_000 },
  });
  const same = reconstructConcrete(result.syntax) === source;
  const pass = result.ok === ok && same;
  console.log(
    JSON.stringify({
      pageid,
      source: pageid ? undefined : source,
      ok,
      accepted: result.ok,
      same,
      pass,
      ...(!pass && { rejection: result.rejection }),
    })
  );
  if (!pass) {
    process.exitCode = 1;
  }
}
