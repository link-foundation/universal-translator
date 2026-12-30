// Trace the first structural difference in each emitted conversion helper.
import { Buffer } from 'node:buffer';
import { checkX86 } from './x86-native.mjs';
import { readFileSync } from 'node:fs';
import { createTranslator, checkEquivalence } from '../../js/src/index.js';
import { meaningDifference } from '../../js/src/meta/tree.js';
import arithmetic from '../../data/integer-arithmetic.json' with { type: 'json' };
import helpers from '../../data/runtime/integer-radix.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';

async function verify(source, to, runs) {
  if (['gas', 'nasm'].includes(to) && process.env.X86_SYSROOT) {
    checkX86(source, to, runs, process.env.X86_SYSROOT);
    return;
  }
  if (to === 'wat') {
    const assembler = await (await import('wabt')).default();
    const mod = assembler.parseWat('integer.wat', source);
    try {
      mod.validate();
      assertBehavior(
        fixtureObserver(),
        Buffer.from(mod.toBinary({}).buffer),
        'wasm',
        runs
      );
    } finally {
      mod.destroy();
    }
    return;
  }
  assertBehavior(fixtureObserver(), source, to, runs);
}

const targets = process.argv.slice(2);
const translator = createTranslator();
for (const id of [1658, 2221]) {
  const { source, runs } = JSON.parse(
    readFileSync(new URL(`../../examples/rosetta/${id}.json`, import.meta.url))
  );
  const expected =
    id === 1658 ? helpers.FormatIntegerRadix : helpers.ParseIntegerRadix;
  for (const to of targets.length ? targets : arithmetic.radixTargets) {
    try {
      const checked = checkEquivalence(translator, {
        source,
        from: 'javascript',
        to,
        mode: 'all-or-nothing',
      });
      if (!checked.equivalent) {
        const [helper] = translator.toMeta(checked.translation, to).functions;
        console.error(
          id,
          to,
          JSON.stringify(meaningDifference(expected, helper))?.slice(0, 500),
          JSON.stringify(checked.differences).slice(0, 220)
        );
        process.exitCode = 1;
        continue;
      }
      if (process.env.UT_RADIX_NATIVE === '1') {
        await verify(checked.translation, to, runs);
      }
      console.log(id, to, 'OK');
    } catch (e) {
      console.error(
        id,
        to,
        process.env.UT_RADIX_TRACE ? e.stack : e.message.slice(0, 260)
      );
      process.exitCode = 1;
    }
  }
}
