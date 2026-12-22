import { afterAll, describe, expect } from 'test-anywhere';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { itUnless, sandboxed } from './helpers/skip.js';

const packageJson = JSON.parse(readFileSync('package.json', 'utf8'));
const env = { ...process.env, UNIVERSAL_TRANSLATOR_META_LANGUAGE: '' };
const it = itUnless(
  sandboxed,
  process.platform === 'win32' && 'npm.cmd requires a shell on Windows'
);

function run(file, args, cwd) {
  return execFileSync(file, args, {
    cwd,
    env,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 20000,
  });
}

function expectPackedFiles(files) {
  const paths = files.map((file) => file.path);
  expect(paths).toContain('bin/universal-translator.js');
  expect(paths).toContain('js/src/index.js');
  expect(paths).toContain('js/src/translator.js');
  expect(paths).toContain('js/src/live/node-translation-worker.js');
  expect(paths).toContain('js/src/live/node-execution-worker.js');
  expect(paths).toContain('js/src/live/bridge.js');
  expect(paths).toContain('data/definitions/wikidata-english.lino');
  expect(paths).toContain('vendor/meta-language-grammar/src/grammar.js');
  expect(paths).toContain('vendor/meta-language-grammar/LICENSE');
  expect(paths).toContain(
    'vendor/meta-language-grammar/src/vendor/grammars/python.wasm.gz'
  );
  expect(paths).toContain(
    'vendor/meta-language-grammar/src/vendor/grammars/python.LICENSE'
  );
  expect(paths).toContain(
    'vendor/meta-language-grammar/src/data/native-grammars/rust.lino'
  );
  expect(paths.some((path) => path.startsWith('js/tests/'))).toBe(false);
  expect(paths.filter((path) => path.startsWith('bin/'))).toEqual([
    'bin/sync.js',
    'bin/universal-translator.js',
  ]);
}

function installedCommand(workspace, args) {
  return run(
    join(workspace, 'node_modules', '.bin', 'universal-translator'),
    args,
    workspace
  );
}

function checkLiveRequest(workspace, cli) {
  const input = join(workspace, 'live.json');
  writeFileSync(input, JSON.stringify({ source: 'print(42)', reverse: true }));
  const pair = JSON.parse(cli('live', input));
  expect(pair.results.map(({ output }) => output)).toEqual(['42\n', '42\n']);
}

describe('published package artifact', () => {
  let workspace;
  let artifact;
  let installed = false;

  function packArtifact() {
    if (!artifact) {
      workspace ??= mkdtempSync(join(tmpdir(), 'translator-artifact-'));
      const packed = JSON.parse(
        run(
          'npm',
          [
            'pack',
            '--json',
            '--ignore-scripts',
            '--pack-destination',
            workspace,
          ],
          resolve('.')
        )
      );
      // npm 12 keys the JSON result by package name; older versions use an array.
      [artifact] = Object.values(packed);
    }
    return artifact;
  }

  function installArtifact() {
    const { filename } = packArtifact();
    if (!installed) {
      writeFileSync(
        join(workspace, 'package.json'),
        JSON.stringify({ private: true, type: 'module' })
      );
      run(
        'npm',
        [
          'install',
          join(workspace, filename),
          '--prefer-offline',
          '--ignore-scripts',
          '--no-audit',
          '--no-fund',
          '--package-lock=false',
        ],
        workspace
      );
      installed = true;
    }
  }

  const cli = (...args) => installedCommand(workspace, args);

  afterAll(() => {
    if (workspace) {
      rmSync(workspace, { recursive: true, force: true });
    }
  });

  it('packs the renamed package with its entry points and grammar', () => {
    const { name, filename, files } = packArtifact();
    expect(name).toBe('@link-foundation/universal-translator');
    expect(filename).toBe(
      `link-foundation-universal-translator-${packageJson.version}.tgz`
    );
    expectPackedFiles(files);
  });

  it('installs the tarball with a working npx command', () => {
    installArtifact();
    expect(
      run(
        'npm',
        ['exec', '--offline', '--', 'universal-translator', '--version'],
        workspace
      ).trim()
    ).toBe(packageJson.version);
    expect(cli('--help')).toContain('Usage: universal-translator');
    expect(cli('add', '2', '3').trim()).toBe('5');
  });

  it('checks parity and translates source with the installed command', () => {
    installArtifact();
    const input = join(workspace, 'source.py');
    writeFileSync(input, 'print("Hello, World!")\n');
    writeFileSync(
      join(workspace, 'parity.json'),
      JSON.stringify({
        version: 1,
        engines: ['python'],
        modules: [
          {
            id: 'greeting',
            files: {
              python: [
                {
                  path: 'source.py',
                  sha256: createHash('sha256')
                    .update(readFileSync(input))
                    .digest('hex'),
                },
              ],
            },
          },
        ],
      })
    );
    expect(JSON.parse(cli('sync', '--json')).clean).toBe(true);
    expect(cli('translate', 'python', 'javascript', input)).toBe(
      'console.log("Hello, World!");\n'
    );
    const encoded = join(workspace, 'source.lino');
    writeFileSync(encoded, cli('encode-cst', 'Python', input));
    expect(cli('decode-cst', encoded)).toBe('print("Hello, World!")\n');
  });

  it('runs both sides of a live request from the installed tarball', () => {
    installArtifact();
    checkLiveRequest(workspace, cli);
  });

  it('translates programs with the installed command', () => {
    installArtifact();
    const program = join(workspace, 'main.js');
    writeFileSync(program, 'const answer = 6 * 7;\nconsole.log(answer);\n');
    const rust = cli('translate-program', 'javascript', 'rust', program);
    expect(rust).toContain('fn main()');
    expect(rust).toContain('println!');
    const lean = join(workspace, 'Main.lean');
    writeFileSync(lean, 'def main : IO Unit := do\n  IO.println "Hello"\n');
    const encoded = join(workspace, 'Main.lino');
    writeFileSync(encoded, cli('encode-cst', 'Lean', lean));
    const fromLean = cli('translate-program', 'cst', 'javascript', encoded);
    expect(fromLean).toContain('console.log("Hello")');
  });

  it('imports both public entry points from the installed package', () => {
    installArtifact();
    const evaluate = (source) =>
      run(
        process.execPath,
        [
          ...(globalThis.Deno ? ['eval'] : ['--input-type=module', '-e']),
          source,
        ],
        workspace
      ).trim();
    expect(
      evaluate(
        "import { multiply } from '@link-foundation/universal-translator'; console.log(multiply(6, 7));"
      )
    ).toBe('42');
    expect(
      evaluate(
        "import { createGrammarWorkspace, reconstructConcrete } from '@link-foundation/universal-translator/grammar'; const workspace = createGrammarWorkspace(); workspace.import({ id: 'greeting', language: 'english', format: 'ebnf', source: 'start = \"hello\";' }); const result = workspace.parse('hello', { sourceId: 'greeting' }); console.log(reconstructConcrete(result.syntax));"
      )
    ).toBe('hello');
  });
});
