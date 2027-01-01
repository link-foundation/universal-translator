// Compare both sides of a Rosetta contract using the existing cross-host
// runners on Linux. Only execute the explicitly selected machine targets.
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { loadContracts } from '../../scripts/rosetta-contracts.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import { checkX86 } from '../issue-89/x86-native.mjs';
import { checkManaged } from '../issue-89/managed-native.mjs';

const [id, ...profiles] = process.argv.slice(2);
const pageid = Number(id);
if (!profiles.length || profiles.some((p) => !machineTargetIds.includes(p))) {
  throw new Error('Provide a page ID and one or more machine target names');
}
const contracts = await loadContracts(await readCatalog(), {
  selected: [{ pageid }],
});
const { source, sources, runs } = contracts.get(pageid);
const engine = javascriptEngine();
const { X86_SYSROOT, UT_MACHINE_HOST_DIR } = process.env;
for (const profile of profiles) {
  const generated = checkedTranslation(engine, source, 'javascript', profile);
  for (const [kind, code] of [
    ['independent', sources[profile]],
    ['generated', generated],
  ]) {
    if (X86_SYSROOT && ['nasm', 'gas'].includes(profile)) {
      checkX86(code, profile, runs, X86_SYSROOT);
    } else if (UT_MACHINE_HOST_DIR && ['jvm', 'cil'].includes(profile)) {
      checkManaged(code, profile, runs, UT_MACHINE_HOST_DIR);
    } else {
      assertBehavior(observeProgram, code, profile, runs);
    }
    console.log(pageid, profile, kind, 'matched', runs.length, 'runs');
  }
}
