// Reconstruct the independent and generated programs in a failing native shard.
import { loadContracts } from '../../scripts/rosetta-contracts.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { javascriptEngine } from '../../scripts/check-rosetta.mjs';

const [profile, ...args] = process.argv.slice(2);
const selected = args.map((id) => ({ pageid: Number(id) }));
const contracts = await loadContracts(await readCatalog(), { selected });
const engine = javascriptEngine();
for (const { pageid } of selected) {
  const { source, sources } = contracts.get(pageid);
  for (const [kind, text] of [
    ['input', sources[profile]],
    ['output', engine.translate(source, 'javascript', profile)],
  ]) {
    console.log(pageid, kind);
    for (const [line, row] of text.trimEnd().split('\n').entries()) {
      console.log(line + 1, row);
    }
  }
}
