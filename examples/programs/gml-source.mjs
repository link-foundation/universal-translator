import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { languageSyntax } from '../../js/src/formal/languages.js';
import { tokenize } from '../../js/src/formal/lexer.js';
import { run } from './native-process.mjs';

export const ogm = process.env.OGM || 'ogm';

// OpenGML has no import statement. Link calls to the library's actual
// exports, including output operations in programs without collections.
const syntax = languageSyntax('gml');
const library = readFileSync(
  new URL('../../common-library/common_library.gml', import.meta.url),
  'utf8'
);
function declarations(tokens) {
  return new Set(
    tokens
      .filter(
        (t, i) => t.type === 'name' && tokens[i - 1]?.value === 'function'
      )
      .map((t) => t.value)
  );
}
const members = declarations(tokenize(library, syntax));
function usesLibrary(source) {
  const tokens = tokenize(source, syntax);
  const local = declarations(tokens);
  return tokens.some(
    (t, i) =>
      t.type === 'name' &&
      members.has(t.value) &&
      !local.has(t.value) &&
      tokens[i + 1]?.value === '('
  );
}

export function runOpenGml(file, execution, runScriptWithRandomProgress) {
  // The headless runner loads one script, while projects can add the
  // common library and the translated program as separate scripts.
  let source = readFileSync(file, 'utf8');
  if (source.includes('external_define("./ut_gml_system.so",')) {
    const shared = join(dirname(file), 'ut_gml_system.so');
    run('cc', [
      '-std=c11',
      '-shared',
      '-fPIC',
      fileURLToPath(
        new URL('../../common-library/gml_system.c', import.meta.url)
      ),
      '-o',
      shared,
    ]);
    file = join(dirname(file), 'system.gml');
    source = source.replaceAll(
      'external_define("./ut_gml_system.so",',
      () => `external_define(${JSON.stringify(shared)},`
    );
    writeFileSync(file, source);
  }
  if (usesLibrary(source)) {
    file = join(dirname(file), 'linked.gml');
    writeFileSync(file, `${library}\n${source}`);
  }
  const replay = {
    env: {
      // Each decimal draw occupies ten characters, including leading zeroes.
      UT_NATIVE_RANDOM_VALUES: execution?.randomDraws?.values
        .map((value) => String(value).padStart(10, '0'))
        .join(''),
    },
  };
  if (!/\/dev\/std(?:in|out|err)/u.test(readFileSync(file, 'utf8'))) {
    return runScriptWithRandomProgress(ogm, file, execution, replay);
  }
  // OpenGML can reopen POSIX pipes via /dev/stdin, /dev/stdout and /dev/stderr.
  // Relay those pipes to the native observer's socket descriptors.
  const shell =
    'exec 3>&2; exec "$@" < <(exec cat) > >(exec cat) 2> >(exec cat >&3 3>&-) 3>&-';
  const args = ['-c', shell, 'bash', ogm];
  return runScriptWithRandomProgress('bash', file, execution, {
    ...replay,
    args,
    defaultArgs: args,
  });
}
