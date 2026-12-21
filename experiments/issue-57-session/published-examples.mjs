#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { createTranslator } from '../../js/src/index.js';
import {
  javascriptEngine,
  rosettaTargets,
  selectTaskShard,
} from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { publishedExamples } from '../../scripts/rosetta-code.mjs';
import { cachedRevision } from './cache-pinned-revisions.mjs';
import { observePortableOutput } from './observe-portable-output.mjs';

const translator = createTranslator();
const engine = javascriptEngine();
const observe = (source, from) =>
  observePortableOutput(translator.toMeta(source, from));

function checkedTranslation(source, from, to) {
  const result = engine.translate(source, from, to);
  engine.assertMeaning(source, result, from, to);
  return result;
}

function readBackTargets(js, expected, targets) {
  const failures = {};
  for (const target of targets) {
    let stage = 'write';
    try {
      const generated = checkedTranslation(js, 'javascript', target);
      stage = 'read';
      const back = checkedTranslation(generated, target, 'javascript');
      stage = 'observe';
      if (observe(back, 'javascript') === expected) {
        continue;
      }
      stage = 'mismatch';
    } catch (error) {
      if (process.env.ROSETTA_VERBOSE === '1') {
        console.error(target, stage, error.message.slice(0, 200));
      }
    }
    (failures[stage] ??= []).push(target);
  }
  return failures;
}

export function inspectExample(
  { id, source, stdout },
  targets,
  candidates = new Set()
) {
  const record = {
    id,
    sha256: createHash('sha256').update(source).digest('hex'),
  };
  if (
    Buffer.byteLength(source) > 32768 ||
    source.split('\n').length > 400 ||
    stdout?.length > 65536
  ) {
    return { ...record, stage: 'size' };
  }
  let stage = 'translate';
  try {
    const js = engine.translate(source, id, 'javascript');
    stage = 'meaning';
    engine.assertMeaning(source, js, id, 'javascript');
    stage = 'observe';
    const original = observe(source, id);
    if (original !== observe(js, 'javascript')) {
      return { ...record, stage: 'changed' };
    }
    if (stdout === undefined) {
      // Only compare with output from this revision. A match for an unpaired
      // block cannot establish which inputs the author used.
      if (!original || !candidates.has(original)) {
        return { ...record, stage: 'unpaired' };
      }
      return {
        ...record,
        stage: 'candidate',
        output: createHash('sha256').update(original).digest('hex'),
        targets: targets.length,
        failures: readBackTargets(js, original, targets),
      };
    }
    if (original !== stdout) {
      return {
        ...record,
        stage: original === `${stdout}\n` ? 'trailing-newline' : 'mismatch',
      };
    }
    return {
      ...record,
      stage: 'exact',
      targets: targets.length,
      failures: readBackTargets(js, stdout, targets),
    };
  } catch (error) {
    if (process.env.ROSETTA_VERBOSE === '1') {
      console.error(record.sha256, id, stage, error.message.slice(0, 200));
    }
    return { ...record, stage };
  }
}

export function inspectUnpaired(wikitext, targets) {
  const candidates = new Set();
  const unpaired = [];
  for (const example of publishedExamples(wikitext, {
    includeUnpaired: true,
  })) {
    if (example.stdout === undefined) {
      unpaired.push(example);
    } else {
      candidates.add(example.stdout);
    }
  }
  return unpaired.map((example) =>
    inspectExample(example, targets, candidates)
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const tasks = selectTaskShard(
    await readCatalog(),
    process.argv.slice(2).find((arg) => arg !== '--unpaired') ?? '1/1'
  );
  for (const task of tasks) {
    const { sha1, wikitext } = await cachedRevision(task);
    const examples = process.argv.includes('--unpaired')
      ? inspectUnpaired(wikitext, rosettaTargets)
      : Array.from(publishedExamples(wikitext), (example) =>
          inspectExample(example, rosettaTargets)
        );
    console.log(JSON.stringify({ ...task, sha1, examples }));
  }
}
