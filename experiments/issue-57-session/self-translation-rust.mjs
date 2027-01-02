import './check-declaration-imports.mjs';
import './check-ranking-exports.mjs';
import './check-mutable-tables.mjs';
import './check-table-exports.mjs';
import './check-map-exports.mjs';
import './check-span-exports.mjs';
import './check-asset-exports.mjs';
import './check-line-exports.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGrammarTranslator } from '../../js/src/translator.js';
import vocabulary from '../../js/src/natural/sources-vocabulary.js';
import { objpakRuntime } from '../../js/src/formal/objpak-runtime.js';
import { ontologySources } from '../../js/src/meta/ontology-sources.js';
import { scalarKeywords } from '../../js/src/meta/scalar-keywords.js';
import { splitVersion } from '../../js/src/meta/language-id.js';
import { translateTextModule } from './text-functions.mjs';
import { questionKey, answerKey } from '../../js/src/meta/questions.js';
import { ASPECTS } from '../../js/src/meta/question-aspects.js';
import { blockCommentEnd } from '../../js/src/translation/comment-syntax.js';
import {
  machineTargets,
  machineTargetIds,
} from '../../js/src/formal/machine-targets.js';
import { wasmLoopAcrossIfs } from '../../js/src/formal/machine-reader-wasm-control.js';
import {
  jvmArrayIndex,
  jvmArrayIndexProcedure,
  jvmArrayLength,
  jvmArrayLengthProcedure,
} from '../../js/src/formal/machine-reader-jvm-arrays.js';
import { scanInputs } from './scan-inputs.mjs';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { translateStaticModule } from '../issue-32/static-module.mjs';
import { arithmeticExports, inputs } from './self-translation.mjs';

const translator = createGrammarTranslator();
const path = '../../js/src/meta/question-aspects.js';
const source = readFileSync(new URL(path, import.meta.url), 'utf8');
const moduleText = translateStaticModule(parseModule(source, path), translator);
const functions = Array.from(arithmeticExports(translator));
const textModule = translateTextModule(
  readFileSync(
    new URL('../../js/src/meta/language-id.js', import.meta.url),
    'utf8'
  ),
  'javascript'
);
const keys = 'js/src/meta/questions.js';
const keyModule = translateTextModule(
  readFileSync(new URL(`../../${keys}`, import.meta.url), 'utf8'),
  'javascript',
  keys
);
const vocabularyModule = translateTextModule(
  readFileSync(
    new URL('../../js/src/natural/sources-vocabulary.js', import.meta.url),
    'utf8'
  ),
  'javascript'
);
const runtimes = translateTextModule(
  readFileSync(
    new URL('../../js/src/formal/objpak-runtime.js', import.meta.url),
    'utf8'
  ),
  'javascript'
);
const documents = translateTextModule(
  readFileSync(
    new URL('../../js/src/meta/ontology-sources.js', import.meta.url),
    'utf8'
  ),
  'javascript'
);
const keywords = translateTextModule(
  readFileSync(
    new URL('../../js/src/meta/scalar-keywords.js', import.meta.url),
    'utf8'
  ),
  'javascript'
);
const samples = ['', 'python', '@', '@2', 'python@', 'a@@b', '語🌿@Д@5'];
const scanner = translateTextModule(
  readFileSync(
    new URL('../../js/src/translation/comment-syntax.js', import.meta.url),
    'utf8'
  ),
  'javascript'
);
const search = translateTextModule(
  readFileSync(
    new URL(
      '../../js/src/formal/machine-reader-wasm-control.js',
      import.meta.url
    ),
    'utf8'
  ),
  'javascript'
);
const targets = translateTextModule(
  readFileSync(
    new URL('../../js/src/formal/machine-targets.js', import.meta.url),
    'utf8'
  ),
  'javascript'
);
const records = translateTextModule(
  readFileSync(
    new URL(
      '../../js/src/formal/machine-reader-jvm-arrays.js',
      import.meta.url
    ),
    'utf8'
  ),
  'javascript'
);
assert.equal(
  records?.profile,
  'record-factory-export',
  'JVM array procedure exports'
);
// Build independent expectations from the values returned by the real JS
// module. Check every nested list entry and its type, including field order.
function expectedValue(value) {
  if (Array.isArray(value)) {
    return `Value::List(vec![${value.map(expectedValue).join(', ')}])`;
  }
  switch (typeof value) {
    case 'string':
      return `Value::Text(String::from(${JSON.stringify(value)}))`;
    case 'boolean':
      return `Value::Boolean(${value})`;
    case 'number':
      assert.ok(Number.isSafeInteger(value));
      return `Value::Integer(${value})`;
    default: {
      const pairs = Object.entries(value).map(
        ([key, item]) =>
          `(String::from(${JSON.stringify(key)}), ${expectedValue(item)})`
      );
      return `Value::Record(vec![${pairs.join(', ')}])`;
    }
  }
}

const searchCases = ['', 'i', 'l', 'li', 'libi', 'liilii', 'liib', 'iiii'];
function searchAssertion(input) {
  const frames = [...input].map((kind) => ({
    top: kind === 'l',
    otherwise: kind === 'i',
  }));
  const match = wasmLoopAcrossIfs(frames);
  const expected = match
    ? `Some((&frames[${frames.indexOf(match.loop)}], ${match.depth}))`
    : 'None';
  // A distinct index in every record detects selection of the wrong loop.
  const entries = frames.map(
    ({ top, otherwise }, i) => `(${i}, ${top}, ${otherwise})`
  );
  return `let frames: &[(usize, bool, bool)] = &[${entries.join(', ')}];
  assert_eq!(search::wasm_loop_across_ifs(frames, |item| item.2, |item| item.1), ${expected});`;
}
const scalarSlice = (text) =>
  `&${JSON.stringify(text)}.chars().collect::<Vec<_>>()`;
const program = [
  `pub mod targets {
${targets.output}}`,
  `mod records {
${records.output}}
use records::Value;`,
  `mod runtimes {
${runtimes.output}}`,
  `mod documents {
${documents.output}}`,
  `mod keywords {
${keywords.output}}`,
  `mod vocabulary {
${vocabularyModule.output}}`,
  `mod search {
${search.output}}`,
  `mod scan {
${scanner.output}}`,
  `mod language_id {
${textModule.output}}
use language_id::split_version;`,
  `mod questions {
${moduleText}}
mod question_keys {
${keyModule.output}}
use question_keys::{QUESTION_ASPECTS, question_key, answer_key};`,
  ...functions.map(({ rust }) => rust),
  'fn main() {',
  `{
    use targets::Value;
    assert_eq!(*targets::MACHINE_TARGETS.read().unwrap(), ${expectedValue(machineTargets)});
    let Value::Record(fields) = &mut *targets::MACHINE_TARGETS.write().unwrap() else { panic!() };
    fields.clear();
    assert_eq!(*targets::MACHINE_TARGET_IDS.read().unwrap(), vec![${machineTargetIds.map((id) => JSON.stringify(id)).join(', ')}]);
    assert!(targets::supports_machine_array_parameters("jvm"));
    assert!(!targets::supports_machine_array_parameters("other"));
    targets::MACHINE_TARGET_IDS.write().unwrap().push("other".into());
    assert!(targets::supports_machine_array_parameters("other"));
  }`,
  `assert_eq!(records::JVM_ARRAY_INDEX, ${JSON.stringify(jvmArrayIndex)});
  assert_eq!(records::JVM_ARRAY_LENGTH, ${JSON.stringify(jvmArrayLength)});
  assert_eq!(records::jvm_array_length_procedure(), ${expectedValue(jvmArrayLengthProcedure())});
  let original = records::jvm_array_index_procedure();
  assert_eq!(original, ${expectedValue(jvmArrayIndexProcedure())});
  let Value::Record(mut fields) = records::jvm_array_index_procedure() else { panic!() };
  let Value::List(code) = &mut fields.last_mut().unwrap().1 else { panic!() };
  code.clear();
  assert_eq!(original, records::jvm_array_index_procedure());`,
  'print!("{}", vocabulary::DEFAULT);',
  `let runtimes = &runtimes::OBJPAK_RUNTIME;
  for (key, value) in runtimes.read().unwrap().iter() {
      print!("{}\\0{}\\0", key, value);
  }
  runtimes.write().unwrap()[0].1 = "updated".into();
  assert_eq!(runtimes.read().unwrap()[0].1, "updated");
  let documents = &documents::ONTOLOGY_SOURCES;
  for (key, value) in documents.read().unwrap().iter() {
      print!("{}\\0{}\\0", key, value);
  }
  documents.write().unwrap().insert("test".into(), "value".into());
  assert_eq!(documents.read().unwrap()["test"], "value");
  let keywords = &keywords::SCALAR_KEYWORDS;
  for (key, value) in keywords.read().unwrap().iter() {
      print!("{}\\0{}\\0", key, value);
  }
  keywords.write().unwrap()[0].1 = "changed".into();
  assert_eq!(keywords.read().unwrap()[0].1, "changed");`,
  ...searchCases.map(searchAssertion),
  ...scanInputs.map(([prefix, input, open, close, nested, strings]) => {
    const text = prefix + input;
    const index = [...prefix].length;
    const { end, closed } = blockCommentEnd(
      [...text],
      index,
      [[...open], [...close]],
      nested,
      strings
    );
    return `assert_eq!(scan::block_comment_end(${scalarSlice(text)}, ${index}, ${scalarSlice(open)}, ${scalarSlice(close)}, ${nested}, ${strings}), (${end}, ${closed}));`;
  }),
  ...samples.map((input) => {
    const { id, version } = splitVersion(input);
    const data = JSON.stringify;
    const suffix = version === undefined ? 'None' : `Some(${data(version)})`;
    return `assert_eq!(split_version(${data(input)}), (${data(id)}, ${suffix}));`;
  }),
  `assert_eq!(QUESTION_ASPECTS, ${JSON.stringify(ASPECTS)});`,
  ...[...samples, ...ASPECTS].map(
    (input) =>
      `assert_eq!(question_key(${JSON.stringify(input)}), ${JSON.stringify(questionKey(input))});
assert_eq!(answer_key(${JSON.stringify(input)}), ${JSON.stringify(answerKey(input))});`
  ),
  ...functions.flatMap(({ name, original }) =>
    inputs.map(
      ([a, b]) => `assert_eq!(${name}(${a}, ${b}), ${original(a, b)});`
    )
  ),
  '}',
].join('\n');
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const directory = mkdtempSync(join(tmpdir(), 'self-translation-'));
  try {
    const executable = join(directory, 'verify');
    execFileSync('rustc', ['--edition=2021', '-', '-o', executable], {
      input: program,
    });
    const contents = [objpakRuntime, ontologySources, scalarKeywords]
      .map((entries) => `${Object.entries(entries).flat().join('\0')}\0`)
      .join('');
    assert.deepEqual(
      execFileSync(executable),
      Buffer.from(vocabulary + contents)
    );
    console.log(
      'Rust matches machine target key snapshots, membership, the JavaScript JVM array-index procedure, runtime templates, ontology tables, scalar keywords, vocabulary, suffix searches, delimiter scans, version splits, introspection aspects, keys and arithmetic examples.'
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
