// Run with OGM set to the executable from scripts/install-opengml.sh.
import { readFileSync } from 'node:fs';
import { gmlPages } from '../../examples/rosetta/priority/gml-pages.mjs';
import { gmlSource } from '../../examples/rosetta/priority/gml.mjs';
import { controlledFile } from '../../examples/rosetta/priority/controlled.mjs';
import {
  checkedTranslation,
  assertBehavior,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const engine = javascriptEngine();
const args = process.argv.slice(2);
const selected = new Set(args.length ? args.map(Number) : gmlPages);
const probe = args.includes('--all');
for (const line of readFileSync(controlledFile, 'utf8').trimEnd().split('\n')) {
  const { pageid, rows } = JSON.parse(line);
  if (!probe && !selected.delete(pageid)) {
    continue;
  }
  let stage = 'render';
  try {
    const { runs } = JSON.parse(
      readFileSync(new URL(`../${pageid}.json`, controlledFile), 'utf8')
    );
    const source = gmlSource(rows);
    stage = 'translate';
    const js = checkedTranslation(engine, source, 'gml', 'javascript');
    stage = 'javascript';
    assertBehavior(observeProgram, js, 'javascript', runs);
    stage = 'native';
    assertBehavior(observeProgram, source, 'gml', runs);
    console.log(pageid);
  } catch (err) {
    process.exitCode = 1;
    console.error(
      pageid,
      stage,
      err.message
        .slice(0, process.env.UT_TRACE === '1' ? 550 : 145)
        .replaceAll('\n', ' ')
    );
  }
}
if (!probe && selected.size) {
  throw new Error(`Unknown pages: ${[...selected].join(', ')}`);
}
