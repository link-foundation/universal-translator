// Inspect the programs behind a failing directed inventory row. Narrow
// destinations keep focused replays independent of the complete CI matrix.
import { splitVersion } from '../../js/src/meta/language-id.js';
import { createTranslator } from '../../js/src/index.js';
import { createDirectionTranslator } from '../../js/src/translator.js';
import {
  operatorDirections,
  operatorProbes,
  probeProgram,
} from '../../scripts/parity/operators.mjs';

const [origins, targets, ...operators] = process.argv.slice(2);
if (!origins || !targets) {
  throw new Error(
    'Pass comma-separated sources and targets, then optional operators'
  );
}
const translator = createTranslator();
const sources = origins
  .split(',')
  .map((from) => [from, createDirectionTranslator(from).translate]);
const destinations = targets.split(',');
for (const probe of operatorProbes()) {
  if (
    probe.surface.length &&
    !destinations.some((id) => probe.surface.includes(splitVersion(id).id))
  ) {
    continue;
  }
  if (operators.length && !operators.includes(probe.operator)) {
    continue;
  }
  const rows = operatorDirections(translator, destinations, probe, sources);
  for (const { from, failures } of rows) {
    if (!failures.length) {
      continue;
    }
    const source = translator.fromMeta(probeProgram(probe), from);
    const meta = translator.toMeta(source, from);
    console.log(JSON.stringify({ from, probe, source, meta, failures }));
    process.exitCode = 1;
  }
}
