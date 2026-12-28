import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import runtime from '../../data/runtime/runtime-operations.json' with { type: 'json' };
import agda from '../../data/runtime/agda-equations.json' with { type: 'json' };
import { isRandomDrawFixture } from './io-fixtures.mjs';
import { withRandomProgress } from './random-progress.mjs';

// The launch directory is a child of the temporary source directory.
// Only the validated draws and bound are embedded in the replay helper.
const path = '"../random-progress"';

function fileDriver(id, name, { bound, values }) {
  const blood = id === 'blood';
  const helper = (key, fn) => runtime[id][key].replaceAll('@NAME@', fn);
  const size = blood
    ? `ut_replay_size(${path})?`
    : `try ut_replay_size(${path}, io)`;
  const mark = (code) =>
    blood
      ? `ut_replay_mark(${path}, "${code}")?`
      : `try ut_replay_mark(${path}, "${code}", io)`;
  const signature = blood
    ? `priv fn ${name}(bound: i64) -> i64 needs { std.sys.Fs } fails { std.sys.IoError }`
    : `fn ${name}(bound: i64, io: std::Io) i64!std::IoError`;
  return `${helper('FileSize', 'ut_replay_size')}
${helper('AppendFile', 'ut_replay_mark')}
${signature} {
    let index = ${size}
    if bound != ${bound} {
        ${mark('B')}
        return 0
    }
    if index >= ${values.length} {
        ${mark('E')}
        return 0
    }
    ${mark('+')}
${values.map((v, i) => `    if index == ${i} { return ${v} }`).join('\n')}
    ${blood ? '0' : 'return 0'}
}`;
}

function driver(id, name, draws) {
  const { bound, values } = draws;
  const list = JSON.stringify(values);
  switch (id) {
    case 'agda':
      return `postulate randomBelow : IO Int → IO Int
{-# COMPILE GHC randomBelow = \\bound -> bound >>= \\n -> B.readFile ${path} >>= \\calls -> let i = B.length calls; mark c v = appendFile ${path} c >> pure v in if n /= ${bound} then mark "B" 0 else if i >= ${values.length} then mark "E" 0 else mark "+" (${list} !! i) #-}`;
    case 'crystal':
      return `def ${name}(bound)
  index = File.size(${path})
  code = bound != ${bound} ? "B" : (index >= ${values.length} ? "E" : "+")
  File.open(${path}, "a") { |file| file << code }
  code == "+" ? ${list}[index].to_i64 : 0_i64
end`;
    case 'elixir':
      return `def ${name}(bound) do
    index = File.stat!(${path}).size
    code = cond do
      bound != ${bound} -> "B"
      index >= ${values.length} -> "E"
      true -> "+"
    end
    File.write!(${path}, code, [:append])
    Enum.at(${list}, index, 0)
  end`;
    case 'rattle':
      return `fn ${name}(limit: i64) -> i64 {
    let mut calls = std::fs::read(${path}).unwrap();
    let index = calls.len();
    calls.push(if limit != ${bound} { b'B' } else if index >= ${values.length} { b'E' } else { b'+' });
    std::fs::write(${path}, &calls).unwrap();
    if index >= ${values.length} { return 0; }
    ${list}[index]
}`;
    default:
      return fileDriver(id, name, draws);
  }
}

export function scalarReplaySource(id, source, draws) {
  if (!isRandomDrawFixture(draws)) {
    throw new Error('malformed random draw fixture');
  }
  const name = source.match(
    /Universal Translator bounded random operation: (\w+)/u
  )?.[1];
  const original =
    id === 'agda'
      ? agda.random.join('\n')
      : (runtime[id].RandomBelow ?? runtime.rust.RandomBelow).replaceAll(
          '@NAME@',
          name
        );
  if (!source.includes(original)) {
    throw new Error(`Missing native random helper for ${id}`);
  }
  const replay = source.replace(original, () => driver(id, name, draws));
  if (id === 'kova') {
    return replay.replace(
      'import std::random',
      replay.includes('import std::fs') ? '' : 'import std::fs'
    );
  }
  return replay;
}

export function runScalarReplay(id, runner, file, library, execution) {
  const progress = join(dirname(file), 'random-progress');
  const source = readFileSync(file, 'utf8');
  writeFileSync(file, scalarReplaySource(id, source, execution.randomDraws));
  return withRandomProgress(progress, execution.randomDraws, () =>
    runner.run(file, library, execution)
  );
}
