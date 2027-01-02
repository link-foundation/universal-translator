// Pass tests/dialect from the revision in data/grammars/scalar/keyword-sources.json.
// Keep upstream source, engine diagnostics and generated code separate. No
// fixture runs here. In particular some of these programs deliberately panic.
import { lstatSync, realpathSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, sep } from 'node:path';
import { createTranslator } from '../../js/src/index.js';
import {
  readPreamble,
  sourceTokens,
} from '../../js/src/formal/rattle-macros.js';

const declarations = new Set([
  'fn',
  'enum',
  'struct',
  'trait',
  'mod',
  'type',
  'let',
  'impl',
]);

function landmarks(source) {
  const preamble = readPreamble(source);
  const list = [preamble];
  let after = false;
  for (const [word] of sourceTokens(source.slice(preamble.length))) {
    if (word.startsWith('//') || word.startsWith('/*')) {
      list.push(word);
      continue;
    }
    if (after && /^[A-Za-z_]\w*$/u.test(word)) {
      list.push(word);
    }
    after = declarations.has(word);
  }
  return list;
}

function checkOrder(source, output, engine) {
  const expected = landmarks(source);
  const actual = landmarks(output);
  const index = expected.findIndex((word, i) => actual[i] !== word);
  if (index >= 0 || actual.length !== expected.length) {
    const at = index < 0 ? expected.length : index;
    const pair = [expected[at]?.slice(0, 55), actual[at]?.slice(0, 55)];
    throw new Error(`${engine} order at ${at} ${JSON.stringify(pair)}`);
  }
}

const directory = process.argv[2];
if (!directory) {
  throw new Error('Expected a directory of Rattle examples');
}
// The compiler accepts Rust-dialect .rs units alongside native .rt modules.
const library = process.argv.includes('--library');
const examples = process.argv.includes('--examples');
const compiler = process.argv.includes('--compiler');
const subtree = compiler
  ? 'compiler'
  : examples
    ? 'examples'
    : process.argv.includes('--programs')
      ? 'tests/programs'
      : process.argv.includes('--syntax')
        ? 'compiler/syntax'
        : 'tests/dialect';
const extensions = process.argv.includes('--include-rs')
  ? /\.(?:rt|rs)$/u
  : /\.rt$/u;
// The upstream tree also links to licensed samples outside tests/dialect.
// Only follow a link when its resolved target is the same path in a known
// vendor tree. A missing sparse checkout must fail the audit.
function checkVendorLink(file, target) {
  const root = realpathSync(
    join(directory, examples || compiler ? '..' : '../..', 'third_party')
  );
  const [vendor] = relative(root, target).split(sep);
  if (
    !vendor ||
    vendor === '..' ||
    (subtree === 'tests/dialect' &&
      !['rust', 'downcast-rs'].includes(vendor)) ||
    ((subtree === 'compiler/syntax' ||
      (compiler && file.split(sep)[0] === 'syntax')) &&
      !['rust', 'rust-analyzer'].includes(vendor)) ||
    target !== join(root, vendor, subtree, file)
  ) {
    throw new Error(`Unexpected Rattle link in ${subtree}: ${file}`);
  }
}

function isSource(file) {
  if (!extensions.test(file)) {
    return false;
  }
  const path = join(directory, file);
  const stat = lstatSync(path);
  if (stat.isSymbolicLink()) {
    const target = realpathSync(path);
    if (
      compiler &&
      file.split(sep).join('/') === 'cli/listing/src/front.rt' &&
      target === join(realpathSync(directory), 'cli/verified/src/front.rt')
    ) {
      // The listing command shares its frontend with verified.
      return false;
    }
    if (library) {
      const root = join(realpathSync(directory), 'third_party');
      const [vendor] = relative(root, target).split(sep);
      if (!vendor || vendor === '..' || target !== join(root, vendor, file)) {
        throw new Error(`Unexpected Rattle library link ${file}`);
      }
      // Library vendors are inside the audited tree. Count their files once.
      return false;
    }
    checkVendorLink(file, target);
    return true;
  }
  return stat.isFile();
}

// Recheck an individual compiler module with UT_RATTLE_TRACE=1 without
// launching the translator for the other modules.
const requested = new Set(
  process.argv.slice(3).filter((arg) => !arg.startsWith('--'))
);
const files = readdirSync(directory, { recursive: true })
  .filter((file) => !requested.size || requested.has(file))
  .filter(isSource)
  .sort();
if (requested.size && files.length !== requested.size) {
  throw new Error('Expected every requested path to be a source module');
}
const t = createTranslator();
const rust = process.env.UT_RUST;
// Reuse one translator per bounded group. A missing row or a process
// failure fails every member of the group, including negative tests.
function translateRust(sources) {
  const tasks = sources.map((source) => ({
    source,
    from: 'rattle',
    to: 'rattle',
  }));
  const results = JSON.parse(
    execFileSync(rust, ['translate-batch', '-'], {
      encoding: 'utf8',
      input: JSON.stringify(tasks),
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
  );
  if (
    !Array.isArray(results) ||
    results.length !== tasks.length ||
    results.some(
      (row) =>
        !(typeof row?.translation === 'string' && !('error' in row)) &&
        !(typeof row?.error === 'string' && !('translation' in row))
    )
  ) {
    throw new Error('Invalid Rust translation batch');
  }
  return results;
}

function rustPasses(items) {
  try {
    const first = translateRust(items.map(({ source }) => source));
    const successful = first.filter((row) => row.translation !== undefined);
    const second = successful.length
      ? translateRust(successful.map((row) => row.translation))
      : [];
    let next = 0;
    return first.map((row) =>
      row.translation === undefined ? row : { ...row, second: second[next++] }
    );
  } catch (error) {
    const failure = error.stderr?.toString().trim() || error.message;
    return items.map(() => ({ failure }));
  }
}

// The compiler's proving/statements/tests/check/src/cases.rt builds each
// section as a separate crate. In particular, crate attributes and names
// such as fn f() are local to a section, not shared across the file.
function crates(path, text) {
  const sections =
    /^proving\/statements\/tests\/cases\/(?:refused(?:_guarantees|_names|_positions|_rings)?|trait_specs)\.rt$/u;
  if (!compiler || !sections.test(path.split(sep).join('/'))) {
    return [{ path, source: text }];
  }
  const [header, ...parts] = text.split('\n// ---- ');
  if (!parts.length || !header.trim()) {
    throw new Error('Expected Rattle statement test sections');
  }
  return parts.map((part, i) => {
    const end = part.indexOf('\n');
    if (end < 0 || !part.slice(end).trim()) {
      throw new Error('Missing crate in Rattle statement tests');
    }
    return {
      path: `${path}#${i + 1}`,
      source: `${i === 0 ? `${header}\n` : ''}// ---- ${part}`,
    };
  });
}

// This negative fixture intentionally converts u8 to bool. Check the
// diagnostic at the precise annotated statement in both engines.
function expectsInvalidCast({ path, source }) {
  return (
    compiler &&
    path.split(sep).join('/') === 'typeck/tests/cases/rejected.rt' &&
    source.split('\n').slice(47, 49).join('\n') ===
      '// InvalidCast\nfn case_11(x: u8) -> bool { x as bool }'
  );
}

// Other upstream negative cases parse successfully and fail later in
// Rattle's own type checker. Keep those in the ordinary readback checks.
const language = process.argv.includes('--language');
const rejectedSources = new Map([
  [
    'language/families/errors/declarations.rt',
    'Rattle contract: duplicate associated member',
  ],
  [
    'language/local_items/errors/bodies.rt',
    'Rattle contract: unknown method value',
  ],
  [
    'language/macros/modules/src/unused.rs',
    'Rattle main must return u8, ExitCode or Result (line 6)',
  ],
]);

// These are reader diagnostics on the pinned errors/ sources. Upstream
// compiler diagnostics are a separate check. Never turn a generic exception
// on a type-checking or proof fixture into an expected translation failure.
const errors = process.argv.includes('--errors');
const readerErrors = new Map([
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
function expectedDiagnostic(item) {
  if (expectsInvalidCast(item)) {
    return 'Unsupported Rattle conversion (line 49)';
  }
  const key = item.path.split(sep).join('/');
  if (errors) {
    return readerErrors.get(key);
  }
  return language && rejectedSources.get(key);
}

function checkRejection(source, native, expected) {
  let diagnostic;
  try {
    t.translate(source, 'rattle', 'rattle');
  } catch (error) {
    diagnostic = error.message;
  }
  if (diagnostic !== expected || (rust && native.error !== expected)) {
    throw new Error(
      `Expected ${expected}, JavaScript: ${diagnostic}, Rust: ${native?.error}`
    );
  }
}

function checkReadback(source, native) {
  const output = t.translate(source, 'rattle', 'rattle');
  if (output !== t.translate(output, 'rattle', 'rattle')) {
    throw new Error('Unstable output on second translation');
  }
  checkOrder(source, output, 'JavaScript');
  if (rust) {
    if (native.error !== undefined || native.second.error !== undefined) {
      throw new Error(`Rust: ${native.error ?? native.second.error}`);
    }
    if (
      !native.translation.trim() ||
      native.translation !== native.second.translation
    ) {
      throw new Error('Unstable Rust output on second translation');
    }
    checkOrder(source, native.translation, 'Rust');
  }
}

let passed = 0;
let total = 0;
let rejected = 0;
let negative = 0;
function auditBatch(items) {
  const results = rust ? rustPasses(items) : [];
  for (const [i, item] of items.entries()) {
    const { path, source } = item;
    const native = results[i];
    const invalid = expectedDiagnostic(item);
    if (invalid) {
      negative++;
    } else {
      total++;
    }
    try {
      if (native?.failure) {
        throw new Error(native.failure);
      }
      if (invalid) {
        checkRejection(source, native, invalid);
        rejected++;
        console.log(path, 'rejected as expected', invalid);
      } else {
        checkReadback(source, native);
        passed++;
        console.log(path, 'ok');
      }
    } catch (error) {
      console.log(path, error.message.split(/\r?\n/u)[0]);
      if (process.env.UT_RATTLE_TRACE === '1') {
        console.error(error.stack);
      }
    }
  }
}

let batch = [];
let bytes = 0;
for (const path of files) {
  for (const item of crates(
    path,
    readFileSync(join(directory, path), 'utf8')
  )) {
    const size = Buffer.byteLength(item.source);
    if (batch.length && (batch.length >= 32 || bytes + size > 512 * 1024)) {
      auditBatch(batch);
      batch = [];
      bytes = 0;
    }
    batch.push(item);
    bytes += size;
  }
}
if (batch.length) {
  auditBatch(batch);
}
if (language && negative !== rejectedSources.size) {
  throw new Error('Missing expected Rattle negative cases');
}
if (
  errors &&
  process.argv.includes('--pinned') &&
  (files.length !== 286 || total !== 273 || negative !== readerErrors.size)
) {
  throw new Error('Incomplete pinned Rattle error fixtures');
}
if (negative) {
  console.log('Expected rejections', rejected, 'of', negative);
}
console.log(
  'Stable translations',
  passed,
  'of',
  total,
  rust ? '(JavaScript and Rust)' : '(JavaScript)'
);
// A partial sparse checkout must not silently reduce the compiler audit.
// Recount modules and independent crates when updating the pinned revision.
if (
  compiler &&
  process.argv.includes('--pinned') &&
  (files.length !== 4920 || total !== 5200 || negative !== 1)
) {
  console.error('Incomplete pinned compiler set', {
    modules: files.length,
    total,
    negative,
  });
  process.exitCode = 1;
}
if (!(total + negative) || passed !== total || rejected !== negative) {
  process.exitCode = 1;
}
