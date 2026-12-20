// Keep the original text in the ignored cache. The review queue contains
// only catalog metadata, header labels, counts and diagnostic categories.
import { readFile, readdir } from 'node:fs/promises';
import { caseProblems } from '../../scripts/check-rosetta.mjs';
import { priorityLanguages } from '../../scripts/rosetta-coverage.mjs';

const directory = new URL('../../examples/rosetta/', import.meta.url);

export function topics(wikitext) {
  const header = wikitext
    .replace(/<!--[\s\S]*?-->/gu, '')
    .replace(/<(pre|nowiki|syntaxhighlight|lang)\b[^>]*>[\s\S]*?<\/\1>/giu, '')
    .split(/^={2,}\s*\{\{\s*header\s*[:|]/imu, 1)[0];
  const labels = new Set();
  for (const match of header.matchAll(
    /\{\{\s*(?:draft\s+)?task\s*\|\s*([^|{}\n]+)(?=\||\}\})|\[\[\s*category\s*:\s*([^|\]\n]+)(?=\||\]\])/giu
  )) {
    const label = (match[1] ?? match[2])
      .trim()
      .replace(/[_\t ]+/gu, ' ')
      .toLowerCase();
    if (label && label.length <= 80 && !/[=<>{}[\]]/u.test(label)) {
      labels.add(label);
    }
  }
  return [...labels].sort();
}

// A shared adjacent output is a clue for reviewing inputs and expected
// behavior. It never establishes agreement between running programs.
export function draftEvidence() {
  const observations = new Map();
  const languages = new Map();
  function record(id, error, stdout) {
    if (!priorityLanguages.includes(id)) {
      throw new Error(`Unexpected reader ${id}`);
    }
    const row = languages.get(id) ?? {
      blocks: 0,
      read: 0,
      pairedRead: 0,
      errors: {},
    };
    languages.set(id, row);
    row.blocks++;
    if (error) {
      row.errors[error] = (row.errors[error] ?? 0) + 1;
      return;
    }
    row.read++;
    if (stdout?.trim()) {
      row.pairedRead++;
      const ids = observations.get(stdout) ?? new Set();
      ids.add(id);
      observations.set(stdout, ids);
    }
  }
  function finish({ pageid, revision, sha1, wikitext }, fixture) {
    let inputs = 'absent';
    if (fixture !== undefined) {
      if (fixture?.revision !== revision) {
        inputs = 'stale';
      } else {
        inputs = caseProblems(fixture, { revision }).length
          ? 'incomplete'
          : 'populated';
      }
    }
    const shared = [];
    for (const ids of observations.values()) {
      if (ids.size > 1 && ids.size > shared.length) {
        shared.splice(0, shared.length, ...ids);
      }
    }
    return {
      pageid,
      revision,
      sha1,
      inputs,
      topics: topics(wikitext),
      readable: [...languages.values()].filter((row) => row.read).length,
      samePublishedOutput: shared.sort(),
      languages: Object.fromEntries(languages),
    };
  }
  return { record, finish };
}

export async function draftQueue() {
  const files = new Set(await readdir(directory));
  const rows = [];
  return {
    async add(page, evidence) {
      const file = `${page.pageid}.json`;
      const fixture = files.has(file)
        ? JSON.parse(await readFile(new URL(file, directory), 'utf8'))
        : undefined;
      rows.push(evidence.finish(page, fixture));
    },
    rows() {
      return rows.sort(
        (a, b) =>
          Number(a.inputs === 'populated') - Number(b.inputs === 'populated') ||
          b.samePublishedOutput.length - a.samePublishedOutput.length ||
          b.readable - a.readable ||
          a.pageid - b.pageid
      );
    },
  };
}
