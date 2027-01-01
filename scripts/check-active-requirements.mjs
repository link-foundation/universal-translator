#!/usr/bin/env node
import { readFileSync, readdirSync } from 'node:fs';
import {
  checkHistory,
  issueSources,
  mergeRecords,
} from './check-active-requirements-history.mjs';

const history = [];
const active = 'REQUIREMENTS.md';
const archive = 'requirements-archive/';
const docs = new URL('../docs/', import.meta.url);
const requirement = /^## (UT-\d+(?:\.\d+)+) \S/u;
const checklistMarker = /^- \[[^\]]?\](?!\(|\[)/u;
const checklistItem = /^- \[([ xX])\] \S/u;
const ids = new Set();

function readRequirements(file) {
  const source = readFileSync(new URL(file, docs), 'utf8');
  const lines = source.split(/\r?\n/u);
  if (lines.at(-1) === '') {
    lines.pop();
  }
  if (lines.length > 1500) {
    throw new Error(`docs/${file} has ${lines.length} lines (maximum 1500)`);
  }
  const groups = [];
  for (const [index, line] of lines.entries()) {
    if (line.startsWith('## ')) {
      const [, id] = requirement.exec(line) ?? [];
      if (!id || ids.has(id)) {
        throw new Error(
          `docs/${file}:${index + 1} has an invalid or duplicate ID`
        );
      }
      ids.add(id);
      groups.push({ id, tasks: 0, open: 0 });
    }
    if (checklistMarker.test(line)) {
      const [, state] = checklistItem.exec(line) ?? [];
      const group = groups.at(-1);
      if (!group || !state) {
        throw new Error(
          `docs/${file}:${index + 1} has an invalid checklist item`
        );
      }
      if (group.id === 'UT-99.1') {
        history.push({ line, file });
      }
      group.tasks++;
      group.open += Number(state === ' ');
    }
  }
  if (groups.some(({ tasks }) => tasks === 0)) {
    throw new Error(`Each requirement in docs/${file} needs a checklist`);
  }
  return groups;
}

const groups = readRequirements(active);
const completed = groups.filter(({ open }) => open === 0);
if (completed.length) {
  const list = completed.map(({ id }) => id).join(', ');
  throw new Error(`Move completed requirements to docs/${archive} (${list})`);
}
const files = readdirSync(new URL(archive, docs)).filter((file) =>
  file.endsWith('.md')
);
for (const file of files) {
  const archived = readRequirements(`${archive}${file}`);
  if (
    archived.length !== 1 ||
    `${archived[0].id}.md` !== file ||
    archived[0].open
  ) {
    throw new Error(
      `docs/${archive}${file} must contain its named, completed requirement`
    );
  }
}
const records = mergeRecords();
checkHistory(records, history);
const issue = process.argv.find((arg) => arg.startsWith('--issue='));
// The structural job uses a sparse checkout without compressed case studies.
// The release parity job always verifies the underlying issue and comment text.
const audit = process.argv.includes('--audit');
const strict = process.argv.includes('--parity');
if (strict || audit || issue) {
  const sources = issueSources(records);
  if (issue) {
    const id = Number(issue.slice('--issue='.length));
    const record = records.find((row) => row.issue === id);
    if (!record) {
      throw new Error(`No merged issue in the #99 inventory for ${issue}`);
    }
    const [title, body, ...comments] = sources.get(id);
    console.log(`#${id} ${title} (closed by PR #${record.pr})`);
    console.log(body ?? '(No issue body)');
    for (const [index, text] of comments.entries()) {
      console.log(`\nComment ${record.comments[index]}\n${text}`);
    }
    for (const { line } of history) {
      if (line.startsWith(`H${id}.`, 6)) {
        console.log(line);
      }
    }
  }
}
console.log(
  `${groups.length} open requirement groups; ${files.length} archived`
);

if (strict || audit) {
  // Keep historical group IDs accountable after moving them to the archive.
  // Include publication and investigation tasks alongside parity.
  const missing = [
    'UT-16.2',
    'UT-16.3',
    'UT-16.5',
    'UT-16.7',
    'UT-16.8',
    'UT-16.9',
    'UT-16.10',
    'UT-16.12',
    'UT-16.18',
    'UT-16.18.1',
    'UT-16.22',
    'UT-57.1',
    'UT-99.1',
    'UT-104.1',
  ].filter((id) => !ids.has(id));
  const open = groups.map(({ id, open }) => `${id} (${open} open)`);
  if (missing.length) {
    console.error(`Missing parity groups: ${missing.join(', ')}`);
  }
  if (open.length) {
    const level = strict ? '::error::' : '::warning::';
    console.error(
      `${level}Unfinished requirements in docs/${active}: ${open.join(', ')}`
    );
  }
  if (missing.length || (strict && open.length)) {
    process.exitCode = 1;
  }
}
