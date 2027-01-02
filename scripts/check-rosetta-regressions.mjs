#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  unlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { caseProblems, coverageOnly } from './check-rosetta.mjs';
import { readCatalog } from './rosetta-catalog.mjs';
import { loadContracts } from './rosetta-contracts.mjs';

const script = fileURLToPath(import.meta.url);

// Preserve page identities even for absent contracts. Counts alone let an
// unrelated new contract hide a lost source on an already partial page.
export function snapshot(tasks, contracts) {
  return tasks.map((task) => {
    const { pageid, title } = task;
    if (!contracts.has(pageid)) {
      return { pageid, title, absent: true, inputs: [] };
    }
    const test = contracts.get(pageid);
    const problems = caseProblems(test, task);
    if (!coverageOnly([task], contracts)) {
      throw new Error(
        `Malformed Rosetta contract ${pageid} (${title}): ${problems.join(', ')}`
      );
    }
    // Page 96 intentionally exercises programs with no statements.
    const sources = { javascript: test.source, ...test.sources };
    if (pageid !== 96) {
      for (const [id, source] of Object.entries(sources)) {
        if (!source.trim()) {
          throw new Error(`Empty ${id} source on ${pageid} (${title})`);
        }
      }
    }
    return {
      pageid,
      title,
      partial: problems.length > 0,
      inputs: [...Object.keys(sources), ...Object.keys(test.binaries ?? {})],
    };
  });
}

export function regressions(base, current) {
  const pages = new Map(current.map((page) => [page.pageid, page]));
  const failures = [];
  for (const { pageid, title, absent, inputs } of base) {
    const page = pages.get(pageid);
    const label = `${pageid} (${title})`;
    if (!page) {
      failures.push(`${label} removed from catalog`);
    } else if (!absent && page.absent) {
      failures.push(`${label} lost contract`);
    } else {
      const retained = new Set(page.inputs);
      const lost = inputs.filter((id) => !retained.has(id));
      if (lost.length) {
        failures.push(`${label} lost inputs: ${lost.join(', ')}`);
      }
    }
    pages.delete(pageid);
  }
  for (const page of pages.values()) {
    if (page.absent) {
      failures.push(`${page.pageid} (${page.title}) new task without contract`);
    }
  }
  return failures;
}

export async function inventory() {
  const tasks = await readCatalog();
  return snapshot(tasks, await loadContracts(tasks, { inventory: true }));
}

// Run the same comparison logic against the base's own recipes and profiles.
// Keep only one expanded inventory in memory, and share installed dependencies.
function baseline(commit) {
  const directory = mkdtempSync(join(tmpdir(), 'rosetta-base-'));
  try {
    const archive = join(directory, 'base.tar');
    execFileSync('git', [
      'archive',
      '-o',
      archive,
      commit,
      'package.json',
      'scripts',
      'examples/rosetta',
      'examples/programs',
      'experiments/issue-57-session',
      'js/src',
      'vendor',
      'common-library',
      'data',
      'docs/case-studies/issue-57/data/task-catalog.jsonl',
    ]);
    execFileSync('tar', ['-xf', archive, '-C', directory]);
    unlinkSync(archive);
    for (const path of ['node_modules', 'vendor/meta-language-grammar/src']) {
      symlinkSync(resolve(path), join(directory, path), 'dir');
    }
    copyFileSync(script, join(directory, 'scripts/base-inventory.mjs'));
    const code = `import { inventory } from './scripts/base-inventory.mjs';
      console.log(JSON.stringify(await inventory()));`;
    return JSON.parse(
      execFileSync(process.execPath, ['--input-type=module', '-e', code], {
        cwd: directory,
        encoding: 'utf8',
        maxBuffer: 32 * 1024 * 1024,
      })
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

async function main(base) {
  if (!base || base.startsWith('-') || process.argv.length !== 3) {
    throw new Error('Usage: node scripts/check-rosetta-regressions.mjs BASE');
  }
  const commit = execFileSync('git', ['merge-base', 'HEAD', base], {
    encoding: 'utf8',
  }).trim();
  const before = baseline(commit);
  const current = await inventory();
  const failures = regressions(before, current);
  const report = [
    `Rosetta Code inventory compared with ${commit}`,
    `Base — ${summary(before)}`,
    `Current — ${summary(current)}`,
    `${failures.length} inventory regressions.`,
    'This checks fixture presence only. Full coverage, translation and native conformance are checked separately.',
    ...failures,
  ].join('\n');
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `    ${report.replaceAll('\n', '\n    ')}\n\n`
    );
  }
  if (failures.length) {
    process.exitCode = 1;
  }
}

function summary(pages) {
  const absent = pages.filter((page) => page.absent).length;
  const partial = pages.filter((page) => page.partial).length;
  const inputs = pages.reduce((count, page) => count + page.inputs.length, 0);
  return `${pages.length} tasks, ${absent} absent contracts, ${partial} partial contracts, ${inputs} independent inputs.`;
}

if (process.argv[1] === script) {
  await main(process.argv[2]);
}
