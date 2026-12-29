import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'test-anywhere';
import pins from '../../data/grammars/scalar/keyword-sources.json' with { type: 'json' };
import { readNotices } from '../../experiments/issue-57-session/notice-bundle.mjs';
import {
  compilerKeywords,
  rattleClauses,
  restrictIdentifiers,
} from '../../scripts/scalar-keywords.mjs';
import catalog from '../../data/grammars/catalog.json' with { type: 'json' };
import functions from '../../examples/scalar/functions.mjs';
import { importGrammarCatalog } from '../../scripts/import-grammar-catalog.mjs';
import { parseProgram } from '../src/formal/parser.js';
import { meaningDifference } from '../src/meta/tree.js';
import {
  languageSyntax,
  languages,
  scalarLanguageIds,
} from '../src/formal/languages.js';
import { machineTargetIds } from '../src/formal/machine-targets.js';
import {
  createGrammarWorkspace,
  createTranslator,
  reconstructConcrete,
} from '../src/index.js';

const profiles = catalog.sources.filter(
  ({ scope }) => scope === 'scalar-subset'
);
const digest = (text) => createHash('sha256').update(text).digest('hex');

it('pins grammar inputs for every programming, query and machine profile', () => {
  assert.deepEqual(catalog.unresolved, []);
  const ids = catalog.sources.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(
    new Set(catalog.sources.map(({ language }) => language)),
    new Set([...Object.keys(languages), ...machineTargetIds])
  );
  for (const entry of catalog.sources) {
    const names = new Set(entry.artifacts.map(({ name }) => name));
    assert.equal(names.size, entry.artifacts.length, entry.id);
    assert.ok(names.has(entry.license), entry.id);
    for (const file of entry.artifacts) {
      assert.match(file.sha256, /^[a-f0-9]{64}$/u);
      if (!file.bundled) {
        assert.equal(new URL(file.url).protocol, 'https:');
      }
    }
    if (entry.scope === 'scalar-subset') {
      const { components, substitutions, artifacts } = entry;
      const pin = pins[entry.language];
      const lexical = components.find(({ id }) => id === 'lexicon');
      assert.equal(lexical.repository, pin.repository);
      assert.equal(lexical.revision, pin.revision);
      assert.deepEqual(lexical.lexer, pin.artifacts[0]);
      if (entry.language === 'rattle') {
        assert.deepEqual(components[0].parser, pin.parser);
        assert.ok(pin.parser.url.includes(`/${pin.revision}/`));
      }
      for (const file of pin.artifacts) {
        assert.ok(file.url.includes(`/${pin.revision}/`));
        assert.match(file.sha256, /^[0-9a-f]{64}$/u);
      }
      assert.equal(
        entry.revision,
        digest(JSON.stringify({ components, substitutions, artifacts })),
        entry.id
      );
    } else {
      assert.match(entry.revision, /^[a-f0-9]{40}$/u);
      for (const part of entry.parts ?? [entry.source]) {
        const input = entry.artifacts.find(({ name }) => name === part);
        assert.ok(input, entry.id);
        assert.ok(
          new URL(input.url).pathname.split('/').includes(entry.revision),
          entry.id
        );
      }
      if (entry.format === 'tree-sitter-json') {
        assert.ok(names.has(entry.nodeTypes), entry.id);
      }
    }
  }
});

async function withDirectory(check) {
  const directory = await mkdtemp(join(tmpdir(), 'composition-'));
  try {
    await check(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function checkCompilerWords(directory, id, source) {
  const path = (file) => join(directory, id, file);
  const notices = readNotices(await readFile(path('NOTICE'), 'utf8'));
  for (const file of pins[id].artifacts.slice(1)) {
    assert.equal(digest(notices.get(`${id}/${file.name}`)), file.sha256);
  }
  const names = createGrammarWorkspace({
    afterImport(grammar) {
      grammar.start = 'identifier';
      return grammar;
    },
  });
  names.import({ id, language: id, format: 'links', source });
  const words = await readFile(path(`${id}.keywords`), 'utf8');
  for (const word of words.trimEnd().split('\n')) {
    assert.equal(
      names.parse(word, { sourceId: id }).ok,
      false,
      `${id} accepted keyword ${word}`
    );
    if (/^[A-Za-z_]+$/u.test(word)) {
      assert.ok(
        names.parse(`${word}0`, { sourceId: id }).ok,
        `${id} rejected ${word}0`
      );
    }
  }
}

it('rejects unrecognized compiler tables and malformed reserved word lists', () => {
  for (const id of scalarLanguageIds) {
    assert.throws(() => compilerKeywords(id, 'unrecognized input'));
  }
  assert.throws(() => rattleClauses('', ''));
  assert.throws(() => restrictIdentifiers('', 'fn\nfn\n'), /Invalid reserved/u);
  assert.throws(
    () => restrictIdentifiers('', 'fn (extra)\n'),
    /Invalid reserved/u
  );
});

// These examples are independent of the translator writer. They pin the
// spelling of imported Agda operators and Elixir's explicit range step.
function checkRangeSyntax(workspace, id) {
  const samples = {
    agda: [
      'open import Data.Nat using (ℕ; _+_; _*_; _<ᵇ_; _≡ᵇ_)',
      'open import Data.Bool using (Bool; true; false; if_then_else_)',
      'open import Data.Nat.Show using (show)',
      'open import Data.Bool.Show renaming (show to showBool)',
      'open import Data.List.Base using (drop; upTo)',
      'open import IO using (Main; run; putStrLn; _>>_)',
      'open IO.List renaming (forM′ to visit)',
      'main : Main',
      'main = run do',
      '    if ((1) <ᵇ (2)) then (putStrLn ("ok")) else (putStrLn ("bad"))',
      '    putStrLn (showBool ((1) ≡ᵇ (2)))',
      '    visit (drop (0) (upTo (4))) (λ i → putStrLn (show (i)))',
    ].join('\n'),
    blood:
      'namespace main\n\npub fn main() fails { std.sys.IoError } { provide { std.sys.Host } { for i in 1i64..5 { std.sys.Stdio.write_out("ok")? } } }',
    elixir: 'for i <- 0..(5 - 1)//1 do\n  IO.puts(i)\nend',
  };
  if (!Object.hasOwn(samples, id)) {
    return;
  }
  const source = samples[id];
  const wrong =
    id === 'agda'
      ? [source.replace('λ i →', 'λ i'), source.replace(') <ᵇ (', ') < (')]
      : id === 'blood'
        ? [source.replace('1i64', 'xi64 i64'), source.replace('1i64', '1i65')]
        : [source.replace('//1', '//0'), source.replace('<-', 'in')];
  for (const program of [source, ...wrong]) {
    const parsed = workspace.parse(program, { sourceId: id });
    assert.equal(parsed.ok, program === source, program);
    assert.equal(reconstructConcrete(parsed.syntax), program);
  }
}

function checkCrystalInteger(workspace, id) {
  const wide = 'puts 4_294_967_296_i64 + 2_i64\n';
  const parsed = workspace.parse(wide, { sourceId: id });
  assert.ok(parsed.ok, wide);
  assert.equal(reconstructConcrete(parsed.syntax), wide);
  for (const value of [
    '2 _i64',
    '2_i65',
    '2_i64extra',
    '2_i64_i64',
    '1__2_i64',
  ]) {
    assert.equal(
      workspace.parse(`puts ${value}\n`, { sourceId: id }).ok,
      false,
      value
    );
  }
}

function verifyElixirState(workspace, examples, mapping) {
  const id = 'elixir';
  const loop = examples.find((program) =>
    program.includes('Enum.reduce_while')
  );
  assert.ok(loop);
  const read = workspace.parse(loop, { sourceId: id, mapping });
  assert.ok(
    read.syntax.productions.some(
      (node) => node.rule === 'state' && node.syntaxRole === 'collection'
    )
  );
  assert.ok(
    read.syntax.productions.some(
      (node) => node.rule === 'reduction' && node.concept === 'While'
    )
  );
  assert.equal(
    workspace.parse(loop.replace('{:halt,', '{:cont,'), { sourceId: id }).ok,
    false
  );
}

function checkRattleContracts(workspace, id) {
  if (id !== 'rattle') {
    return;
  }
  const contract = `ghost { from std.Logic use inl };
#[total]
pub fn identity(x: i64) -> i64
    requires positive { 0 < x }
    ensures { result ≡ x }
{ x }`;
  const read = (text) => workspace.parse(text, { sourceId: id });
  assert.ok(
    read(
      'trait Source: Base + Tag { type Item: Byte; } impl Source for Stream { type Item = u8; }'
    ).ok
  );
  assert.equal(read('impl Source for Stream { type Item; }').ok, false);
  assert.ok(
    read(
      'fn main() { for i in 1..=5 { if i < 3 || i > 4 && i != 5 { print!("{}", i); } } }'
    ).ok
  );
  assert.equal(read('fn main() { let r = 1..==5; }').ok, false);
  assert.ok(read('fn bits(i: u8) -> u8 { (i & 3) | 4 }').ok);
  assert.ok(read('fn one() -> u8 { Ok::<u8, u8>(1).unwrap() }').ok);
  assert.ok(read('fn main() -> u8 { convert(i64::MIN, -1) as u8 }').ok);
  assert.ok(
    read(
      'fn rest(b: &[u8], i: usize) -> &[u8] { &b[i..] } fn main() -> u8 { rest(&[1, 2], 3).len() as u8 }'
    ).ok
  );
  assert.ok(
    read(
      'fn square<T: Copy + Mul<Output = T>>(value: T) -> T { value * value }'
    ).ok
  );
  assert.ok(
    read('fn get(b: &[u8], i: usize) -> u8 { *<[u8]>::index(b, i) }').ok
  );
  assert.ok(
    read(
      'fn clear(b: &mut [u8], i: usize) { *<[u8]>::index_mut(b, i) = 0; } fn main() -> u8 { clear(&mut [1, 2], 0); 0 }'
    ).ok
  );
  assert.ok(
    read(
      'fn main() -> u8 { let mut future = ready(()); let _ = future.poll(&mut context); 0 }'
    ).ok
  );
  assert.ok(
    read(
      'macro_rules! next { ($value:expr) => { $value + 1 }; } mod ported { #![dialect(Rust)] pub fn next(value: u8) -> u8 { next!(value) } } fn main() -> u8 { ported::next(255) }'
    ).ok
  );
  assert.ok(read('fn shift(a: u8, b: i128) -> u8 { a >> (b << 1) }').ok);
  assert.ok(read('fn main() -> u8 { get(&[1, 2], 2) }').ok);
  assert.ok(read('fn main() -> u8 { get(&mut [0; 2], 1) }').ok);
  assert.ok(read(contract).ok, 'native Rattle contracts');
  const annotated = `// License
#![dialect(Rust)]
/* Public identifier */
#[repr(transparent)]
pub struct Id(u16);
`;
  const parsed = read(annotated);
  assert.ok(parsed.ok);
  assert.equal(reconstructConcrete(parsed.syntax), annotated);
  assert.equal(read(annotated.replace('*/', '')).ok, false);
  assert.ok(read('#![dialect(Rust)]\nfn main() -> u8 { return 0; }').ok);
  assert.ok(read(`#![dialect(Rust)]\n#![total(derives)]\n${contract}`).ok);
  assert.equal(read(`#![total(,)]\n${contract}`).ok, false);
  assert.ok(
    read(
      'trait Poll<T> { fn poll(&pin mut self, data: &[T]) -> &pin const T; }'
    ).ok
  );
  assert.ok(
    read(
      `use std::marker::Model;\npub use crate::{Score as Points, sub::{self, *}};\n${contract}`
    ).ok
  );
  assert.equal(read(`use std::;\n${contract}`).ok, false);
  for (const name of [
    'identity',
    'claims',
    'even',
    'block',
    'model',
    'stack',
    'counter',
    'limit',
    'readings',
    'score',
    'metrics',
    'relay',
    'pair',
  ]) {
    const example = readFileSync(`examples/rattle/${name}/src/lib.rt`, 'utf8');
    assert.ok(read(example).ok, `Rattle ${name}`);
  }
  assert.ok(
    read(contract.replace('requires positive', 'requires* positive')).ok
  );
  assert.ok(read(contract.replace('requires positive', 'for "entry"')).ok);
  assert.equal(
    read(contract.replace('requires positive', 'ghost limit')).ok,
    false
  );
  assert.ok(read(contract.replace('result ≡ x', 'P {𝓁} x')).ok);
  assert.equal(read(contract.replace('ensures', 'ensure')).ok, false);
  assert.equal(read(contract.replace('≡ x }', '≡ x')).ok, false);
  assert.equal(read(contract.replace('result ≡ x', '')).ok, false);
}

function checkOutput(parsed, language, program) {
  assert.ok(parsed.ok, `${language}: ${program}`);
  assert.ok(
    parsed.syntax.productions.some(
      ({ rule, concept }) => rule === 'output' && concept === 'Print'
    ),
    `Missing output production for ${language}: ${program}`
  );
}

function partsFor(language) {
  return language === 'rattle'
    ? ['lexicon', 'syntax', 'trivia']
    : ['lexicon', 'syntax'];
}

it('converts every scalar grammar offline and replays handwritten and generated programs', async () => {
  assert.deepEqual(
    profiles.map(({ language }) => language),
    scalarLanguageIds
  );
  const translator = createTranslator();
  await withDirectory(async (directory) => {
    const report = await importGrammarCatalog(
      { sources: profiles },
      directory,
      () => assert.fail('Unexpected network access')
    );
    for (const result of report.sources) {
      const { id, language } = result;
      assert.equal(result.status, 'converted', result.error);
      assert.equal(result.scope, 'scalar-subset');
      const coverage = result.productionCoverage;
      assert.equal(coverage.basis, 'executable');
      assert.ok(coverage.concepts > 0);
      assert.equal(coverage.unmapped, 0, id);
      assert.equal(
        coverage.concepts + coverage.surface + coverage.syntax,
        result.rules
      );
      const coverageText = await readFile(
        join(directory, id, 'production-coverage.lino'),
        'utf8'
      );
      assert.match(coverageText, /production output\s+means Print/u);
      assert.equal(result.semanticLowering, 'unverified');
      assert.deepEqual(result.diagnostics.components, partsFor(language));
      assert.deepEqual(result.undefinedRules, []);
      const source = await readFile(
        join(directory, id, 'executable.lino'),
        'utf8'
      );
      await checkCompilerWords(directory, id, source);
      const workspace = createGrammarWorkspace();
      const { grammar } = workspace.import({
        id,
        language,
        format: 'links',
        source,
      });
      const mapping = await readFile(
        join(directory, id, 'production-mapping.lino'),
        'utf8'
      );
      checkRangeSyntax(workspace, id);
      checkRattleContracts(workspace, id);
      if (id === 'crystal') {
        checkCrystalInteger(workspace, id);
      }
      assert.equal(grammar.rule('identifier').concept, 'grammar.identifier');
      assert.deepEqual(grammar.rule('name').sourceNames, [
        { source: 'syntax', name: 'name' },
      ]);
      const decorated = createTranslator({
        decorate: {
          parse: workspace.decorateParser(
            {
              [language]: (_, context) =>
                parseProgram(context.source, languageSyntax(language)),
            },
            { sourceId: id }
          ),
        },
      });
      const branch = 'x = 2\nif x < 3:\n    print(x)\nelse:\n    print(0)\n';
      const counting = 'for i in range(1, 5):\n    print(i)\n';
      const loops =
        language === 'agda'
          ? []
          : ['x = 2\nwhile x > 0:\n    print(x)\n    x = x - 1\n'];
      const examples = [
        functions[language],
        ...(language === 'agda'
          ? []
          : [
              translator.translate(
                'const xs = [3, 7]; let total = 0; for (const item of xs){total=total+item;}console.log(total);',
                'javascript',
                language
              ),
              translator.translate(
                'const xs = new Array(3).fill(0); xs[2] = 9; console.log(xs[2]);',
                'javascript',
                language
              ),
            ]),
        ...(language === 'elixir'
          ? [
              translator.translate(
                'x = 2\nif x < 3:\n    x = 4\nprint(x)\n',
                'python',
                language
              ),
            ]
          : []),
        ...[
          branch,
          counting,
          'print(1 == 2)\n',
          ...(language === 'agda' ? ['print(1 < 2)\n', 'print(False)\n'] : []),
          ...loops,
          'print("שלום")\n',
          'print(True)\n',
          'def square(n):\n    return n * n\n\nvalue = 3\nprint(square(square(value)))\n',
        ].map((input) => translator.translate(input, 'python', language)),
      ];
      if (language === 'elixir') {
        verifyElixirState(workspace, examples, mapping);
      }
      for (const program of examples) {
        const parsed = workspace.parse(program, { sourceId: id, mapping });
        checkOutput(parsed, language, program);
        assert.equal(reconstructConcrete(parsed.syntax), program);
        assert.equal(
          meaningDifference(
            translator.toMeta(program, language),
            decorated.toMeta(program, language)
          ),
          undefined
        );
      }
      const invalidControls = [
        translator
          .translate(branch, 'python', language)
          .replace(language === 'agda' ? '(x) <ᵇ (3)' : 'x < 3', 'x < )'),
        translator
          .translate(counting, 'python', language)
          .replace('λ i →', 'λ i')
          .replace('//1', '//0')
          .replace(/\.\.(?:\.|<)?5/u, language === 'rattle' ? '..==5' : '..=5'),
      ];
      for (const malformed of [
        ...invalidControls,
        '',
        functions[language].replace('a + b', 'a + )'),
        `${functions[language]}}`,
      ]) {
        const parsed = workspace.parse(malformed, { sourceId: id });
        assert.equal(parsed.ok, false, language);
        assert.equal(reconstructConcrete(parsed.syntax), malformed);
      }
    }
    assert.equal(report.converted, scalarLanguageIds.length);
  });
});

it('merges pinned EBNF and BNF, keeps aliases, and fails closed on a changed contract', async () => {
  const files = {
    'base.ebnf': 'start = name, suffix ; name = "a" ; suffix = "!" ;',
    'extra.bnf': '<name> ::= "b"\n<end> ::= "!"\n',
    'overrides.lino':
      'grammar-substitutions:\n  start base start\n  replace base name patch name\n',
    LICENSE: 'Unlicense',
  };
  const source = {
    id: 'sample',
    language: 'sample',
    format: 'composition',
    license: 'LICENSE',
    components: [
      { id: 'base', format: 'ebnf', source: 'base.ebnf' },
      { id: 'patch', format: 'bnf', source: 'extra.bnf' },
    ],
    requiredEquivalences: [['base:suffix', 'patch:end']],
    substitutions: 'overrides.lino',
    artifacts: Object.entries(files).map(([name, text]) => ({
      name,
      url: `https://example.org/${name}`,
      sha256: digest(text),
    })),
  };
  const fetchFile = (url) =>
    new globalThis.Response(files[url.pathname.slice(1)]);
  await withDirectory(async (directory) => {
    const run = (entry) =>
      importGrammarCatalog({ sources: [entry] }, directory, fetchFile);
    const {
      sources: [result],
    } = await run(source);
    assert.equal(result.status, 'converted', result.error);
    assert.deepEqual(
      result.diagnostics.shared.map(({ members }) => members),
      source.requiredEquivalences
    );
    const path = join(directory, source.id, 'executable.lino');
    const workspace = createGrammarWorkspace();
    workspace.import({
      ...source,
      format: 'links',
      source: await readFile(path, 'utf8'),
    });
    assert.ok(workspace.parse('b!', { sourceId: source.id }).ok);
    assert.equal(workspace.parse('a!', { sourceId: source.id }).ok, false);
    for (const patch of [
      { requiredEquivalences: [['base:name', 'patch:name']] },
      {
        components: [
          source.components[0],
          { ...source.components[1], edition: 'next' },
        ],
      },
      { components: [source.components[0], source.components[0]] },
      { artifacts: [...source.artifacts, source.artifacts[0]] },
      { substitutions: 'missing.lino' },
      {
        artifacts: [
          { ...source.artifacts[0], name: 'executable.lino' },
          ...source.artifacts,
        ],
      },
    ]) {
      const report = await run({ ...source, ...patch });
      assert.equal(report.failed, 1);
      await assert.rejects(readFile(path), { code: 'ENOENT' });
    }
  });
});
