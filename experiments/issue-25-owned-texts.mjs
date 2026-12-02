// Issue 25: a text built at run time is an owned String in Rust.
//
// Each case is a TypeScript program (the annotations tell the types the
// JavaScript reader does not infer). It is written in Rust, compiled with
// rustc, run, and compared with the output of the original; the written
// program is also read back and compared with the meta program it came from.
//
// With --common-library the prints are calls of the common library, whose
// operations take a &str, and the library is compiled with the program.
//
//   node experiments/issue-25-owned-texts.mjs [--show] [--no-native]
//     [--common-library] [case ...]
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTranslator } from '../js/src/index.js';
import { meaningDifference } from '../js/src/meta/tree.js';

export const cases = {
  append: `function repeat(text, count) {
  let result = '';
  for (let index = 0; index < count; index++) {
    result += text;
  }
  return result;
}
console.log(repeat('ha', 5));
console.log(repeat('*', 3));`,
  joined: `function greet(person) {
  return 'Hello, ' + person + '!';
}
console.log(greet('World'));`,
  'built-argument': `function greet(person) {
  return 'Hello, ' + person + '!';
}
const first = greet('World');
const second = greet(first);
console.log(second);
console.log(greet(greet('you')));
console.log(greet('a' + 1));`,
  'reassigned-parameter': `function shout(words: string): string {
  words = words + '!';
  return words;
}
console.log(shout('hey'));`,
  'literal-and-built-returns': `function label(count) {
  if (count > 0) {
    return 'count ' + count;
  }
  return 'nothing';
}
console.log(label(2));
console.log(label(0));`,
  'returned-variable': `function label(count) {
  let name = 'nothing';
  if (count > 0) {
    return 'count ' + count;
  }
  return name;
}
console.log(label(2));
console.log(label(0));`,
  'returned-parameter': `function label(fallback, count) {
  if (count > 0) {
    return 'count ' + count;
  }
  return fallback;
}
console.log(label('nothing', 2));
console.log(label('nothing', 0));`,
  'literal-then-built': `let line = 'a';
line = line + 'b';
line = line + line;
line = 'c';
line = line + 1;
console.log(line);`,
  copied: `const count = 3;
let first = 'x' + count;
let second = first;
first = first + '!';
console.log(first);
console.log(second);`,
  'appended-number': `function digits(count) {
  let result = '';
  for (let index = 0; index < count; index++) {
    result = result + index;
  }
  return result;
}
console.log(digits(4));`,
  'appended-built': `function twice(text: string): string {
  return text + text;
}
function repeat(text: string, count: number): string {
  let result = '';
  let piece = twice(text);
  for (let index = 0; index < count; index++) {
    result += piece;
    result += twice('-');
  }
  return result;
}
console.log(repeat('ab', 2));`,
  'single-part': `const year = 2024;
const shown = '' + year;
console.log(shown);`,
  'borrowed-stays': `function pick(text: string, count: number): string {
  if (count > 0) {
    return text;
  }
  return 'none';
}
const word = 'some';
console.log(pick(word, 1));
console.log(pick(word, 0));`,
};

function native(written) {
  const folder = mkdtempSync(join(tmpdir(), 'issue-25-'));
  try {
    const file = join(folder, 'main.rs');
    writeFileSync(file, written);
    copyFileSync(
      new URL('../common-library/common_library.rs', import.meta.url),
      join(folder, 'common_library.rs')
    );
    const binary = join(folder, 'main');
    const built = spawnSync('rustc', ['-o', binary, file], {
      encoding: 'utf8',
    });
    if (built.status !== 0) {
      return { error: built.stderr };
    }
    return { output: spawnSync(binary, { encoding: 'utf8' }).stdout };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function main() {
  const flags = process.argv.slice(2).filter((word) => word.startsWith('--'));
  const chosen = process.argv.slice(2).filter((word) => !word.startsWith('--'));
  const translator = createTranslator();
  let failures = 0;
  for (const [title, source] of Object.entries(cases)) {
    if (chosen.length && !chosen.includes(title)) {
      continue;
    }
    const meta = translator.toMeta(source, 'typescript');
    const written = translator.fromMeta(meta, 'rust', {
      commonLibrary: flags.includes('--common-library'),
    });
    const difference = meaningDifference(
      meta,
      translator.toMeta(written, 'rust')
    );
    const problems = difference ? [`read back: ${difference}`] : [];
    if (!flags.includes('--no-native')) {
      const expected = spawnSync(
        'node',
        ['--input-type=module-typescript', '-e', source],
        { encoding: 'utf8' }
      ).stdout;
      const { error, output } = native(written);
      if (error) {
        problems.push(`rustc: ${error}`);
      } else if (output !== expected) {
        problems.push(
          `output: ${JSON.stringify(output)} != ${JSON.stringify(expected)}`
        );
      }
    }
    failures += problems.length ? 1 : 0;
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${title}`);
    if (problems.length || flags.includes('--show')) {
      console.log(written);
      problems.forEach((problem) => console.log(problem));
    }
  }
  process.exitCode = failures ? 1 : 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
