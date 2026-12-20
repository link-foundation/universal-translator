import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGrammarTranslator } from '../../js/src/translator.js';
import vocabulary from '../../js/src/natural/sources-vocabulary.js';
import { objpakRuntime } from '../../js/src/formal/objpak-runtime.js';
import { ontologySources } from '../../js/src/meta/ontology-sources.js';
import { splitVersion } from '../../js/src/meta/language-id.js';
import { translateTextModule } from './text-functions.mjs';
import { questionKey, answerKey } from '../../js/src/meta/questions.js';
import { ASPECTS } from '../../js/src/meta/question-aspects.js';
import { blockCommentEnd } from '../../js/src/translation/comment-syntax.js';
import { wasmLoopAcrossIfs } from '../../js/src/formal/machine-reader-wasm-control.js';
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
  `mod runtimes {
${runtimes.output}}`,
  `mod documents {
${documents.output}}`,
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
  assert_eq!(documents.read().unwrap()["test"], "value");`,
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
const directory = mkdtempSync(join(tmpdir(), 'self-translation-'));
try {
  const executable = join(directory, 'verify');
  execFileSync('rustc', ['--edition=2021', '-', '-o', executable], {
    input: program,
  });
  const contents = [objpakRuntime, ontologySources]
    .map((entries) => `${Object.entries(entries).flat().join('\0')}\0`)
    .join('');
  assert.deepEqual(
    execFileSync(executable),
    Buffer.from(vocabulary + contents)
  );
  console.log(
    'Rust matches the JavaScript runtime templates, ontology tables, vocabulary, suffix searches, delimiter scans, version splits, introspection aspects, keys and arithmetic examples.'
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
