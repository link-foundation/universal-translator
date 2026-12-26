#!/usr/bin/env node
import { helloLesson } from '../examples/rosetta/lesson.mjs';
import {
  attachWasm,
  wasmFile,
} from '../examples/rosetta/priority/wasm-inputs.mjs';
import {
  attachTyped,
  typedFile,
} from '../examples/rosetta/priority/typed-inputs.mjs';
import {
  attachSupplement,
  supplementFile,
  additionalControlled,
} from '../examples/rosetta/priority/supplemental.mjs';
import controlledProfiles, {
  formalProfiles,
} from '../examples/rosetta/priority/controlled-profiles.mjs';
import {
  attachControlled,
  controlledFile,
  recipeProfiles,
  verifiedInput,
} from '../examples/rosetta/priority/controlled.mjs';
import {
  attachEditions,
  editionFile,
  pythonEditions,
} from '../examples/rosetta/priority/python-editions.mjs';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { appendFile, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  observeProgram,
  observePrograms,
} from '../examples/programs/verify-native.mjs';
import {
  compareExecution,
  fixtureFileBytes,
  isFixtureFileValue,
  isFixturePath,
  isRandomDrawFixture,
  validFilesystem,
  validStdin,
} from '../examples/programs/io-fixtures.mjs';
import { checkEquivalence, createTranslator } from '../js/src/index.js';
import { createDirectionTranslator } from '../js/src/translator.js';
import { readCatalog } from './rosetta-catalog.mjs';
import {
  auditDate,
  checkTargetEditions,
  priorityLanguages,
  progressBar,
  selectTaskShard,
  selectPriorityShard,
  selectIntegerTasks,
  publishedAudit,
  publishedReport,
  verificationCounts,
} from './rosetta-coverage.mjs';

export { selectIntegerTasks, selectTaskShard };

const directory = new URL('../examples/rosetta/', import.meta.url);
const binaryFormats = ['wasm', 'jvm-class'];
const translator = createTranslator();
const languageListing = translator.languages();
const naturalListing = translator.naturalLanguages();
const natural = new Set(naturalListing.map(({ id }) => id));
export const rosettaTargets = [
  ...languageListing.map(({ id }) => id),
  ...languageListing.flatMap(({ id, versions = [] }) =>
    versions
      .filter(({ default: isDefault }) => !isDefault)
      .map(({ version }) => `${id}@${version}`)
  ),
  ...natural,
];

// The original complete fixtures and native probes require every edition
// pinned in issue 57. The inventory above still counts every live target.
export const probeTargets = Object.freeze([
  ...formalProfiles,
  ...controlledProfiles,
]);
if (
  new Set(probeTargets).size !== 123 ||
  probeTargets.some((id) => !rosettaTargets.includes(id))
) {
  throw new Error('Missing pinned Rosetta Code probe profiles');
}

export function probeProblems(test, task) {
  return inputProblems(test, task, probeTargets, binaryFormats);
}

export function requireMatchingTargets(listing) {
  checkTargetEditions(languageListing, naturalListing, listing);
}

const isString = (value) => typeof value === 'string';

// Some tasks specify numeric results without a text representation. Compare
// decimal values exactly, including values that round to the same float.
function decimalLines(stdout) {
  if (!stdout.endsWith('\n')) {
    return null;
  }
  const decimal = /^[ \t]*([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?[ \t]*$/u;
  const values = [];
  for (const line of stdout.split(/\r?\n/u).slice(0, -1)) {
    const [, sign, whole, fraction = '', exponent = '0'] =
      decimal.exec(line) ?? [];
    if ((!whole && !fraction) || !Number.isSafeInteger(Number(exponent))) {
      return null;
    }
    const digits = (whole + fraction).replace(/^0+/u, '');
    const coefficient = digits.replace(/0+$/u, '');
    const shift = BigInt(digits.length - coefficient.length - fraction.length);
    values.push(
      coefficient
        ? `${sign === '-' ? '-' : ''}${coefficient}e${BigInt(exponent) + shift}`
        : '0'
    );
  }
  return values.join('\n');
}

const sourceFor = (test, target) =>
  target === 'javascript' ? test.source : test.sources?.[target];
const fileValues = (value) =>
  value &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.entries(value).every(
    ([name, contents]) => isFixturePath(name) && isFixtureFileValue(contents)
  );

function malformedOutput(run) {
  if (
    !run ||
    !isString(run.stdout) ||
    (run.stderr !== undefined && !isString(run.stderr))
  ) {
    return true;
  }
  return (
    run.stdoutFormat !== undefined &&
    (run.stdoutFormat !== 'decimal-lines' || decimalLines(run.stdout) === null)
  );
}

function malformedRun(run) {
  return (
    malformedOutput(run) ||
    !validStdin(run) ||
    !validFilesystem(run) ||
    (run.args !== undefined &&
      (!Array.isArray(run.args) || !run.args.every(isString))) ||
    (run.files !== undefined && !fileValues(run.files)) ||
    (run.written !== undefined && !fileValues(run.written))
  );
}

function validBinary(test, format) {
  const bytes = test.binaries?.[format];
  return (
    Array.isArray(bytes) &&
    bytes.length > 0 &&
    test.runs?.length === bytes.length &&
    bytes.every(
      (value) =>
        isString(value) &&
        value &&
        Buffer.from(value, 'base64').toString('base64') === value
    )
  );
}

// Full inventory always uses every profile. Only supplemental native probes
// can validate a narrower set of inputs.
export function caseProblems(test, task) {
  const issues = inputProblems(test, task, rosettaTargets, binaryFormats);
  if (test?.revision === task.revision) {
    issues.push(...fixtureKeyProblems(test));
  }
  return issues;
}

// Unknown keys are often misspelled language IDs. They should never turn a
// corrupt optional draft input into a warning about work still to do.
function fixtureKeyProblems(test) {
  const issues = [];
  for (const [field, supported] of [
    ['sources', rosettaTargets],
    ['binaries', binaryFormats],
  ]) {
    const inputs = test[field];
    if (inputs === undefined) {
      continue;
    }
    if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) {
      issues.push(`malformed ${field} map`);
      continue;
    }
    const unknown = Object.keys(inputs).filter((id) => !supported.includes(id));
    if (unknown.length) {
      issues.push(`unknown ${field}: ${unknown.join(', ')}`);
    }
  }
  return issues;
}

function inputProblems(test, task, targets, formats) {
  if (!test || test.revision !== task.revision) {
    return ['missing contract for the pinned revision'];
  }
  const problems = [];
  if (!isString(test.source)) {
    problems.push('missing reference program');
  }
  const missingSources = targets.filter(
    (target) => target !== 'javascript' && !isString(sourceFor(test, target))
  );
  if (missingSources.length) {
    problems.push(
      `missing independent source coverage (${missingSources.length}/${targets.length - 1} non-reference language identifiers)`
    );
  }
  if (
    !Array.isArray(test.runs) ||
    !test.runs.length ||
    test.runs.some(
      (run) =>
        malformedRun(run) ||
        (run.randomDraws !== undefined && !isRandomDrawFixture(run.randomDraws))
    )
  ) {
    problems.push('missing or malformed behavioral expectations');
  }
  for (const format of formats) {
    if (!validBinary(test, format)) {
      problems.push(`missing ${format} source fixtures`);
    }
  }
  return problems;
}

async function loadContracts(tasks) {
  const tests = new Map();
  const ids = new Set(tasks.map(({ pageid }) => pageid));
  for (const file of await readdir(directory)) {
    if (!file.endsWith('.json')) {
      continue;
    }
    const pageid = Number(file.slice(0, -5));
    if (!ids.has(pageid) || file !== `${pageid}.json`) {
      throw new Error(
        `Contract ${file} has no corresponding task in the pinned catalog`
      );
    }
    tests.set(
      pageid,
      JSON.parse(await readFile(new URL(file, directory), 'utf8'))
    );
  }
  const recipes = await readFile(controlledFile, 'utf8');
  attachControlled(tests, recipes.trimEnd().split('\n'));
  const editions = await readFile(editionFile, 'utf8');
  attachEditions(tests, editions.trimEnd().split('\n'));
  const { tasks: integers } =
    await import('../examples/rosetta/integer-search/tasks.mjs');
  attachSupplement(
    tests,
    recipes.trimEnd().split('\n'),
    integers,
    await readFile(supplementFile, 'utf8')
  );
  attachTyped(
    tests,
    recipes.trimEnd().split('\n'),
    await readFile(typedFile, 'utf8')
  );
  attachWasm(
    tests,
    recipes.trimEnd().split('\n'),
    await readFile(wasmFile, 'utf8')
  );
  if (tests.has(8030)) {
    tests.set(8030, helloLesson(tests.get(8030), tests.get(19)));
  }
  return tests;
}

export function inventoryProblems(tasks, contracts, check = caseProblems) {
  return tasks.flatMap((task) => {
    const problems = check(contracts.get(task.pageid), task);
    return problems.length ? [{ ...task, problems }] : [];
  });
}

// A current source may already exist on an otherwise incomplete page.
function fixtureCounts(tasks, contracts) {
  const groups = new Map();
  for (const id of [...rosettaTargets, ...binaryFormats]) {
    const count = tasks.filter(({ pageid, revision }) => {
      const fixture = contracts.get(pageid);
      return (
        fixture?.revision === revision &&
        (binaryFormats.includes(id)
          ? validBinary(fixture, id)
          : verifiedInput(fixture, id) || isString(sourceFor(fixture, id)))
      );
    }).length;
    if (!groups.has(count)) {
      groups.set(count, []);
    }
    groups.get(count).push(id);
  }
  return [
    'Current source fixtures by profile (including incomplete contracts)',
    ...[...groups].flatMap(([count, ids]) => {
      if (groups.size === 1) {
        return [
          `  ${count}/${tasks.length} for all ${ids.length} profiles and formats`,
        ];
      }
      if (ids.length > 8 && count > 0) {
        const lines = [
          `  ${count}/${tasks.length} each for ${ids.length} profiles and formats`,
        ];
        for (let i = 0; i < ids.length; i += 8) {
          lines.push(`    ${ids.slice(i, i + 8).join(', ')}`);
        }
        return lines;
      }
      return ids.map((id) => `  ${id} ${count}/${tasks.length}`);
    }),
  ];
}

export function inventoryReport(
  tasks,
  contracts,
  gaps,
  diagnoses = new Map(),
  audit
) {
  const reasons = new Map();
  const issues = new Map(
    gaps.map(({ pageid, problems }) => [pageid, problems])
  );
  const counts = {
    populated: 0,
    incomplete: 0,
    stale: 0,
    absent: 0,
    drafts: 0,
  };
  const candidates = [];
  const rows = tasks.map(({ pageid, title, revision }) => {
    const problems = issues.get(pageid);
    const contract = contracts.get(pageid);
    let status = 'populated';
    if (!contracts.has(pageid)) {
      status = 'absent';
    } else if (contract?.revision !== revision) {
      status = 'stale';
    } else if (problems) {
      status = 'incomplete';
      if (contract.scope === 'priority') {
        counts.drafts++;
      }
    }
    counts[status]++;
    const detail = problems ? ` — ${problems.join(', ')}` : '';
    const reason = status === 'absent' && diagnoses.get(pageid);
    if (reason) {
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
      if (audit?.review?.has(pageid) && candidates.length < 5) {
        candidates.push(`  ${pageid} ${title} — ${reason}`);
      }
    }
    const annotation = reason ? ` (${auditDate} audit: ${reason})` : '';
    return `${status.padEnd(10)} ${pageid} ${title}${detail}${annotation}`;
  });
  const breakdown = `${counts.absent} absent, ${counts.stale} stale, ${counts.incomplete} incomplete (${counts.drafts} priority drafts, ${counts.incomplete - counts.drafts} other partial contracts)`;
  const summary = [
    `Rosetta Code fixture inventory (${rosettaTargets.length} textual profiles, ${binaryFormats.length} binary formats)`,
    progressBar(counts.populated, tasks.length, 'populated'),
    breakdown,
    ...(candidates.length
      ? [
          'Absent pages to review for independent contracts (up to five published leads)',
          ...candidates,
        ]
      : []),
    'Native execution and ontology equivalence are checked separately.',
    ...fixtureCounts(tasks, contracts),
    ...(audit
      ? publishedReport(
          audit,
          tasks.length,
          languageListing.map(({ id }) => id)
        )
      : []),
    ...(reasons.size
      ? [
          `Published example audit on ${auditDate}, best observation per absent task`,
          ...[...reasons]
            .sort((a, b) => b[1] - a[1])
            .map(([reason, count]) => `  ${count} ${reason}`),
        ]
      : []),
  ].join('\n');
  return { summary, rows, breakdown };
}

async function printReport(
  title,
  { summary, rows, details = 'All tasks by page ID' }
) {
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      `## ${title}\n\n    ${summary.replaceAll('\n', '\n    ')}\n\n<details><summary>${details}</summary>\n\n    ${rows.join('\n    ')}\n\n</details>\n`
    );
  }
  if (process.env.ROSETTA_VERBOSE === '1') {
    console.log(rows.join('\n'));
  }
}

export function assertBehavior(observe, code, target, runs) {
  const fixtures = runs.map((run) => ({
    ...run,
    written: Object.keys(run.written ?? {}),
  }));
  const observations =
    observe === observeProgram
      ? observePrograms(code, target, fixtures)
      : undefined;
  for (const [index, run] of runs.entries()) {
    const written = Object.entries(run.written ?? {});
    const expected = {
      stdout: run.stdout,
      files: written.map(([name, contents]) => [
        name,
        fixtureFileBytes(contents),
      ]),
    };
    const actual = observations
      ? observations[index]
      : observe(code, target, fixtures[index]);
    if (actual.files.length !== expected.files.length) {
      throw new Error('observed file count differs');
    }
    let stdout = actual.stdout;
    if (run.stdoutFormat === 'decimal-lines') {
      const expectedDecimals = decimalLines(run.stdout);
      if (expectedDecimals === null) {
        throw new Error('expected stdout must contain decimal lines');
      }
      if (decimalLines(stdout) === expectedDecimals) {
        stdout = run.stdout;
      }
    }
    compareExecution(expected, stdout, actual.files);
    if (run.stderr !== undefined && actual.stderr !== run.stderr) {
      throw new Error(
        `stderr differs: expected ${JSON.stringify(run.stderr)}, observed ${JSON.stringify(actual.stderr)}`
      );
    }
  }
}

// A CLI can translate and check the same program in one process. Keep the
// separate steps for in-process engines and for checking supplied output.
export function checkedTranslation(engine, source, from, to) {
  if (engine.translateChecked) {
    return engine.translateChecked(source, from, to);
  }
  const output = binaryFormats.includes(from)
    ? engine.binary(source, from, to)
    : engine.translate(source, from, to);
  engine.assertMeaning(source, output, from, to);
  return output;
}

// Each engine must emit a strict translation and be able to read it back.
// Check the model for source/target equivalence and use an independent
// expected result for executions. Controlled natural languages are
// executable by reading them back to JavaScript.
function verifyRoundTrip(test, target, engine, observe) {
  const { source, runs } = test;
  const translation = checkedTranslation(engine, source, 'javascript', target);
  const roundTrip = checkedTranslation(
    engine,
    translation,
    target,
    'javascript'
  );
  assertBehavior(observe, roundTrip, 'javascript', runs);
  return translation;
}

export function verifyPair(test, target, engine, observe = observeProgram) {
  const translation = verifyRoundTrip(test, target, engine, observe);
  if (!natural.has(target)) {
    assertBehavior(observe, translation, target, test.runs);
  }
}

export function verifySource(test, from, engine, observe = observeProgram) {
  const source = sourceFor(test, from);
  if (!isString(source)) {
    throw new Error(`Missing independent ${from} source fixture`);
  }
  const translation = checkedTranslation(engine, source, from, 'javascript');
  assertBehavior(observe, translation, 'javascript', test.runs);
}

function command(binary, args, input) {
  return execFileSync(binary, args, {
    encoding: 'utf8',
    input,
    maxBuffer: 8 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: 30_000,
  });
}

export function javascriptEngine(reader = translator) {
  return {
    name: 'JavaScript',
    translate: (source, from, to) =>
      reader.translate(source, from, to, { mode: 'literal' }),
    assertMeaning(source, translation, from = 'javascript', to = 'javascript') {
      const { equivalent, differences } = checkEquivalence(reader, {
        source,
        from,
        to,
        translation,
      });
      if (!equivalent) {
        throw new Error(
          `Ontology read-back differs: ${JSON.stringify(differences)}`
        );
      }
    },
    binary(source, from, to = 'javascript') {
      return from === 'wasm'
        ? reader.translateWasm(source, to, { mode: 'literal' })
        : reader.translateJvmClass(source, to, {
            mode: 'literal',
          });
    },
  };
}

export function rustEngine(path) {
  const binary = resolve(path);
  requireMatchingTargets(JSON.parse(command(binary, ['languages', '--json'])));
  const translate = (source, from, to, ...flags) =>
    command(
      binary,
      [
        'translate',
        from,
        to,
        '-',
        '--mode',
        'literal',
        '--all-or-nothing',
        ...flags,
      ],
      source
    );
  return {
    name: 'Rust',
    translateBatch: (requests) =>
      JSON.parse(
        command(
          binary,
          ['translate-checked-batch', '-'],
          JSON.stringify(requests)
        )
      ),
    translate,
    translateChecked: (source, from, to) =>
      translate(source, from, to, '--check-equivalence'),
    assertMeaning(source, translation, from = 'javascript', to = 'javascript') {
      const directory = mkdtempSync(join(tmpdir(), 'rosetta-meaning-'));
      try {
        const output = join(directory, 'translation.js');
        writeFileSync(output, translation);
        command(
          binary,
          ['check-equivalence', from, to, '-', output, '--json'],
          source
        );
      } catch (error) {
        const details = [error.stderr?.trim(), error.stdout?.trim()]
          .filter(Boolean)
          .join('\n');
        throw new Error(details || error.message, { cause: error });
      } finally {
        rmSync(directory, { recursive: true, force: true });
      }
    },
    binary: (source, from, to = 'javascript') => translate(source, from, to),
  };
}

// Keep each batch below the per-command budget and discard all results at
// the end of the task. Binary inputs still use the byte-preserving CLI.
export function prepareChecked(engine, test, targets, direct = false) {
  if (!engine.translateBatch) {
    return engine;
  }
  const results = new Map();
  const key = ({ source, from, to }) => JSON.stringify([from, to, source]);
  function batch(inputs) {
    // When the generated code and the independent program are byte-for-byte
    // identical, both observations must use the same checked result.
    const distinct = new Map(inputs.map((request) => [key(request), request]));
    const requests = [...distinct.values()].filter(
      (item) => !results.has(key(item))
    );
    for (let i = 0; i < requests.length; i += 16) {
      const chunk = requests.slice(i, i + 16);
      let rows;
      try {
        rows = engine.translateBatch(chunk);
      } catch (failure) {
        // A process failure gives no reliable result for any request in
        // this chunk. Keep the remaining chunks and engines observable.
        const detail = failure.stderr?.toString().trim() || failure.message;
        rows = chunk.map(() => ({ error: `Checked batch failed: ${detail}` }));
      }
      if (!Array.isArray(rows) || rows.length !== chunk.length) {
        throw new Error('Checked batch returned the wrong number of results');
      }
      for (const [index, row] of rows.entries()) {
        if (isString(row?.translation) === isString(row?.error)) {
          throw new Error(
            'Expected exactly one translation or error per result'
          );
        }
        results.set(key(chunk[index]), row);
      }
    }
  }
  const forward = targets.map((to) => ({
    source: test.source,
    from: 'javascript',
    to,
  }));
  batch(forward);
  const reverse = [];
  for (const request of forward) {
    const { translation } = results.get(key(request));
    const from = request.to;
    if (isString(translation)) {
      reverse.push({ source: translation, from, to: 'javascript' });
    }
    const source = sourceFor(test, from);
    if (from !== 'javascript' && isString(source)) {
      reverse.push({ source, from, to: 'javascript' });
      if (direct && priorityLanguages.includes(from)) {
        for (const to of priorityLanguages) {
          if (to !== 'javascript' && to !== from && targets.includes(to)) {
            reverse.push({ source, from, to });
          }
        }
      }
    }
  }
  batch(reverse);
  return {
    ...engine,
    translateChecked(source, from, to) {
      if (!isString(source)) {
        return checkedTranslation(engine, source, from, to);
      }
      const row = results.get(key({ source, from, to }));
      if (!row || isString(row.error)) {
        throw new Error(
          row?.error ?? `Missing checked translation ${from} → ${to}`
        );
      }
      return row.translation;
    },
  };
}

function verifyBinaryFixtures(
  test,
  { title, engines, formats, report, observe, check, record }
) {
  for (const format of formats) {
    const bytes = test.binaries?.[format];
    if (!validBinary(test, format)) {
      record(format, 'binary fixture', false);
      report(`${title} / ${format} source: Missing ${format} source fixtures`);
      continue;
    }
    // A single executable often handles every input. Preserve case order and
    // verify every observation, including when a task uses distinct binaries.
    const samples = [];
    for (const [index, encoded] of bytes.entries()) {
      if (index === 0 || bytes[index - 1] !== encoded) {
        samples.push({ sample: Buffer.from(encoded, 'base64'), runs: [] });
      }
      samples.at(-1).runs.push(test.runs[index]);
    }
    check(format, `native ${format} reference behavior`, () => {
      for (const { sample, runs } of samples) {
        assertBehavior(observe, sample, format, runs);
      }
    });
    for (const engine of engines) {
      check(format, `${engine.name} ${format} source`, () => {
        for (const { sample, runs } of samples) {
          const output = checkedTranslation(
            engine,
            sample,
            format,
            'javascript'
          );
          assertBehavior(observe, output, 'javascript', runs);
        }
      });
    }
  }
}

function direction(engine, from, to) {
  return from !== to &&
    priorityLanguages.includes(from) &&
    priorityLanguages.includes(to)
    ? `${engine.name} / ${from} → ${to}`
    : undefined;
}

// verifyPair and verifySource already observe both directions involving JS.
// Exercise the other six paths directly, including the target compiler.
function verifyDirect(test, targets, engine, check, observe) {
  const others = priorityLanguages.filter(
    (id) => id !== 'javascript' && targets.includes(id)
  );
  for (const from of others) {
    for (const to of others) {
      if (from !== to) {
        check(
          to,
          `${engine.name} / ${from} → ${to}`,
          () => {
            const source = sourceFor(test, from);
            if (!isString(source)) {
              throw new Error(`Missing independent ${from} source fixture`);
            }
            const generated = checkedTranslation(engine, source, from, to);
            assertBehavior(observe, generated, to, test.runs);
          },
          direction(engine, from, to)
        );
      }
    }
  }
}

function verifyReferences(test, targets, check, observe) {
  for (const target of targets) {
    const source = sourceFor(test, target);
    if (target !== 'javascript' && !natural.has(target) && isString(source)) {
      check(target, `independent ${target} reference behavior`, () =>
        assertBehavior(observe, source, target, test.runs)
      );
    }
  }
}

// Different engines and source languages often emit byte-identical programs.
// Share only the runtime result, never translation, readback or comparison.
function taskObserver(runs, runProgram, verbose) {
  if (
    runs.length !== 1 ||
    Object.keys(runs[0]).some((key) => key !== 'stdout')
  ) {
    return runProgram;
  }
  const observations = new Map();
  return (code, target, fixture) => {
    if (typeof code !== 'string') {
      return runProgram(code, target, fixture);
    }
    if (!observations.has(target)) {
      observations.set(target, new Map());
    }
    const observed = observations.get(target);
    if (!observed.has(code)) {
      observed.set(code, runProgram(code, target, fixture));
    } else if (verbose) {
      console.error(`REUSE identical ${target} program in this task`);
    }
    return observed.get(code);
  };
}

// Different inputs frequently read back to the same executable.
// The fixture includes stdin, argv, random draws, file inputs and output paths.
// Share only an exact observation within this task, never a comparison.
export function fixtureObserver(observe = observeProgram) {
  const results = new Map();
  return (code, target, fixture) => {
    const key = JSON.stringify([target, code, fixture]);
    if (!results.has(key)) {
      results.set(key, observe(code, target, fixture));
    }
    return results.get(key);
  };
}

function verifyOutput(
  test,
  target,
  engine,
  check,
  observe,
  { execute, independent }
) {
  if (!execute) {
    const label = `${engine.name} / javascript → ${target} → javascript`;
    check(
      `${target} (readback)`,
      label,
      () => verifyRoundTrip(test, target, engine, observe),
      label
    );
    return;
  }
  check(
    target,
    `${engine.name} → ${target}`,
    () => verifyPair(test, target, engine, observe),
    independent
      ? direction(engine, 'javascript', target)
      : `${engine.name} / javascript → ${target} (native + readback)`
  );
  if (target !== 'javascript' && independent) {
    check(
      target,
      `${engine.name} ← independent ${target} source`,
      () => verifySource(test, target, engine, observe),
      direction(engine, target, 'javascript')
    );
  }
}

export function verifyContract(
  test,
  { title },
  engines,
  report,
  targets = rosettaTargets,
  {
    observe: runProgram = observeProgram,
    formats = binaryFormats,
    record = () => {},
    direct = false,
    generatedTargets = [],
    readbackTargets = [],
  } = {}
) {
  const verbose = process.env.ROSETTA_VERBOSE === '1';
  const observe = taskObserver(test.runs, runProgram, verbose);
  const check = (target, label, run, pair) => {
    const stage = `${title} / ${label}`;
    if (verbose) {
      console.error(`CHECK ${stage}`);
    }
    try {
      run();
      record(target, label, true, pair);
      if (verbose) {
        console.error(`PASS ${stage}`);
      }
    } catch (error) {
      record(target, label, false, pair);
      report(`${stage}: ${error.stderr?.trim() || error.message}`);
    }
  };
  check('javascript', 'reference behavior', () =>
    assertBehavior(observe, test.source, 'javascript', test.runs)
  );
  verifyReferences(test, targets, check, observe);
  verifyBinaryFixtures(test, {
    title,
    engines,
    formats,
    report,
    observe,
    check,
    record,
  });
  // Native checks take precedence over readback alone. Only the
  // independently supplied sources can exercise verifySource.
  const executionTargets = new Set([...targets, ...generatedTargets]);
  const outputs = [...new Set([...executionTargets, ...readbackTargets])];
  const controlled = fixtureObserver(observe);
  for (const original of engines) {
    const engine = prepareChecked(original, test, outputs, direct);
    if (direct) {
      verifyDirect(test, targets, engine, check, observe);
    }
    for (const target of outputs) {
      verifyOutput(
        test,
        target,
        engine,
        check,
        natural.has(target) ? controlled : observe,
        {
          execute: executionTargets.has(target),
          independent: targets.includes(target),
        }
      );
    }
  }
}

function reportFailure(problem) {
  console.error(problem);
  process.exitCode = 1;
}

function probe(tasks, contracts, pageId, selection, binary, { formats }) {
  const task = tasks.find(({ pageid }) => String(pageid) === pageId);
  const targets = [...new Set(selection?.split(','))];
  if (
    !task ||
    !targets.length ||
    targets.some((target) => !rosettaTargets.includes(target))
  ) {
    throw new Error(
      'Provide a pinned Rosetta Code page ID and one or more supported targets'
    );
  }
  const test = contracts.get(task.pageid);
  if (
    test?.revision !== task.revision ||
    typeof test.source !== 'string' ||
    !Array.isArray(test.runs) ||
    !test.runs.length
  ) {
    throw new Error(`Missing reference behavior for ${task.title}`);
  }
  const engines = [javascriptEngine()];
  if (binary) {
    engines.push(rustEngine(binary));
  }
  verifyContract(test, task, engines, reportFailure, targets, { formats });
  if (!process.exitCode) {
    console.log(
      `Verified ${task.title} for ${targets.join(', ')} with ${engines.map(({ name }) => name).join(' and ')}`
    );
  }
}

export function verificationReport(
  tasks,
  verify,
  report,
  progress,
  targets = rosettaTargets,
  formats = binaryFormats
) {
  const counts = verificationCounts();
  let passed = 0;
  const rows = [];
  for (const task of tasks) {
    let failures = 0;
    const { record, finish } = counts.task();
    verify(
      task,
      (message) => {
        failures++;
        report(message);
      },
      record
    );
    finish();
    if (!failures) {
      passed++;
    }
    const status = failures
      ? `failed (${failures} error${failures === 1 ? '' : 's'})`
      : 'passed';
    rows.push(`${status} ${task.pageid} ${task.title}`);
    progress(progressBar(rows.length, tasks.length, 'checked'), rows.at(-1));
  }
  return {
    summary: [
      progressBar(passed, tasks.length, 'passed'),
      `${tasks.length - passed} failed across ${targets.length} textual profiles and ${formats.length} binary formats in both engines`,
      ...counts.summary(),
    ].join('\n'),
    rows,
  };
}

async function verifyTasks(
  tasks,
  contracts,
  binary,
  title,
  targets = rosettaTargets,
  { formats = binaryFormats, generatedTargets = [], readbackTargets = [] } = {}
) {
  const engines = [javascriptEngine(), rustEngine(binary)];
  const interactive =
    process.stderr.isTTY && process.env.ROSETTA_VERBOSE !== '1';
  const clear = () => {
    if (interactive) {
      process.stderr.write('\r\x1b[2K');
    }
  };
  const result = verificationReport(
    tasks,
    (task, report, record) =>
      verifyContract(
        contracts.get(task.pageid),
        task,
        engines,
        report,
        targets,
        { record, direct: true, formats, generatedTargets, readbackTargets }
      ),
    (message) => {
      clear();
      reportFailure(message);
    },
    (line, result) => {
      if (interactive) {
        process.stderr.write(`\r${line}`);
      } else if (process.env.CI || process.env.ROSETTA_VERBOSE === '1') {
        console.error(`${line} ${result}`);
      }
    },
    [...new Set([...targets, ...generatedTargets, ...readbackTargets])],
    formats
  );
  clear();
  console.log(title);
  await printReport(title, result);
}

// A missing page, a partial draft or absent inputs for newly listed
// languages are coverage gaps. Preserve every pinned source and binary.
// A stale revision or malformed input must still fail the inventory.
export function coverageOnly(gaps, contracts) {
  return gaps.every((task) => {
    if (!contracts.has(task.pageid)) {
      return true;
    }
    const test = contracts.get(task.pageid);
    const draft = test?.scope === 'priority';
    return (
      Boolean(test) &&
      !fixtureKeyProblems(test).length &&
      Object.keys(test.sources ?? {}).every(
        (id) => verifiedInput(test, id) || isString(test.sources[id])
      ) &&
      !inputProblems(
        test,
        task,
        draft ? priorityLanguages : probeTargets,
        draft ? Object.keys(test.binaries ?? {}) : binaryFormats
      ).length
    );
  });
}

// Every direction shard validates the entire inventory and emits the same
// gating output. Only the first posts a shared warning. Broken inputs always
// fail locally, regardless of the shard or the incomplete-coverage setting.
export function inventoryPlan(tasks, contracts, gaps, env = process.env) {
  const [first] = selectTaskShard(tasks, env.ROSETTA_DIRECTION_SHARD);
  const blockers = gaps.filter((task) => !coverageOnly([task], contracts));
  const warning =
    gaps.length > 0 &&
    !blockers.length &&
    env.ROSETTA_WARN_INCOMPLETE === 'true';
  return { blockers, warning, primary: first === tasks[0] };
}

async function reportInventory(tasks, contracts, gaps) {
  const plan = inventoryPlan(tasks, contracts, gaps);
  const audit = await publishedAudit(tasks);
  const inventory = inventoryReport(
    tasks,
    contracts,
    gaps,
    audit.diagnoses,
    audit
  );
  if (plan.warning && process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, 'incomplete=true\n');
  }
  if (
    plan.primary ||
    process.env.ROSETTA_VERBOSE === '1' ||
    plan.blockers.length
  ) {
    await printReport('Rosetta Code task coverage', inventory);
  }
  if (plan.warning && !plan.primary) {
    console.log(
      'Full inventory checked. See direction shard 1 for the shared coverage warning and task report.'
    );
  } else if (gaps.length) {
    reportGaps('inventory', gaps, tasks.length, {
      ...plan,
      breakdown: inventory.breakdown,
    });
  } else {
    console.log(
      `Found current contracts for all ${tasks.length} Rosetta Code tasks`
    );
  }
}

function reportGaps(
  mode,
  gaps,
  total,
  { blockers = [], warning = false, breakdown } = {}
) {
  let visible = blockers.length ? blockers : gaps;
  if (process.env.ROSETTA_VERBOSE === '1') {
    visible = mode === 'inventory' ? [] : gaps;
  } else {
    if (warning) {
      const seen = new Set();
      visible = gaps.filter(({ problems }) => {
        const key = problems.join('\n');
        if (seen.has(key)) {
          return false;
        }
        seen.add(key);
        return true;
      });
    }
    visible = visible.slice(0, 12);
  }
  for (const { pageid, title, problems } of visible) {
    console.error(`${title} (${pageid}): ${problems.join(', ')}`);
  }
  const detail = breakdown
    ? ` ${breakdown}. See examples/rosetta/README.md.`
    : '';
  const message = `${gaps.length} of ${total} Rosetta Code tasks have incomplete contracts across ${rosettaTargets.length} target language identifiers.${detail} Set ROSETTA_VERBOSE=1 for all gaps.`;
  if (warning) {
    console.warn(`::warning::${message}`);
  } else {
    reportFailure(message);
  }
}

// Translate the independent programs directly in each direction. This
// exercises pairs that a round trip through the JS reference cannot cover.
export function checkDirections(
  tasks,
  contracts,
  engine,
  fail,
  languages = priorityLanguages,
  sources = languages
) {
  const results = [];
  const rows = [];
  const available = tasks.filter(({ pageid }) => contracts.has(pageid));
  if (!available.length) {
    throw new Error('No Rosetta Code contracts to compare');
  }
  for (const from of sources) {
    if (!languages.includes(from)) {
      throw new Error(`Unknown source language ${from}`);
    }
    const targets = languages.filter((to) => to !== from);
    const successes = new Map(targets.map((to) => [to, 0]));
    for (const { pageid, title, revision } of available) {
      const fixture = contracts.get(pageid);
      for (const to of targets) {
        try {
          if (
            fixture?.revision !== revision ||
            !isString(sourceFor(fixture, from))
          ) {
            throw new Error('Missing current source');
          }
          checkedTranslation(engine, sourceFor(fixture, from), from, to);
          successes.set(to, successes.get(to) + 1);
        } catch (error) {
          const label = `${pageid} ${title} / ${from} → ${to}`;
          rows.push(label);
          fail(`${label}: ${error.stderr?.trim() || error.message}`);
        }
      }
    }
    for (const [to, success] of successes) {
      results.push(
        `  ${from.padEnd(10)} → ${to.padEnd(10)} ${success}/${available.length} equivalent, ${available.length - success} failed`
      );
    }
  }
  return {
    details: 'Failed directions',
    summary: [
      `${engine.name} engine, current independent sources with recursive ontology read-back`,
      `${available.length}/${tasks.length} tasks with contract files, ${tasks.length - available.length} absent. No native execution in this check.`,
      ...results,
    ].join('\n'),
    rows,
  };
}

// Hosted runners can check each source independently. Keep the local default
// serial and consume every child's result even if the first one fails.
function runDirectionSource(from) {
  return new Promise((resolveChild, reject) => {
    const child = spawn(
      process.execPath,
      [fileURLToPath(import.meta.url), 'directions', '--from', from],
      { stdio: 'inherit' }
    );
    child.once('error', reject);
    child.once('close', (code, signal) => {
      if (code === 0) {
        resolveChild();
      } else {
        reject(new Error(`${from} translations failed (${signal ?? code})`));
      }
    });
  });
}

export async function checkDirectionSources(run = runDirectionSource) {
  const results = await Promise.allSettled(priorityLanguages.map(run));
  const failures = results.filter(({ status }) => status === 'rejected');
  if (failures.length) {
    throw new AggregateError(
      failures.map(({ reason }) => reason),
      `${failures.length} source languages failed`
    );
  }
}

const usage = `Usage: node scripts/check-rosetta.mjs inventory
       node scripts/check-rosetta.mjs directions [Rust translator | --parallel | --from LANGUAGE]
       node scripts/check-rosetta.mjs probe-priority <Rust translator> [INDEX/COUNT]
       node scripts/check-rosetta.mjs verify <Rust translator> [INDEX/COUNT]
       node scripts/check-rosetta.mjs probe-integers <group> <Rust translator>
       node scripts/check-rosetta.mjs probe <page ID> <target[,target...]> [Rust translator]
       node scripts/check-rosetta.mjs probe-text <page ID> <target[,target...]> [Rust translator]`;

export function remainingTasks(tasks, contracts, integers) {
  const scheduled = new Set(integers.map(({ pageid }) => pageid));
  return tasks.filter(
    ({ pageid }) => contracts.has(pageid) && !scheduled.has(pageid)
  );
}

// Keep the full set of binary and source requirements on existing cases.
// Explicit four-language drafts must still run their independent references,
// all directed pairs and both engines before the other inputs are available.
export function priorityGroups(remaining, contracts, profiles = []) {
  return [false, true].map((draft) => {
    const tasks = remaining.filter(
      ({ pageid }) => (contracts.get(pageid)?.scope === 'priority') === draft
    );
    const formats = draft ? [] : binaryFormats;
    const targets = draft
      ? [...priorityLanguages, ...profiles]
      : priorityLanguages;
    const problems = tasks.flatMap((task) => {
      const fixture = contracts.get(task.pageid);
      const issues = inputProblems(
        fixture,
        task,
        draft ? targets : probeTargets,
        formats
      );
      return issues.length ? [{ ...task, problems: issues }] : [];
    });
    const generatedTargets = draft
      ? [
          'c',
          'ruby',
          'cpp',
          'java',
          'typescript',
          'javascript@es5',
          'php',
          'perl',
          ...pythonEditions,
          'lua',
          'lua@5.1',
          'r',
        ].filter((id) => !targets.includes(id))
      : [];
    // Exercise wider readers and writers even where native compilation
    // needs a separate toolchain. Never count them as independent sources.
    const readbackTargets = draft
      ? [
          'nim',
          'julia',
          'dart',
          'zig',
          'scala',
          'scala@2.9',
          'kotlin',
          'groovy',
          'csharp',
          'swift',
          'vb',
          'd',
          'ada',
          'pascal',
        ].filter((id) => !targets.includes(id))
      : [];
    return {
      tasks,
      formats,
      targets,
      problems,
      generatedTargets,
      readbackTargets,
    };
  });
}

async function probeGroup(mode, tasks, contracts, args) {
  const { tasks: integers, integerGroups } =
    await import('../examples/rosetta/integer-search/tasks.mjs');
  if (mode === 'probe-priority') {
    // The integer groups already cover these languages in their own jobs.
    const remaining = selectPriorityShard(
      remainingTasks(tasks, contracts, integers),
      args[1]
    );
    for (const group of priorityGroups(remaining, contracts, [
      ...recipeProfiles,
      ...additionalControlled,
      ...pythonEditions,
    ])) {
      if (!group.tasks.length) {
        continue;
      }
      if (group.problems.length) {
        reportGaps(mode, group.problems, group.tasks.length);
        continue;
      }
      const scope = args[1] ? ` (shard ${args[1]})` : '';
      await verifyTasks(
        group.tasks,
        contracts,
        args[0],
        group.formats.length
          ? `Rosetta Code native probes outside integer groups${scope}`
          : `Rosetta Code four-language drafts with ${controlledProfiles.length + additionalControlled.length} controlled inputs, TypeScript, ES5, Lua 5.4 and 5.1, Ruby, PHP, PHP 5, Perl, R and Julia, ${pythonEditions.length} Python editions, ${group.generatedTargets.length} additional native profiles and ${group.readbackTargets.length} readback profiles${scope}`,
        group.targets,
        group
      );
    }
    return;
  }
  const [group, binary] = args;
  const members = selectIntegerTasks(tasks, integerGroups, group);
  const gaps = inventoryProblems(members, contracts, probeProblems);
  if (gaps.length) {
    reportGaps(mode, gaps, members.length);
    return;
  }
  const targets = [
    ...priorityLanguages,
    'c',
    'ruby',
    'wat',
    'arm64',
    'gas',
    'nasm',
    'llvm',
    'jvm',
    'cil',
    'sql',
  ];
  await verifyTasks(
    members,
    contracts,
    binary,
    `Rosetta Code native probes (${group})`,
    targets
  );
}

async function reportDirections(args) {
  if (args[0] === '--parallel' && args.length === 1) {
    return checkDirectionSources();
  }
  const tasks = await readCatalog();
  const contracts = await loadContracts(tasks);
  const single = args[0] === '--from';
  if (single !== (args.length === 2)) {
    throw new Error(usage);
  }
  const engine = single
    ? javascriptEngine(createDirectionTranslator(args[1]))
    : args[0]
      ? rustEngine(args[0])
      : javascriptEngine();
  const sources = single ? [args[1]] : priorityLanguages;
  const shard = process.env.ROSETTA_DIRECTION_SHARD;
  await printReport(
    `Rosetta Code direct translations${single ? ` from ${args[1]}` : ''}`,
    checkDirections(
      selectTaskShard(tasks, shard),
      contracts,
      engine,
      reportFailure,
      priorityLanguages,
      sources
    )
  );
}

async function main(mode, ...args) {
  const isProbe = mode === 'probe' || mode === 'probe-text';
  const arities = new Map([
    ['inventory', [0]],
    ['directions', [0, 1, 2]],
    ['probe-priority', [1, 2]],
    ['verify', [1, 2]],
    ['probe-integers', [2]],
    ['probe', [2, 3]],
    ['probe-text', [2, 3]],
  ]);
  if (!arities.get(mode)?.includes(args.length)) {
    throw new Error(usage);
  }
  if (mode === 'directions') {
    return reportDirections(args);
  }
  const tasks = await readCatalog();
  const selected = mode === 'verify' ? selectTaskShard(tasks, args[1]) : tasks;
  const contracts = await loadContracts(tasks);
  if (mode === 'probe-priority' || mode === 'probe-integers') {
    await probeGroup(mode, tasks, contracts, args);
    return;
  }
  if (isProbe) {
    const [pageId, targets, binary] = args;
    const formats = mode === 'probe-text' ? [] : binaryFormats;
    probe(tasks, contracts, pageId, targets, binary, { formats });
    return;
  }
  const gaps = inventoryProblems(tasks, contracts);
  if (mode === 'inventory') {
    await reportInventory(tasks, contracts, gaps);
  } else if (gaps.length) {
    reportGaps(mode, gaps, tasks.length);
  } else {
    const scope = args[1] ? ` (shard ${args[1]})` : '';
    await verifyTasks(
      selected,
      contracts,
      args[0],
      `Rosetta Code conformance${scope}`
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main(...process.argv.slice(2));
}
