// Read exactly the arithmetic, order and bounds we can prove. Values are
// parsed from executable input, never from comments or expected output.
import { sourceTree } from '../translation/source-syntax.js';
import templates from '../../../data/real-reductions.json' with { type: 'json' };
import {
  liftReduction,
  planReduction,
  validVectors,
} from '../meta/real-reductions.js';

function frame(target, squared, variant = 0) {
  const { script, value, fold } = templates[target];
  const term = squared ? `${value} * ${value}` : value;
  return `${script.join('\n')}\n`
    .replace('@fold', () => fold[variant])
    .replace('@term', () => term)
    .split('@rows');
}

export function writeReduction(program, target) {
  if (!Object.hasOwn(templates, target)) {
    return undefined;
  }
  const plan = planReduction(program);
  if (!plan) {
    return undefined;
  }
  const [start, end] = frame(target, plan.squared);
  const rows =
    target === 'sql'
      ? plan.rows
          .map((values, index) => `    (${index}, '[${values.join(',')}]')`)
          .join(',\n')
      : plan.rows.map((values) => values.join(' ')).join('\n');
  return start + rows + end;
}

function readRows(data, sql) {
  const lines = data.split(sql ? ',\n' : '\n');
  if (lines.length > 256) {
    return undefined;
  }
  const rows = [];
  for (const [index, line] of lines.entries()) {
    const match = sql
      ? /^ {4}\((0|[1-9]\d{0,2}), '\[(.*)\]'\)$/u.exec(line)
      : [line, index, line];
    if (!match || Number(match[1]) >= lines.length || rows[match[1]]) {
      return undefined;
    }
    const cells = match[2] ? match[2].split(sql ? ',' : ' ') : [];
    if (!cells.every((v) => /^-?(?:0|[1-9]\d{0,3})(?:\.\d{1,10})?$/u.test(v))) {
      return undefined;
    }
    rows[match[1]] = cells.map(Number);
  }
  return validVectors(rows) ? rows : undefined;
}

export function readReduction(source, target) {
  if (!Object.hasOwn(templates, target) || source.length > 100000) {
    return undefined;
  }
  // The precision bound in validVectors makes all additions exact,
  // including when a loop visits each row in reverse.
  for (const squared of [false, true]) {
    for (const variant of templates[target].fold.keys()) {
      const [start, end] = frame(target, squared, variant);
      if (source.startsWith(start) && source.endsWith(end)) {
        const rows = readRows(
          source.slice(start.length, -end.length),
          target === 'sql'
        );
        if (rows) {
          const program = liftReduction({ squared, rows });
          return {
            ...sourceTree(source, target, program),
            items: [...program.functions, ...program.main.statements],
          };
        }
        throw new Error('Invalid real vector input');
      }
    }
  }
  return undefined;
}
