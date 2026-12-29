// Pass tests/dialect from the revision in data/grammars/scalar/keyword-sources.json.
// Keep upstream source, engine diagnostics and generated code separate. No
// fixture runs here. In particular some of these programs deliberately panic.
import { lstatSync, realpathSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, relative, sep } from 'node:path';
import { createTranslator } from '../../js/src/index.js';
import { sourceTokens } from '../../js/src/formal/rattle-macros.js';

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
  const list = [];
  let after = false;
  for (const [word] of sourceTokens(source)) {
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
function translateRust(input) {
  return execFileSync(
    rust,
    ['translate', 'rattle', 'rattle', '-', '--all-or-nothing'],
    {
      encoding: 'utf8',
      input,
      stdio: ['pipe', 'pipe', 'pipe'],
    }
  );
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

function audit({ path, source }) {
  try {
    const output = t.translate(source, 'rattle', 'rattle');
    const second = t.translate(output, 'rattle', 'rattle');
    if (output !== second) {
      throw new Error('Unstable output on second translation');
    }
    checkOrder(source, output, 'JavaScript');
    if (rust) {
      const native = translateRust(source);
      if (!native.trim() || native !== translateRust(native)) {
        throw new Error('Unstable Rust output on second translation');
      }
      checkOrder(source, native, 'Rust');
    }
    console.log(path, 'ok');
    return true;
  } catch (error) {
    const reason = error.stderr?.toString().trim() || error.message;
    console.log(path, reason.split(/\r?\n/u)[0]);
    if (process.env.UT_RATTLE_TRACE === '1') {
      console.error(error.stderr ? reason : error.stack);
    }
    return false;
  }
}

let passed = 0;
let total = 0;
for (const path of files) {
  for (const item of crates(
    path,
    readFileSync(join(directory, path), 'utf8')
  )) {
    total++;
    if (audit(item)) {
      passed++;
    }
  }
}
console.log(
  'Stable translations',
  passed,
  'of',
  total,
  rust ? '(JavaScript and Rust)' : '(JavaScript)'
);
if (!total || passed !== total) {
  process.exitCode = 1;
}
