import { describe, expect, it } from 'test-anywhere';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { run } from '../../examples/programs/native-process.mjs';
import { itUnless, noPosixShell, notLinux, sandboxed } from './helpers/skip.js';

// The install and smoke-test steps run scripts, so a shellcheck job and these
// tests can check what used to be inline workflow text.
const workflow = readFileSync(
  '.github/workflows/release.yml',
  'utf8'
).replaceAll('\r\n', '\n');
const crossLanguage = readFileSync(
  '.github/workflows/cross-language.yml',
  'utf8'
).replaceAll('\r\n', '\n');
const toolchains = readFileSync(
  '.github/actions/setup-native-toolchains/action.yml',
  'utf8'
).replaceAll('\r\n', '\n');

function step(source, name) {
  const steps = source.split(/\n +(?=- (?:name|uses):)/u);
  const found = steps.find((entry) => entry.startsWith(`- name: ${name}\n`));
  expect(typeof found).toBe('string');
  return found;
}

function writeStub(file, body) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(file, 0o755);
}

itUnless(sandboxed, noPosixShell)(
  'isolates parallel JVMs without filtering program output or changing legacy launches',
  () => {
    const root = mkdtempSync(join(tmpdir(), 'native-jvm-'));
    try {
      const env = {
        ...process.env,
        PATH: `${root}:${process.env.PATH}`,
        JAVA_TOOL_OPTIONS: '-Xmx64m',
        JAVA_OPTS: '-Xms16m',
      };
      const flag = '-XX:+PerfDisableSharedMem -XX:ActiveProcessorCount=2';
      for (const tool of [
        'java',
        'scala',
        'scalac',
        'groovy',
        'java-1.4',
        'scala-2.9',
      ]) {
        writeStub(
          join(root, tool),
          'echo "$*|$JAVA_TOOL_OPTIONS|$JAVA_OPTS"\necho "[warning] program output"'
        );
      }
      const launch = (tool) => run(tool, ['Main'], { env });
      const output = '\n[warning] program output\n';
      expect(launch('scala')).toBe(`Main|-Xmx64m ${flag}|-Xms16m${output}`);
      expect(launch('scalac')).toBe(launch('scala'));
      expect(launch('java')).toBe(`${flag} Main|-Xmx64m|-Xms16m${output}`);
      expect(launch('groovy')).toBe(`Main|-Xmx64m|-Xms16m ${flag}${output}`);
      expect(launch('java-1.4')).toBe(`Main|-Xmx64m|-Xms16m${output}`);
      expect(launch('scala-2.9')).toBe(launch('java-1.4'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
);

// Runs a script with stub commands placed first on the PATH; `home` stubs
// are written below the temporary HOME.
function runWithStubs(script, stubs, { args = [], env = {}, home = {} } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'native-setup-'));
  try {
    for (const [command, body] of Object.entries(stubs)) {
      writeStub(join(root, 'bin', command), body);
    }
    for (const [file, body] of Object.entries(home)) {
      writeStub(join(root, file), body);
    }
    const log = join(root, 'calls.log');
    writeFileSync(log, '');
    const githubPath = join(root, 'github-path');
    const githubEnv = join(root, 'github-env');
    const result = spawnSync('bash', [resolve(script), ...args], {
      encoding: 'utf8',
      timeout: 30000,
      env: {
        ...process.env,
        PATH: `${join(root, 'bin')}:${process.env.PATH}`,
        HOME: root,
        RUNNER_TEMP: root,
        GITHUB_PATH: githubPath,
        GITHUB_ENV: githubEnv,
        CALLS: log,
        JAVA_HOME_21_X64: '',
        ...(typeof env === 'function' ? env(root) : env),
      },
    });
    const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
    return {
      ...result,
      root,
      calls: read(log),
      githubPath: read(githubPath),
      githubEnv: read(githubEnv),
    };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

itUnless(sandboxed, noPosixShell)(
  'provides the scalar compilers inside the Rosetta conformance command',
  () => {
    const shard = workflow
      .split('  rosetta-native:')[1]
      .split('  docker-build:')[0];
    expect(shard).toContain("INSTALL_ROSETTA_SCALARS: 'true'");
    expect(shard).toContain('bash scripts/with-scalar-compilers.sh');
    const apt = runWithStubs(
      'scripts/install-native-tools.sh',
      {
        sudo: 'case " $* " in *" install "*) echo "$*" >> "$CALLS"; exit 42;; esac',
      },
      { env: { INSTALL_ROSETTA_SCALARS: 'true' } }
    );
    expect(apt.status).toBe(42);
    for (const dependency of [
      'elixir',
      'agda-bin',
      'agda-stdlib',
      'libghc-network-dev',
      'libghc-random-dev',
      'ghc',
      'crystal',
    ]) {
      expect(apt.calls.split(/\s+/u)).toContain(dependency);
    }
    const result = runWithStubs(
      'scripts/with-scalar-compilers.sh',
      {
        kova: 'echo kova',
        blood: 'echo blood',
        rattle: 'echo "rattle $RATTLE_LIBRARY"',
        curl: 'exit 93',
        git: 'exit 94',
      },
      {
        env: { RATTLE_LIBRARY: '/path with spaces' },
        args: [
          'bash',
          '-c',
          'kova && blood && rattle && echo "$1" && exit 17',
          'sh',
          '3/64',
        ],
      }
    );
    expect(result.status).toBe(17);
    expect(result.stdout).toBe('kova\nblood\nrattle /path with spaces\n3/64\n');
  }
);

describe('native translation setup scripts', () => {
  it('runs the scripts from the workflow steps', () => {
    const nativeTools = step(workflow, 'Set up native translation toolchains');
    expect(nativeTools).toContain(
      'uses: ./.github/actions/setup-native-toolchains'
    );
    expect(nativeTools).toContain(
      "scope: ${{ matrix.target-group != 'other' && 'jvm-dotnet' || 'all' }}"
    );
    const archives = step(toolchains, 'Install native archives');
    expect(archives).toContain(
      'bash scripts/install-native-archives.sh "${args[@]}"'
    );
    expect(archives).toContain('args=(--jvm-dotnet-only)');
    expect(step(toolchains, 'Install native tools')).toContain(
      "if: inputs.scope == 'all'"
    );
    expect(
      step(crossLanguage, 'Install Dart and Julia for native comparisons')
    ).toContain('bash scripts/install-native-archives.sh --file-io-only');
    const rosettaTools = step(
      crossLanguage,
      'Set up native translation toolchains for Rosetta Code'
    );
    expect(rosettaTools).toContain(
      'uses: ./.github/actions/setup-native-toolchains'
    );
    expect(rosettaTools).toContain("INSTALL_ROSETTA_LEGACY: 'true'");
    expect(
      step(crossLanguage, 'Compare the JavaScript and Rust command lines')
    ).toContain('OGM: ${{ runner.temp }}/opengml-bin/ogm');
    const provers = step(toolchains, 'Install Lean and Rocq');
    expect(provers).toContain(
      'CACHE_HIT: ${{ steps.provers-cache.outputs.cache-hit }}'
    );
    expect(provers).toContain('bash scripts/install-provers.sh');
    const smoke = step(workflow, 'Smoke test the Docker image');
    expect(smoke).toContain('IMAGE: pr-check:${{ github.sha }}');
    expect(smoke).toContain(
      'run: bash scripts/smoke-test-docker-image.sh "$IMAGE"'
    );
  });
});

describe('native runtime archives', () => {
  const downloads = {
    curl: 'echo "curl $*" >> "$CALLS"; for last; do :; done; touch "$last"',
    sha256sum: 'cat >/dev/null',
    unzip: 'echo "unzip $*" >> "$CALLS"',
    tar: 'echo "tar $*" >> "$CALLS"',
  };

  it('pins a SHA-256 sum for every archive it downloads', () => {
    const script = readFileSync('scripts/install-native-archives.sh', 'utf8');
    const fetches = script.match(/^[ \t]*fetch /gmu) ?? [];
    expect(fetches.length).toBe(5);
    const pinned = script.match(
      /^[ \t]*fetch (?:"[^"]+"|\S+) \\\r?\n[ \t]+\S+ [0-9a-f]{64}\r?$/gmu
    );
    expect(pinned?.length).toBe(fetches.length);
  });

  itUnless(sandboxed, noPosixShell)(
    'fails with an annotation when no source of an archive answers',
    () => {
      const result = runWithStubs('scripts/install-native-archives.sh', {
        curl: 'echo "curl $*" >> "$CALLS"; exit 22',
      });
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('::error::Could not download dart.zip');
      expect(result.calls).toContain('dartsdk-linux-x64-release.zip');
      expect(result.githubPath).toBe('');
      expect(result.githubEnv).toBe('');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'can install only the file I/O runtimes without modifying the workflow environment',
    () => {
      const result = runWithStubs(
        'scripts/install-native-archives.sh',
        downloads,
        { args: ['--file-io-only'] }
      );
      expect(result.status).toBe(0);
      expect(result.calls).toContain('dartsdk-linux-x64-release.zip');
      expect(result.calls).toContain('unzip -qo');
      expect(result.calls).toContain('julia-1.13.5-linux-x86_64.tar.gz');
      expect(result.calls).toContain('tar -xzf');
      expect(result.calls.match(/^curl /gm)?.length).toBe(2);
      expect(result.githubPath).toBe('');
      expect(result.githubEnv).toBe('');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'installs Scala and Groovy for Rosetta Code with Dart and Julia',
    () => {
      const result = runWithStubs(
        'scripts/install-native-archives.sh',
        downloads,
        { args: ['--rosetta-only'] }
      );
      expect(result.status).toBe(0);
      expect(result.calls.match(/^curl /gm)?.length).toBe(4);
      expect(result.githubPath).toContain('/dart-sdk/bin');
      expect(result.githubPath).toContain('/julia-1.13.5/bin');
      expect(result.githubPath).toContain('/scala3-3.10.1/bin');
      expect(result.githubPath).toContain('/groovy-5.1.5/bin');
      expect(result.githubEnv).toContain('GROOVY_HOME=');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'uses the runner JDK 21 for the managed runtimes when available',
    () => {
      const result = runWithStubs(
        'scripts/install-native-archives.sh',
        { ...downloads, java: 'exit 0' },
        {
          args: ['--jvm-dotnet-only'],
          env: (root) => ({ JAVA_HOME_21_X64: root }),
        }
      );
      expect(result.status).toBe(0);
      expect(result.githubPath.split('\n')[0]).toBe(`${result.root}/bin`);
      expect(result.githubEnv).toContain(`JAVA_HOME=${result.root}\n`);
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'installs only JVM runtime archives',
    () => {
      const result = runWithStubs(
        'scripts/install-native-archives.sh',
        downloads,
        {
          args: ['--jvm-dotnet-only'],
        }
      );
      expect(result.status).toBe(0);
      expect(result.calls.match(/^curl /gm)?.length).toBe(2);
      expect(result.calls).toContain('scala3-3.10.1.tar.gz');
      expect(result.calls).toContain('groovy-binary-5.1.5.zip');
      expect(result.githubPath.trim().split('\n')).toEqual([
        `${result.root}/tools/scala3-3.10.1/bin`,
        `${result.root}/tools/groovy-5.1.5/bin`,
      ]);
      expect(result.githubEnv).toContain('GROOVY_HOME=');
    }
  );
});

describe('legacy Rosetta runtime downloads', () => {
  itUnless(sandboxed, notLinux)(
    'recovers from transport failures and still checks the archive digest',
    () => {
      const { status, stderr, stdout } = spawnSync(
        'bash',
        ['experiments/issue-57-session/legacy-download-transport.sh'],
        { encoding: 'utf8', timeout: 5000 }
      );
      if (status !== 0) {
        throw new Error(
          `Transport experiment exited with ${status}\n${stdout}${stderr}`
        );
      }
      expect(stdout).toContain(
        'Transport fallback, checksum enforcement, and HTTP error propagation passed'
      );
    }
  );
});

describe('proof assistant setup', () => {
  itUnless(sandboxed, noPosixShell)('reuses just Lean for Rosetta Code', () => {
    const result = runWithStubs(
      'scripts/install-provers.sh',
      { curl: 'exit 1', opam: 'exit 1' },
      {
        args: ['--lean-only'],
        env: { CACHE_HIT: 'true' },
        home: { '.elan/bin/lean': 'echo "$0 --version" >> "$CALLS"' },
      }
    );
    expect(result.status).toBe(0);
    expect(result.calls).toContain('/.elan/bin/lean --version');
    expect(result.githubPath.trimEnd()).toMatch(/\/.elan\/bin$/);
    expect(result.githubPath).not.toContain('opam');
  });

  itUnless(sandboxed, noPosixShell)(
    'reuses cached provers without downloading them',
    () => {
      const version = 'echo "$0 --version" >> "$CALLS"';
      const result = runWithStubs(
        'scripts/install-provers.sh',
        { curl: 'echo curl >> "$CALLS"; exit 22', opam: 'exit 1' },
        {
          env: { CACHE_HIT: 'true' },
          home: { '.elan/bin/lean': version, '.opam/rocq/bin/rocq': version },
        }
      );
      expect(result.status).toBe(0);
      expect(result.calls).not.toContain('curl');
      expect(result.calls).toContain('/.elan/bin/lean --version');
      expect(result.calls).toContain('/.opam/rocq/bin/rocq --version');
      expect(result.githubPath).toContain('/.elan/bin\n');
      expect(result.githubPath).toContain('/.opam/rocq/bin\n');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'installs the provers when the cache missed',
    () => {
      const result = runWithStubs(
        'scripts/install-provers.sh',
        { curl: 'echo "curl $*" >> "$CALLS"; exit 22' },
        { env: { CACHE_HIT: 'false' } }
      );
      expect(result.status).toBe(22);
      expect(result.calls).toContain('elan-init.sh');
      expect(result.githubPath).toBe('');
    }
  );
});

describe('Docker image smoke test', () => {
  const responses = String.raw`
    case "$*" in
      *reverse*execute*false*) echo '{"left":"console.log(42);","right":"print(42)","views":[{"meta":"program"}],"results":[]}' ;;
      *reverse*) echo '{"left":"console.log(42);","right":"print(42)","views":[{"meta":"program"}],"results":[{"backend":"wasm","output":"42\n"},{"backend":"wasm","output":"42\n"}]}' ;;
      *rules*) echo '{"output":"names:"}' ;;
      *standards*) echo '{"vocabulary":[{"concept":"functionKeyword"}]}' ;;
      *live*) echo '{"output":"print(1 + )","views":[{"meta":"missing"}]}' ;;
      *fillRect*) echo '{"backend":"javascript","image":"data:image/png;base64,abc"}' ;;
      *execute*) echo '{"backend":"wasm","output":"42\n"}' ;;
      *sql*8080/simplify*) echo '{"output":"WHERE ok"}' ;;
      *8080/simplify*) echo '{"output":"{name email}"}' ;;
      *simplify*sql*) echo 'WHERE ok' ;;
      *simplify*graphql*) echo '{name email}' ;;
      *) exit 1 ;;
    esac
  `;
  const dockerStub = `
    echo "docker $*" >> "$CALLS"
    case "$1 $2" in
      "run --rm")
        set -- "$@" "$(cat)"
        echo "request $*" >> "$CALLS"
        case "$*" in
          *translate*) echo 'print("Hi")' ;;
          *) ${responses} ;;
        esac ;;
      "run -d") echo container-id ;;
    esac
  `;
  const curlStub = `
    echo "curl $*" >> "$CALLS"
    case "$*" in
      *languages*) echo '["python"]' ;;
      *8080/translate*) echo 'println!("Hi");' ;;
      *) ${responses} ;;
    esac
  `;

  itUnless(sandboxed, noPosixShell)(
    'requires both live translations without executing either Docker entry point',
    () => {
      const result = runWithStubs(
        'scripts/smoke-test-docker-image.sh',
        { docker: dockerStub, curl: curlStub },
        { args: ['pr-check:abc'], env: { UT_TRANSLATION_ONLY: '1' } }
      );
      expect(result.status).toBe(0);
      expect(result.calls).not.toContain('pr-check:abc execute');
      expect(result.calls).not.toContain('8080/execute');
      expect(result.calls.match(/"execute":false/g).length).toBe(4);
      expect(result.calls.match(/"reverse":true/g).length).toBe(2);
      expect(result.calls).toContain('8080/simplify');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'passes an image that translates over its CLI and HTTP',
    () => {
      const result = runWithStubs(
        'scripts/smoke-test-docker-image.sh',
        {
          docker: dockerStub,
          curl: curlStub,
        },
        { args: ['pr-check:abc'], env: { UT_TRANSLATION_ONLY: '' } }
      );
      expect(result.status).toBe(0);
      for (const command of [
        'translate',
        'live',
        'execute',
        'simplify',
        'rules',
        'standards',
      ]) {
        expect(result.calls).toContain(
          `docker run --rm -i pr-check:abc ${command}`
        );
        expect(result.calls).toContain(`http://localhost:8080/${command}`);
      }
      expect(result.calls).toMatch(/docker rm -f smoke-test-\d+/);
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'rejects a missing second execution result over HTTP',
    () => {
      const result = runWithStubs(
        'scripts/smoke-test-docker-image.sh',
        {
          docker: dockerStub,
          curl: curlStub.replace(/"results":\[\{[^}]+\},/, '"results":['),
        },
        { args: ['pr-check:abc'], env: { UT_TRANSLATION_ONLY: '' } }
      );
      expect(result.status).toBe(1);
      expect(result.calls).toContain('http://localhost:8080/live');
      expect(result.calls).not.toContain('http://localhost:8080/execute');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'removes the server container when a check fails',
    () => {
      const result = runWithStubs(
        'scripts/smoke-test-docker-image.sh',
        {
          docker: dockerStub,
          curl: 'case "$*" in *languages*) echo \'["python"]\' ;; *) echo broken ;; esac',
        },
        { args: ['pr-check:abc'] }
      );
      expect(result.status).toBe(1);
      expect(result.calls).toMatch(/docker rm -f smoke-test-\d+/);
    }
  );
});

itUnless(sandboxed, notLinux)(
  'retries a failed security index on the primary archive and stops if both fail',
  () => {
    const setup = step(toolchains, 'Restore Ubuntu native package downloads');
    expect(setup).toContain(
      'restore-keys: native-debs-noble-${{ runner.arch }}-'
    );
    for (const second of [0, 100]) {
      // Stop after installation so the ILAsm download never runs.
      const result = runWithStubs(
        'scripts/install-native-tools.sh',
        {
          sudo: `case " $* " in
            *" update "*)
              grep -E 'noble-(security|updates)' "$RUNNER_TEMP/native-tools.list" >> "$CALLS"
              grep -q 'security.ubuntu.com/ubuntu noble-security' "$RUNNER_TEMP/native-tools.list" && exit 100
              exit $SECOND ;;
            *" install "*) echo install >> "$CALLS"; exit 42 ;;
            *) exit 99 ;;
          esac`,
        },
        { env: { SECOND: String(second) } }
      );
      expect(result.status).toBe(second || 42);
      expect(result.calls).toMatch(
        /security\.ubuntu\.com.*noble-security.*\n.*security\.ubuntu\.com.*noble-updates.*\n.*archive\.ubuntu\.com.*noble-security/u
      );
      expect(result.calls.includes('install')).toBe(second === 0);
    }
  }
);

itUnless(sandboxed, notLinux)(
  'reuses only APT packages with current SHA-256 digests',
  () => {
    const root = mkdtempSync(join(tmpdir(), 'apt-replay-'));
    const archives = join(root, 'archives');
    try {
      mkdirSync(archives);
      const digest =
        'SHA256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
      const rows = [
        ['valid_1%3a2_amd64.deb', digest, 'abc'],
        ['other.deb', digest, 'bad'],
        ['stale.deb', 'MD5Sum:900150983cd24fb0d6963f7d28e17f72', 'abc'],
      ];
      for (const [file, , contents] of rows) {
        writeFileSync(join(root, file), contents);
      }
      const result = spawnSync(
        'bash',
        ['scripts/restore-native-packages.sh', root, archives],
        {
          encoding: 'utf8',
          input: rows
            .map(
              ([file, hash]) =>
                `'https://example.invalid/a' ${file} 3 ${hash}\n`
            )
            .join(''),
        }
      );
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Verified 1 cached');
      expect(readFileSync(join(archives, rows[0][0]), 'utf8')).toBe('abc');
      expect(existsSync(join(archives, 'other.deb'))).toBe(false);
      expect(existsSync(join(archives, 'stale.deb'))).toBe(false);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
);

itUnless(sandboxed, notLinux)(
  'isolates CLI comparison packages from unrelated runner repositories',
  () => {
    const setup = step(
      crossLanguage,
      'Install machine runtimes for native comparisons'
    );
    expect(setup).toContain('bash scripts/install-native-tools.sh --cli-only');
    expect(setup).not.toContain('apt-get');
    for (const status of [0, 100]) {
      const result = runWithStubs(
        'scripts/install-native-tools.sh',
        {
          sudo: `echo "$*" >> "$CALLS"
            case " $* " in
              *" update "*) exit 0 ;;
              *" install "*) exit "$INSTALL_STATUS" ;;
              *) exit 99 ;;
            esac`,
          'python3.12': 'exit 0',
        },
        { args: ['--cli-only'], env: { INSTALL_STATUS: String(status) } }
      );
      expect(result.status).toBe(status);
      const calls = result.calls.trim().split('\n');
      expect(calls.length).toBe(2);
      for (const call of calls) {
        expect(call).toContain(
          `-o Dir::Etc::sourcelist=${result.root}/native-tools.list`
        );
        expect(call).toContain('-o Dir::Etc::sourceparts=-');
      }
      expect(calls[0]).toContain('update --error-on=any');
      expect(calls[1]).toContain('install --yes --no-install-recommends');
      expect(calls[1]).toContain('gnat');
      expect(calls[1]).toContain('qemu-user');
      expect(calls[1]).not.toMatch(/python3\.12|octave|opam|scons/u);
    }
  }
);

itUnless(sandboxed, noPosixShell)(
  'requires Rattle to reject the translated source with the original errors',
  () => {
    const root = mkdtempSync(join(tmpdir(), 'rattle-diagnostics-'));
    try {
      const check = (message, status) =>
        runWithStubs(
          'scripts/check-rattle-diagnostics.sh',
          {
            node: 'echo translated',
            rattle: `
          echo "$*" >> "$CALLS"
          grep -q translated "\${!#}" || exit 42
          echo 'error: ${message}' >&2
          exit ${status}`,
          },
          {
            args: [root, 'rattle'],
            home: {
              'library/place': '',
              'tests/dialect/dyn_impls/shapes/bare.rs': '',
              'tests/dialect/dyn_impls/shapes/bare.stderr': 'error: invalid',
            },
            env: (home) => ({ RATTLE_LIBRARY: join(home, 'library') }),
          }
        );
      const result = check('invalid', 1);
      expect(result.status).toBe(0);
      expect(result.calls).toContain('/shapes.rtc');
      expect(check('invalid', 0).status).not.toBe(0);
      expect(check('different', 1).status).not.toBe(0);
      expect(check('invalid', 2).status).not.toBe(0);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
);

function checkRattleContracts(env = {}) {
  return runWithStubs(
    'scripts/check-rattle-contracts.sh',
    {
      node: `echo "$*" >>"$CALLS"
if [[ "$2" == translate && "$3" == examples/rattle/claims ]]; then
  cp -R "$3" "$4"
elif [[ "$2" == verify && "\${*: -2:1}" == --executable ]]; then
  for arg in "$@"; do
    if [[ "$arg" == *=*.bin ]]; then
      case "$arg" in
        */wide.bin) status=7 ;;
        */unsafe_bounds.bin) status=1 ;;
        */never.bin) status=$PANIC_STATUS ;;
        *) status=0 ;;
      esac
      printf '#!/usr/bin/env bash\\nexit %s\\n' "$status" >"\${arg#*=}"
      chmod +x "\${arg#*=}"
    fi
  done
  printf '#!/usr/bin/env bash\\nprintf "%%s" "$VERDICT_OUTPUT"\\nexit %s\\n' "$VERDICT_STATUS" >"\${!#}"
  chmod +x "\${!#}"
elif [[ "$2" == verify && "$3" == */invalid/claims ]]; then
  grep -Fxq '  prove = λ known. omega;' "$3/proofs/Lib.antt" || exit 2
  if [[ -n "$VERIFY_STATUS" ]]; then echo "unrelated failure" >&2; exit "$VERIFY_STATUS"; fi
  echo 'error: \`omega\` does not read the goal: it is a path with its ends in \`ℤ\` (checked-claim-0)' >&2
  echo "$3/proofs/Lib.antt:8:20" >&2
  exit 1
fi`,
      rattle: `set -eu
echo "$*" >>"$CALLS"
if [[ "$1" == build ]]; then
  while [[ "$1" != --output ]]; do shift; done
  status=42
  if [[ "$2" == */probe-translated ]]; then status=$TRANSLATED_STATUS; fi
  printf '#!/usr/bin/env bash\\nexit %s\\n' "$status" >"$2"
  chmod +x "$2"
  exit 0
fi
if [[ "$1" == object ]]; then echo "error: invalid" >&2; exit 1; fi
while (( $# )); do
  case "$1" in
    --codegen-output) [[ "$2" == *.rtc ]] || exit 21; touch "$2" ;;
    --codegen-interface) [[ "$2" == *.rtc && -f "$2" ]] || exit 22 ;;
    --output) touch "$2" ;;
    --interface) [[ -f "$2" ]] || exit 23 ;;
  esac
  shift
done`,
    },
    {
      home: {
        'library/place': '',
        'tests/dialect/printed_address/refused.rt': '',
        'tests/dialect/printed_address/refused.stderr': 'error: invalid',
      },
      env: (home) => ({
        TRANSLATED_STATUS: '42',
        VERIFY_STATUS: '',
        VERDICT_STATUS: '7',
        PANIC_STATUS: '132',
        VERDICT_OUTPUT: '',
        ...env,
        RATTLE: 'rattle',
        RATTLE_QEMU: '',
        RATTLE_LIBRARY: join(home, 'library'),
      }),
    }
  );
}

itUnless(sandboxed, noPosixShell)(
  'passes Rattle codegen layouts as .rtc files to dependent libraries',
  () => {
    const wrongExit = checkRattleContracts({ TRANSLATED_STATUS: '0' });
    expect(wrongExit.status).toBe(1);
    expect(wrongExit.stderr).toContain(
      'Expected translated claims probe to exit 42'
    );
    const badVerdict = checkRattleContracts({ VERDICT_STATUS: '0' });
    expect(badVerdict.status).toBe(1);
    expect(badVerdict.stderr).toContain('Expected verified claim to exit 7');
    for (const status of ['0', '1']) {
      const rejected = checkRattleContracts({ VERIFY_STATUS: status });
      expect(rejected.status).toBe(1);
      expect(rejected.stderr).toContain(
        'Expected rejection of the invalid signed equality proof'
      );
    }
    const result = checkRattleContracts();
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('Executed original claims probe');
    expect(result.stdout).toContain('Executed translated claims probe');
    expect(result.stdout).toContain('Rejected the invalid omega proof');
    expect(result.stdout).toContain(
      'Executed verified claim with exit status 7'
    );
    expect(result.stdout).toContain('Executed verified app with exit status 7');
    expect(result.stdout).toContain(
      'Executed verified alias with exit status 7'
    );
    expect(result.stdout).toContain(
      'Executed verified unit with exit status 0'
    );
    expect(result.calls).toMatch(
      /verify .*\/doubled --dependency .*\/core .*--verify-binary .*\/never=.*\/never.bin --verify-binary .*\/unit=.*\/unit.bin /u
    );
    expect(result.calls).toContain(
      `/doubled --dependency ${result.root}/library/core`
    );
    expect(result.calls).toMatch(
      /--verify-library .*\/lists --verify-library .*\/limits/u
    );
    expect(result.stdout).toContain(
      'Executed verified doubled with exit status 7'
    );
    expect(result.calls).toMatch(
      /verify .*\/app --dependency .*\/inherits --executable .*\/app\.bin/u
    );
    expect(result.calls).toMatch(/--codegen-interface .*\/core\.rtc/u);
    expect(result.calls).toMatch(/--codegen-output .*\/std\.rtc/u);
    expect(result.calls).toMatch(/verify .*\/identity/u);
    for (const crate of [
      'core',
      'access',
      'global',
      'alloc',
      'arena',
      'bump',
      'os',
      'heap',
      'std',
    ]) {
      expect(result.calls).toContain(
        `translate-library ${result.root}/library/${crate} `
      );
      expect(result.calls).toContain(`/translated/${crate}/src/lib.rt`);
    }
    expect(result.calls).toMatch(
      /check .*\/late_temporaries .*--edition 2021/u
    );
    expect(result.calls).toMatch(/check .*\/conditions .*--feature loud/u);
    expect(result.calls).toMatch(/check .*\/released .*--no-debug-assertions/u);
    expect(result.calls).toMatch(
      /interface --crate-name low .*\/low\/src\/lib\.rt/u
    );
    expect(result.calls).toMatch(
      /--errors --include-rs --pinned --native-errors .* rattle/u
    );
    expect(result.calls).toMatch(/interface .*\/below\/src\/lib\.rs/u);
    for (const call of result.calls.split('\n')) {
      if (call.includes('--codegen-')) {
        const interfaces = [...call.matchAll(/--interface (\S+)\.rti/gu)];
        for (const [, path] of interfaces) {
          expect(call).toContain(`--codegen-interface ${path}.rtc`);
        }
      }
    }
    const handlers = result.calls
      .split('\n')
      .filter(
        (line) => line.includes('translate ') && line.endsWith('/handlers')
      )
      .map((line) => line.split(' ').at(-1));
    expect(new Set(handlers).size).toBe(2);
    expect(result.calls).toMatch(
      /interface --crate-name released .*--no-debug-assertions released/u
    );
    for (const project of [
      'borrowed_calls',
      'inherent_impls',
      'narrowed',
      'tuple_keys',
    ]) {
      expect(result.calls).toContain(`/${project} --interface`);
    }
    for (const [consumer, producer] of [
      ['users', 'makers'],
      ['assertions', 'released'],
      ['exports', 'handlers'],
      ['implements', 'declares'],
      ['inferred_homes', 'declares'],
      ['inferred_homes', 'implements'],
      ['field_order', 'held'],
      ['locations', 'below'],
      ['scopes', 'shelf'],
      ['dyn_impls', 'shapes'],
      ['written_futures', 'timers'],
    ]) {
      const check = result.calls
        .split('\n')
        .find(
          (line) => line.includes('check ') && line.includes(`/${consumer} `)
        );
      expect(check).toContain(`/${producer}.rti`);
      expect(check).toContain(`/${producer}.rtc`);
    }
  }
);

itUnless(sandboxed, noPosixShell)(
  'checks the Rattle program exit codes, abort status and empty output against upstream',
  () => {
    const result = checkRattleContracts({ RATTLE_SUITE: 'core' });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain(
      'Executed verified never with exit status 132'
    );
    expect(result.stdout).toContain(
      'Executed verified wide with exit status 7'
    );
    expect(result.stdout).toContain(
      'Executed verified unsafe_bounds with exit status 1'
    );
    for (const name of [
      'cyclic_impls',
      'derefs',
      'erased_runs',
      'held_impls',
      'maybe_nan',
      'nested_linear',
      'operators',
    ]) {
      expect(result.stdout).toContain(
        `Executed verified ${name} with exit status 0`
      );
    }
    const unexpectedReturn = checkRattleContracts({
      RATTLE_SUITE: 'core',
      PANIC_STATUS: '0',
    });
    expect(unexpectedReturn.status).toBe(1);
    expect(unexpectedReturn.stderr).toContain(
      'Expected verified never to exit 132'
    );
    const noisy = checkRattleContracts({
      RATTLE_SUITE: 'core',
      VERDICT_OUTPUT: 'unexpected',
    });
    expect(noisy.status).toBe(1);
    expect(noisy.stderr).toContain('Unexpected output from verified doubled');
  }
);

itUnless(sandboxed, noPosixShell)(
  'partitions the Rattle checks without skipping the core proof or duplicating it',
  () => {
    for (const suite of [
      'contracts',
      'core',
      'dialect',
      'language',
      'proofs',
      'language-proofs',
    ]) {
      const result = checkRattleContracts({ RATTLE_SUITE: suite });
      expect(result.status).toBe(0);
      expect(result.calls.includes('examples/rattle/claims')).toBe(
        suite === 'contracts'
      );
      expect(result.calls.includes('--verify-library')).toBe(suite === 'core');
      expect(result.calls.includes('--verify-binary')).toBe(suite === 'core');
      expect(result.calls.includes('scripts/check-rattle-language.mjs')).toBe(
        suite === 'language' || suite === 'language-proofs'
      );
      expect(result.calls.includes('scripts/rattle-language-proofs.mjs')).toBe(
        suite === 'proofs' || suite === 'language-proofs'
      );
      expect(result.calls.includes('/long_arrays')).toBe(suite === 'dialect');
    }
    expect(checkRattleContracts({ RATTLE_SUITE: 'unknown' }).status).not.toBe(
      0
    );
  }
);

itUnless(sandboxed, noPosixShell)(
  'checks out the Rattle dialect projects before running compiler checks',
  () => {
    const setup = runWithStubs(
      'scripts/with-rattle.sh',
      {
        rattle: 'exit 0',
        jq: 'echo pinned',
        git: `echo "$*" >>"$CALLS"
if [[ $1 == init ]]; then
  mkdir -p "$3"/{antt/lib,antt/port,rattle/logic}
fi`,
      },
      { args: ['true'], env: { RATTLE_LIBRARY: '' } }
    );
    expect(setup.status).toBe(0);
    expect(setup.calls).toContain('rattle/third_party/rust/tests/dialect');
    expect(setup.calls).toContain('rattle/tests/main');
    expect(setup.calls).toMatch(/ rattle\/tests\/language /u);
    expect(setup.calls).toContain(
      'rattle/third_party/rust-blog/tests/language'
    );
    expect(setup.calls).toContain(
      'rattle/third_party/downcast-rs/tests/dialect'
    );
    expect(setup.calls).toMatch(
      /sparse-checkout set .* rattle\/tests\/dialect(?:\s|$)/u
    );
  }
);
