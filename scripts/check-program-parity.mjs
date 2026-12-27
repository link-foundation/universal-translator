#!/usr/bin/env node
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import contract from '../data/conformance/reference.json' with { type: 'json' };
import { checkEquivalence, createTranslator } from '../js/src/index.js';
import { wholePrograms } from './parity/programs.mjs';

export function programGaps(translator, programs, profiles) {
  assert.ok(programs.length && profiles.length, 'Empty program parity matrix');
  const gaps = [];
  for (const { file, source, language: from } of programs) {
    const failures = new Map();
    for (const to of profiles) {
      try {
        const result = checkEquivalence(translator, { source, from, to });
        if (!result.translation.trim()) {
          throw new Error('empty translation');
        }
        if (!result.equivalent) {
          throw new Error(
            `semantic difference at line ${result.differences[0].line}`
          );
        }
      } catch (error) {
        const reason =
          /does not support (\S+):/u.exec(error.message)?.[1] ?? error.message;
        if (!failures.has(reason)) {
          failures.set(reason, []);
        }
        failures.get(reason).push(to);
      }
    }
    for (const [reason, targets] of failures) {
      gaps.push({ file, from, reason, targets });
    }
  }
  return gaps;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const translator = createTranslator();
  const profiles = [
    ...translator.languages(),
    ...translator.naturalLanguages(),
  ].flatMap(({ id, versions = [] }) => [
    id,
    ...versions.map(({ version }) => `${id}@${version}`),
  ]);
  assert.deepEqual(
    [...profiles].sort(),
    [...contract.profiles].sort(),
    'Stale conformance profiles'
  );
  const programs = wholePrograms();
  const gaps = programGaps(translator, programs, profiles);
  for (const { file, from, reason, targets } of gaps) {
    console.error(`${file} (${from} → ${targets.join(', ')}): ${reason}`);
  }
  const failed = gaps.reduce((count, gap) => count + gap.targets.length, 0);
  console.log(
    `${failed} failed translations across ${programs.length} programs and ${profiles.length} profiles`
  );
  if (failed) {
    process.exitCode = 1;
  }
}
