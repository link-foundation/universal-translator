import { effectInputs } from './classic-effects.mjs';
import { textExamples } from './classic-text.mjs';
import { arrays } from './classic-arrays.mjs';
import { effects } from './classic-controlled.mjs';
// Independent templates for profiles introduced after the original snapshots.
// Read only the Python references and priority recipes, never engine outputs.
import { createHash } from 'node:crypto';
import {
  instructions,
  sentences,
  structured,
} from '../../../experiments/issue-57-session/integer-fixtures.mjs';
import { naturalLanguage } from '../../../js/src/natural/catalog.js';
import { elixirInteger } from './elixir.mjs';
import { classicIntegers } from './classic-integers.mjs';
import { agdaInteger } from './agda-integers.mjs';
import { profiles } from './verified-recipes.mjs';
import { readbackProfiles } from './readback-profiles.mjs';
import { gmlSource } from './gml.mjs';
import { renderer } from './controlled.mjs';

export const additionalControlled = ['hebrew', 'minimal-hebrew'];
const renderers = additionalControlled.map((id) => [id, renderer(id)]);
const templates = {
  crystal: {
    declare: '%s = 0_i64',
    integerSuffix: '_i64',
    while: 'while %s',
    if: 'if %s',
    close: 'end',
    term: '',
    print: 'puts %s',
  },
  rattle: {
    head: 'fn main() {',
    tail: '}',
    declare: 'let mut %s: i64 = 0;',
    while: 'while %s {',
    if: 'if %s {',
    print: 'println!("{}", %s);',
  },
  blood: {
    head: 'namespace search\n\npub fn main() fails { std.sys.IoError } {\n    provide { std.sys.Host } {',
    level: 2,
    tail: '    }\n}',
    declare: 'let %s: i64 = 0',
    term: '',
    while: 'while %s {',
    if: 'if %s {',
    print: 'std.sys.Stdio.write_out("${%s}\\n")?',
  },
  kova: {
    head: 'import std\nimport std::stdout\n\nfn main(io: std::Io) !std::IoError {',
    tail: '}',
    declare: 'var %s: i64 = 0',
    term: '',
    while: 'for %s {',
    if: 'if %s {',
    print: 'try stdout::print("${%s}\\n", io)',
  },
};

// Agda permits only fresh bindings over naturals. Reject control flow and operators
// without a supported native spelling before constructing the input.
function straightLine({ statements }) {
  const bound = new Set();
  const agda = [
    '{-# OPTIONS --guardedness #-}',
    'module Main where',
    'open import Data.Nat using (ℕ; _+_; _*_)',
    'open import Data.Nat.Show using (show)',
    'open import IO',
    'main : Main',
    'main = run do',
  ];
  let immutable = true;
  for (const { control, output, left, op, right, name } of statements) {
    if (
      left === undefined ||
      control ||
      (op && !['+', '-', '*'].includes(op))
    ) {
      return {};
    }
    if (output) {
      agda.push(`  putStrLn (show ${left})`);
      continue;
    }
    if (bound.has(name) || op === '-') {
      immutable = false;
    }
    bound.add(name);
    const expr = op ? `${left} ${op} ${right}` : left;
    agda.push(`  let ${name} = ${expr}`);
  }
  if (!statements.length) {
    return {};
  }
  return {
    ...(immutable ? { agda: `${agda.join('\n')}\n` } : {}),
  };
}

function elixirInput(program) {
  const source = elixirInteger(program);
  // The script evaluator can read stale tuple bindings inside branches
  // or after a top-level conditional returns its updated store.
  let branches = 0;
  let returnedStore = false;
  for (const item of program.statements) {
    if (item.control === 'if') {
      branches += item.end ? -1 : 1;
      if (item.end && item.depth === 0) {
        returnedStore = true;
      }
    } else if (item.output && (branches > 0 || returnedStore)) {
      const body = source.replace(/^./gmu, '    $&');
      return `defmodule Main do\n  def main() do\n${body}  end\nend\nMain.main()\n`;
    }
  }
  return source;
}

export function integerInputs(python, extensions) {
  const program = instructions(python, (line, index, depth, names) => {
    const call = /^([a-z]+) = @([a-z]+)$/u.exec(line.trim());
    if (call && extensions) {
      names.add(call[1]);
      return { name: call[1], call: call[2], index, depth };
    }
    const inline = /^print\(([a-z]+), end=""\)$/u.exec(line.trim());
    if (inline) {
      return {
        output: inline[1],
        left: inline[1],
        newline: false,
        index,
        depth,
      };
    }
    const literal = /^print\("([a-zA-Z *,]*)"(, end="")?\)$/u.exec(line.trim());
    if (literal) {
      return { literal: literal[1], newline: !literal[2], index, depth };
    }
  });
  const parts = (id) =>
    extensions ? extensions.program(id, program) : program;
  const natural = straightLine(program);
  return Object.fromEntries([
    // Classic text extensions already assemble their own Main module.
    [
      'elixir',
      extensions ? elixirInteger(parts('elixir')) : elixirInput(program),
    ],
    ...Object.entries(natural.agda ? natural : agdaInteger(parts('agda'))),
    ...additionalControlled.map((id) => [
      id,
      sentences(parts(id), naturalLanguage(id)),
    ]),
    ...Object.entries(templates).map(([id, syntax]) => [
      id,
      structured(parts(id), id, {
        ...syntax,
        inline: syntax.print
          .replace('println!', 'print!')
          .replace('puts ', 'print ')
          .replace('\\n', ''),
        printLiteral: (text, nl) => literalLine(id, text, nl),
      }),
    ]),
  ]);
}
export function priorityInputs(rows, pageid) {
  const inputs = Object.fromEntries(
    renderers.map(([id, render]) => [id, render(rows)])
  );
  if (pageid !== undefined) {
    inputs.gml = gmlSource(rows, pageid);
    for (const [id, { reviewed, render }] of Object.entries(profiles)) {
      if (reviewed.includes(pageid)) {
        inputs[id] = render(rows);
      }
    }
    for (const [id, { render, excluded }] of Object.entries(readbackProfiles)) {
      if (!excluded.has(pageid)) {
        inputs[id] = render(rows);
      }
    }
  }
  return inputs;
}

export const literalPages = [
  19, 96, 5908, 5909, 5994, 6076, 6077, 6078, 6439, 6452, 6803, 6812, 7349,
  7396, 7485, 7753, 12043, 21840, 21846, 22292,
];

function literalLine(id, text, nl) {
  const quoted = `"${text}"`;
  const value = `"${text}${nl ? '\\n' : ''}"`;
  switch (id) {
    case 'crystal':
      return (nl ? 'puts ' : 'print ') + quoted;
    case 'elixir':
      return (nl ? 'IO.puts ' : 'IO.write ') + quoted;
    case 'rattle':
      return `${nl ? 'println!' : 'print!'}(${quoted});`;
    case 'blood':
      return `std.sys.Stdio.write_out(${value})?`;
    case 'kova':
      return `try stdout::print(${value}, io)`;
    default:
      throw new Error('Unknown output profile');
  }
}

export function literalInputs(python) {
  const rows = python
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const match = /^print\("([^"\\]*)"(, end="")?\)$/u.exec(line);
      if (!match) {
        throw new Error('Expected an unescaped Python string literal');
      }
      return [
        0,
        match[2] ? 'print' : 'print-line',
        { value: ['text', match[1]] },
      ];
    });
  const inputs = priorityInputs(rows);
  const agda = [
    '{-# OPTIONS --guardedness #-}',
    'module Main where',
    'open import IO',
    '',
    'main : Main',
    'main = run do',
  ];
  const outputs = { crystal: [], elixir: [], rattle: [], kova: [], blood: [] };
  for (const [
    ,
    key,
    {
      value: [, text],
    },
  ] of rows) {
    const nl = key === 'print-line';
    const quoted = `"${text}"`;
    agda.push(`  ${nl ? 'putStrLn' : 'putStr'} (${quoted})`);
    for (const [id, lines] of Object.entries(outputs)) {
      const depth = templates[id]?.level ?? (templates[id]?.head ? 1 : 0);
      lines.push('    '.repeat(depth) + literalLine(id, text, nl));
    }
  }
  if (!rows.length) {
    agda.push('  putStr ("")');
  }
  inputs.agda = `${agda.join('\n')}\n`;
  for (const [id, lines] of Object.entries(outputs)) {
    const { head, tail } = templates[id] ?? {};
    inputs[id] = [head, ...lines, tail]
      .filter(Boolean)
      .map((v) => `${v}\n`)
      .join('');
  }
  return inputs;
}

export const classicPages = [
  ...classicIntegers.keys(),
  ...effects.keys(),
  832,
  1541,
  469,
  1173,
  780,
];
export function classicInputs(pageid, python) {
  if ([832, 1541, 469].includes(pageid)) {
    return textExamples(pageid, python, integerInputs);
  }
  if ([1173, 780].includes(pageid)) {
    return arrays(pageid, python, priorityInputs, templates);
  }
  if (effects.has(pageid)) {
    return { ...priorityInputs(effects.get(pageid)), ...effectInputs(pageid) };
  }
  return integerInputs(classicIntegers.get(pageid)(python));
}

export const supplementFile = new URL('./supplemental.sha256', import.meta.url);
export function attachSupplement(
  contracts,
  recipes,
  integers,
  expected,
  selected
) {
  const programs = new Map(
    recipes.map((line) => {
      const { pageid, rows } = JSON.parse(line);
      return [pageid, () => priorityInputs(rows, pageid)];
    })
  );
  for (const { pageid } of [...integers, { pageid: 1172 }]) {
    programs.set(pageid, integerInputs);
  }
  for (const pageid of literalPages) {
    programs.set(pageid, literalInputs);
  }
  for (const pageid of classicPages) {
    programs.set(pageid, (python) => classicInputs(pageid, python));
  }
  const hashes = [];
  for (const [pageid, render] of programs) {
    if (selected && !selected.has(pageid)) {
      continue;
    }
    const { revision, sources } = contracts.get(pageid);
    const inputs = render(sources.python);
    for (const id of Object.keys(inputs)) {
      if (Object.hasOwn(sources, id)) {
        throw new Error(`Duplicate ${id} input on ${pageid}`);
      }
    }
    const hash = createHash('sha256')
      .update(JSON.stringify([pageid, revision, sources.python, inputs]))
      .digest('hex');
    hashes.push(`${hash}  ${pageid}\n`);
    Object.assign(sources, inputs);
  }
  const result = hashes.join('');
  if (expected !== undefined && result !== expected) {
    const old = expected.split('\n');
    const index = hashes.findIndex((line, i) => line.trimEnd() !== old[i]);
    throw new Error(
      `Changed supplemental Rosetta inputs at ${(
        hashes[index] ?? 'end of manifest'
      ).trim()}`
    );
  }
  return result;
}
