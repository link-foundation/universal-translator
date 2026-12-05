import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const thresholds = { lines: 94, functions: 95 };
const coverage = {
  source: { LF: 0, LH: 0, FNF: 0, FNH: 0 },
  cli: { LF: 0, LH: 0, FNF: 0, FNH: 0 },
};

for (const record of readFileSync(process.argv[2], 'utf8').split(
  'end_of_record'
)) {
  const name = record.match(/^SF:(.+)$/m)?.[1];
  if (!name) {
    continue;
  }
  const file = relative(process.cwd(), resolve(name)).replaceAll('\\', '/');
  const group = file.startsWith('js/src/')
    ? coverage.source
    : file.startsWith('bin/')
      ? coverage.cli
      : null;
  if (!group) {
    continue;
  }

  for (const [, metric, count] of record.matchAll(
    /^(LF|LH|FNF|FNH):(\d+)$/gm
  )) {
    group[metric] += Number(count);
  }
}

if (Object.values(coverage).some(({ LF, FNF }) => !LF || !FNF)) {
  throw new Error(
    'Bun coverage must contain line and function counts for both js/src and bin.'
  );
}

for (const [kind, found, hit] of [
  ['lines', 'LF', 'LH'],
  ['functions', 'FNF', 'FNH'],
]) {
  const total = coverage.source[found] + coverage.cli[found];
  const covered = coverage.source[hit] + coverage.cli[hit];
  const percent = (100 * covered) / total;
  console.log(
    `Bun coverage of js/src and bin: ${kind} ${percent.toFixed(2)}% (${covered}/${total})`
  );
  if (percent < thresholds[kind]) {
    console.error(`${kind} must reach ${thresholds[kind]}%.`);
    process.exitCode = 1;
  }
}
