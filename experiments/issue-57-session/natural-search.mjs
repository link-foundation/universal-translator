#!/usr/bin/env node
// Profile a long compound guard from a reviewed prime search. Only execute
// JavaScript recovered from the checked-in fixture. No downloaded programs.
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  checkedTranslation,
  javascriptEngine,
} from '../../scripts/check-rosetta.mjs';

const fixture = new URL('../../examples/rosetta/13722.json', import.meta.url);
const { source, runs } = JSON.parse(await readFile(fixture));
const engine = javascriptEngine();
for (const language of ['minimal-russian', 'russian']) {
  const written = checkedTranslation(engine, source, 'javascript', language);
  const started = performance.now();
  const recovered = checkedTranslation(engine, written, language, 'javascript');
  const elapsed = Math.round(performance.now() - started);
  assertBehavior(observeProgram, recovered, 'javascript', runs);
  console.log(
    language,
    written.length,
    'characters',
    elapsed,
    'ms, output matches'
  );
}
