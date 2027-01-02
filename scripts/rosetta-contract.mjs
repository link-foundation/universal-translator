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

// Misspelled optional observations would otherwise be silently discarded by
// the native runner even when every translation passes the stdout check.
const runFields = new Set([
  'stdout',
  'stdoutFormat',
  'stderr',
  'input',
  'stdinFile',
  'args',
  'randomDraws',
  'files',
  'written',
  'directories',
  'emptyDirectories',
  'absent',
  'symlinks',
  'rootArgument',
]);

function unknownRunFields(run, index) {
  if (!run || typeof run !== 'object' || Array.isArray(run)) {
    return [];
  }
  const unknown = Object.keys(run).filter((key) => !runFields.has(key));
  return unknown.length
    ? [`unknown run ${index + 1} fields: ${unknown.join(', ')}`]
    : [];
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

// Page 96 explicitly asks for programs with no statements.
export function validSource(test, target, pageid) {
  const code = sourceFor(test, target);
  return isString(code) && (pageid === 96 || code.trim().length > 0);
}

// Check the format before giving inventory credit. Full decoding and
// execution are independent checks in the conformance shards.
function binaryHeader(value, format) {
  if (!isString(value)) {
    return false;
  }
  const buffer = Buffer.from(value, 'base64');
  if (buffer.length < 8 || buffer.toString('base64') !== value) {
    return false;
  }
  return format === 'wasm'
    ? buffer.readUInt32BE(0) === 0x0061736d && buffer.readUInt32LE(4) === 1
    : format === 'jvm-class' &&
        buffer.length >= 10 &&
        buffer.readUInt32BE(0) === 0xcafebabe &&
        buffer.readUInt16BE(6) >= 45 &&
        buffer.readUInt16BE(8) > 0;
}

function validBinary(test, format) {
  const bytes = test.binaries?.[format];
  return (
    Array.isArray(bytes) &&
    bytes.length > 0 &&
    test.runs?.length === bytes.length &&
    bytes.every((value) => binaryHeader(value, format))
  );
}

function inputProblems(test, task, targets, formats) {
  if (!test || test.revision !== task.revision) {
    return ['missing contract for the pinned revision'];
  }
  const problems = [];
  if (!validSource(test, 'javascript', task.pageid)) {
    problems.push('missing reference program');
  }
  const missingSources = targets.filter(
    (target) =>
      target !== 'javascript' && !validSource(test, target, task.pageid)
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
  if (Array.isArray(test.runs)) {
    problems.push(...test.runs.flatMap(unknownRunFields));
  }
  for (const format of formats) {
    if (!validBinary(test, format)) {
      problems.push(`missing ${format} source fixtures`);
    }
  }
  return problems;
}

// Decide before wrapping or batching the native observer. Injected observers
// still let unit tests exercise fixture comparisons with synthetic results.
export function skipObservation(observe) {
  return (
    observe === null ||
    (process.env.UT_TRANSLATION_ONLY === '1' && observe === observeProgram)
  );
}

export function assertBehavior(observe, code, target, runs) {
  if (skipObservation(observe)) {
    return;
  }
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
    if (process.env.ROSETTA_VERBOSE === '1' && stdout !== expected.stdout) {
      let offset = 0;
      while (stdout[offset] === expected.stdout[offset]) {
        offset++;
      }
      const preview = (text) => JSON.stringify(text.slice(offset, offset + 80));
      throw new Error(
        `${target} fixture ${index + 1}/${runs.length} stdout differs at offset ${offset}: expected ${preview(expected.stdout)}, observed ${preview(stdout)}`
      );
    }
    compareExecution(expected, stdout, actual.files);
    if (run.stderr !== undefined && actual.stderr !== run.stderr) {
      throw new Error(
        `stderr differs: expected ${JSON.stringify(run.stderr)}, observed ${JSON.stringify(actual.stderr)}`
      );
    }
  }
}

export { inputProblems, validBinary, sourceFor, isString };
