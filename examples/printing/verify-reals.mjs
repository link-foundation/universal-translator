#!/usr/bin/env node
// A printed real is the shortest text that reads back as the same real.
// Compile each program of reals/ on the targets with shortest real
// formatting and compare the output with JavaScript.
//
//   node examples/printing/verify-reals.mjs [--require-all] [language ...]
//   node examples/printing/verify-reals.mjs --write
//   node examples/printing/verify-reals.mjs --check
//
// The translations are committed next to the programs, so both engines are
// held to the same text: --write writes them, --check tells whether they are
// the ones the translator writes now. --require-all turns a missing
// toolchain into a failure.
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { machineTargetIds } from '../../js/src/formal/machine.js';
import { available, extensions, runners } from '../programs/verify-native.mjs';

const folder = join(dirname(fileURLToPath(import.meta.url)), 'reals');
const operations = join(dirname(folder), 'real-machine-operators.js');
const binary64Edges = join(dirname(folder), 'real-binary64-edges.js');
const cFormatArguments = join(dirname(folder), 'real-c-format-arguments.js');
export const realPrintingTargets = ['fortran', 'pascal', 'ada', 'lean'];
const binary64Targets = ['c', 'cpp', 'objc', 'd', 'r', 'matlab'];

// Every program of reals/ in every target: the path of the committed
// translation and the text the translator writes for it.
export function expectedRealTranslations(targets = realPrintingTargets) {
  const translator = createGrammarTranslator();
  return readdirSync(folder)
    .filter((file) => file.endsWith('.js'))
    .sort()
    .flatMap((file) => {
      const task = basename(file, '.js');
      const source = readFileSync(join(folder, file), 'utf8');
      return targets.map((target) => ({
        task,
        target,
        program: join(folder, file),
        path: join(folder, `${task}${extensions[target]}`),
        text: translator.translate(source, 'javascript', target),
      }));
    });
}

function main(options) {
  const translations = expectedRealTranslations();
  if (options.includes('--write')) {
    for (const { path, text } of translations) {
      writeFileSync(path, text);
    }
    console.log(`Wrote ${translations.length} translations`);
    return 0;
  }
  const stale = translations.filter(
    ({ path, text }) => readFileSync(path, 'utf8') !== text
  );
  for (const { path } of stale) {
    console.log(`FAIL ${path} is not what the translator writes`);
  }
  if (options.includes('--check')) {
    console.log(
      `${translations.length - stale.length} of ${translations.length} translations are current`
    );
    return stale.length ? 1 : 0;
  }
  const requireAll = options.includes('--require-all');
  const chosen = options.filter((option) => !option.startsWith('--'));
  const work = mkdtempSync(join(tmpdir(), 'real-printing-'));
  let failures = stale.length;
  try {
    const additionalTargets = [...machineTargetIds, 'rocq'].filter(
      (target) => chosen.length === 0 || chosen.includes(target)
    );
    const source = readFileSync(operations, 'utf8');
    const translator = createGrammarTranslator();
    const cFormatSource = readFileSync(cFormatArguments, 'utf8');
    const cases = [
      ...translations,
      ...expectedRealTranslations(additionalTargets),
      ...expectedRealTranslations(binary64Targets),
      ...binary64Targets.map((target) => ({
        task: basename(binary64Edges, '.js'),
        target,
        program: binary64Edges,
        text: translator.translate(
          readFileSync(binary64Edges, 'utf8'),
          'javascript',
          target
        ),
      })),
      ...['c', 'objc'].map((target) => ({
        task: basename(cFormatArguments, '.js'),
        target,
        program: cFormatArguments,
        text: translator.translate(cFormatSource, 'javascript', target),
      })),
      ...additionalTargets.map((target) => ({
        task: basename(operations, '.js'),
        target,
        program: operations,
        text: translator.translate(source, 'javascript', target),
      })),
    ];
    for (const { task, target, program, text } of cases) {
      if (chosen.length && !chosen.includes(target)) {
        continue;
      }
      const label = `${task}.js -> ${target}`;
      const runner = runners[target];
      if (!available(runner.tool)) {
        console.log(`SKIP ${label}: ${runner.tool} is not installed`);
        failures += requireAll ? 1 : 0;
        continue;
      }
      const directory = join(work, `${task}-${target}`);
      mkdirSync(directory);
      // GNAT wants the main procedure in main.adb.
      const file = join(
        directory,
        target === 'ada' ? 'main.adb' : `program${extensions[target]}`
      );
      writeFileSync(file, text);
      try {
        const expected = runners.javascript.run(program);
        const actual = runner.run(file, []);
        if (actual !== expected) {
          throw new Error(`output differs:\n${actual}`);
        }
        console.log(`PASS ${label}`);
      } catch (error) {
        failures += 1;
        console.log(`FAIL ${label}: ${error.message}`);
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return failures ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
