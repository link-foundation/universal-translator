import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, sep } from 'node:path';

// These are reader diagnostics on the pinned errors/ sources. Upstream
// compiler diagnostics are a separate check. Never turn a generic exception
// on a type-checking or proof fixture into an expected translation failure.
export const readerErrors = new Map([
  [
    'errors/dialect/dialect_attributes.rt',
    'Rattle contract: crate attributes must precede items',
  ],
  [
    'errors/expansion/format_arguments.rs',
    'Unexpected "=" in expression (line 6)',
  ],
  [
    'errors/expansion/format_as_pattern.rs',
    'Unexpected "(" after statement (line 5)',
  ],
  ['errors/foreign/blocks.rt', 'Rattle contract: expected fn'],
  [
    'errors/linked/blocks.rt',
    'Rattle contract: expected foreign declaration without a body, receiver or initializer',
  ],
  ['errors/linked/marks.rt', 'Rattle contract: expected fn'],
  ['errors/messages/reasons.rt', 'Invalid Rust text escape (line 18)'],
  ['errors/missing/unions.rs', 'Rattle contract: expected function'],
  ['errors/operations/c_literals.rt', 'NUL in Rattle C string (line 7)'],
  ['errors/syntax.rt', 'Rattle contract: unclosed brace'],
  ['errors/tests/attributes.rt', 'Rattle contract: expected function'],
  ['errors/tests/false_clause.rs', 'Rattle contract: expected fn'],
  ['errors/tests/unread_text.rt', 'Rattle contract: unclosed brace'],
]);

const linked = new Set([
  'errors/bindings/names.rt',
  'errors/bodies.rt',
  'errors/dialect/reprs.rs',
  'errors/guesses.rt',
  'errors/patterns.rt',
]);

export function checkErrorLink(directory, file, target) {
  if (
    !linked.has(file.split(sep).join('/')) ||
    target !== join(realpathSync(directory), '../third_party/rust/tests', file)
  ) {
    throw new Error(`Unexpected Rattle errors link: ${file}`);
  }
}

function compile(file, [work, compiler, ...runner]) {
  // Upstream runs from the source's parent. Relative module diagnostics
  // (including the intentionally absent module) depend on this.
  const args = [
    ...runner,
    'object',
    '--baseline',
    '--crate-name',
    'app',
    '--threads',
    '1',
    '--output',
    '/dev/null',
    ...['core', 'std', 'low'].flatMap((crate) => [
      '--interface',
      join(work, `${crate}.rti`),
      '--codegen-interface',
      join(work, `${crate}.rtc`),
    ]),
    basename(file),
  ];
  const result = spawnSync(compiler, args, {
    cwd: dirname(file),
    encoding: 'utf8',
  });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 1) {
    throw new Error(
      `Expected rejection with status 1, got ${result.signal ?? result.status}: ${result.stderr}`
    );
  }
  return result.stderr;
}

function messages(text) {
  return text
    .split('\n')
    .filter((line) => line.startsWith('error:'))
    .join('\n');
}

export function checkNativeErrors(directory, path, output, args) {
  const file = join(directory, path);
  const expected = readFileSync(file.replace(/\.r[st]$/u, '.stderr'), 'utf8');
  const original = compile(file, args);
  if (!messages(expected) || original !== expected) {
    throw new Error(
      `Changed original diagnostic: ${JSON.stringify(original)} expected ${JSON.stringify(expected)}`
    );
  }
  // A reader rejection has no translated program to compile. Only the
  // thirteen exact reader failures in readerErrors take this path.
  if (output !== undefined) {
    const translated = join(args[0], 'translated-errors', path);
    mkdirSync(dirname(translated), { recursive: true });
    writeFileSync(translated, output);
    const actual = messages(compile(translated, args));
    if (actual !== messages(expected)) {
      throw new Error(
        `Changed translated errors: ${JSON.stringify(actual)} expected ${JSON.stringify(messages(expected))}`
      );
    }
  }
}
