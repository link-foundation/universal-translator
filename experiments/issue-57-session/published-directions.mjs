// Rank actual programs for human review, never install an observation as an
// oracle. Neither downloaded code nor generated target text is run natively.
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createTranslator } from '../../js/src/index.js';
import {
  javascriptEngine,
  selectTaskShard,
} from '../../scripts/check-rosetta.mjs';
import { readCatalog } from '../../scripts/rosetta-catalog.mjs';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';
import { cachedRevision } from './cache-pinned-revisions.mjs';
import { draftContracts } from './draft-contracts.mjs';
import { observePortableOutput } from './observe-portable-output.mjs';

const translator = createTranslator();
const inspect = (source, id) => translator.toMeta(source, id);
const digest = (value) => createHash('sha256').update(value).digest('hex');
const engine = javascriptEngine();

function observe(meta) {
  try {
    return observePortableOutput(meta);
  } catch {
    return undefined;
  }
}

function inspectDirection(source, from, to, stdout) {
  let stage = 'translate';
  try {
    const target = engine.translate(source, from, to);
    stage = 'meaning';
    engine.assertMeaning(source, target, from, to);
    stage = 'equivalent';
    if (stdout !== undefined) {
      const result = observe(inspect(target, to));
      if (result !== undefined) {
        return result === stdout ? 'observed' : 'different';
      }
    }
  } catch {
    // Use the last stage reached. Diagnostics can contain source fragments.
  }
  return stage;
}

function inspectSource(source, from, expected) {
  const sha256 = digest(source);
  let meta;
  try {
    meta = inspect(source, from);
  } catch {
    return { from, sha256, stage: 'read' };
  }
  const stdout = observe(meta);
  const directions = Object.fromEntries(
    priorityLanguages
      .filter((to) => to !== from)
      .map((to) => [to, inspectDirection(source, from, to, stdout)])
  );
  const stage =
    stdout === undefined
      ? 'unobserved'
      : expected === undefined
        ? 'unpaired'
        : stdout === expected
          ? 'matched'
          : 'different';
  return { from, sha256, stage, directions };
}

export function inspectDrafts(page) {
  const groups = [];
  for (const { alternatives, runs } of draftContracts(page)) {
    const expected = runs[0]?.stdout;
    const programs = priorityLanguages.flatMap((from) =>
      (alternatives[from] ?? []).map((source) =>
        inspectSource(source, from, expected)
      )
    );
    if (!programs.length) {
      continue;
    }
    const matches = new Set(
      programs
        .filter(
          ({ stage, directions }) =>
            stage === 'matched' &&
            expected &&
            Object.values(directions).every((result) => result === 'observed')
        )
        .map(({ from }) => from)
    );
    groups.push({
      output: expected === undefined ? null : digest(expected),
      matches: [...matches],
      programs,
    });
  }
  return {
    pageid: page.pageid,
    revision: page.revision,
    sha1: page.sha1,
    groups: groups.sort((a, b) => b.matches.length - a.matches.length),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const task of selectTaskShard(await readCatalog(), process.argv[2])) {
    console.log(JSON.stringify(inspectDrafts(await cachedRevision(task))));
  }
}
