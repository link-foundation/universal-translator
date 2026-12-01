#!/usr/bin/env node
// Write the translation of every program in this folder into every grammar
// language under translated/<task>/. The JavaScript and Rust tests compare
// their output with these files, so both implementations stay in step.
//
//   node examples/programs/write-translations.mjs          # rewrite files
//   node examples/programs/write-translations.mjs --check  # fail on drift

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { grammarLanguageIds } from '../../js/src/formal/languages.js';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import { extensions, programFiles } from './verify-native.mjs';

const folder = dirname(fileURLToPath(import.meta.url));
const translator = createGrammarTranslator();
// The programs, the declined pairs and the expected files are derived from
// the example files and the declarations, so a process computes each once:
// the tests ask for them several times, and a program is read once for
// every target.
let programs;
let declined;
let expected;

const javascriptPrograms = () =>
  (programs ??= programFiles()
    .filter(({ language }) => language === 'javascript')
    .map(({ path, task }) => ({
      task,
      meta: translator.toMeta(readFileSync(path, 'utf8'), 'javascript'),
    })));

/**
 * Every (task, target) pair the translator declines, with the capability
 * and the reason (data/ontology/support.lino). Such a pair has no expected
 * file: the translator refuses it in both implementations.
 */
export function declinedTranslations() {
  declined ??= javascriptPrograms().flatMap(({ task, meta }) =>
    [...grammarLanguageIds, ...machineTargetIds].flatMap((target) =>
      translator
        .unsupportedConceptsOfMeta(meta, target, { from: 'javascript' })
        .map(({ concept, reason }) => ({ task, target, concept, reason }))
    )
  );
  return declined;
}

/** Whether a (task, target) pair is declined, by the declarations. */
export function isDeclined(task, target, declined = declinedTranslations()) {
  return declined.some((pair) => pair.task === task && pair.target === target);
}

export function expectedTranslations() {
  expected ??= javascriptPrograms().flatMap(({ task, meta }) =>
    [...grammarLanguageIds, ...machineTargetIds]
      .filter((target) => !isDeclined(task, target))
      .map((target) => ({
        task,
        target,
        path: join(folder, 'translated', task, `${task}${extensions[target]}`),
        text: translator.fromMeta(meta, target, { from: 'javascript' }),
      }))
  );
  return expected;
}

/**
 * Write every expected file, or with --check only report the files that
 * differ. Sets the exit code to 1 when a file drifted.
 */
export function writeOrCheck(files, argv = process.argv) {
  const check = argv.includes('--check');
  let drift = 0;
  for (const { path, text } of files) {
    if (check) {
      if (!existsSync(path) || readFileSync(path, 'utf8') !== text) {
        drift += 1;
        console.log(`DRIFT ${path}`);
      }
      continue;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  }
  process.exitCode = drift ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeOrCheck(expectedTranslations());
}
