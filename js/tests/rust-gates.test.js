import { describe, expect, it } from 'test-anywhere';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { getJobBlock, readWorkflow } from './helpers/workflow.js';
import { itUnless, noPosixShell, sandboxed } from './helpers/skip.js';

const workflow = readFileSync(
  '.github/workflows/release.yml',
  'utf8'
).replaceAll('\r\n', '\n');

function step(name, file = workflow) {
  const start = file.indexOf(`- name: ${name}\n`);
  expect(start).toBeGreaterThan(-1);
  const end = file.indexOf('\n      - ', start + 1);
  return file.slice(start, end === -1 ? undefined : end);
}

// Runs the checker around a shell snippet that stands in for Cargo.
function check(snippet) {
  return spawnSync(
    'bash',
    ['scripts/check-cargo-warnings.sh', 'bash', '-c', snippet],
    { encoding: 'utf8', timeout: 5000 }
  );
}

describe('Rust warning gates', () => {
  it('builds test executables before starting the separate execution budget', () => {
    const build = 'Build Rust test executables and the CLI';
    expect(step(build)).toContain(
      `run: bash scripts/run-with-budget-warning.sh 480 "Rust compilation" bash -c 'cargo test --locked --no-run && cargo build --locked --bin universal-translator'`
    );
    expect(step('Test Rust')).toContain(
      'run: bash scripts/run-with-budget-warning.sh 720 "Rust test suite" cargo test --locked'
    );
    expect(workflow.indexOf(`- name: ${build}`)).toBeLessThan(
      workflow.indexOf('- name: Test Rust')
    );
  });

  it('translates published Python sources after building the Rust CLI', () => {
    const name = 'Translate published Python sources with both translators';
    expect(workflow.indexOf(`- name: ${name}`)).toBeGreaterThan(
      workflow.indexOf('- name: Build Rust test executables and the CLI')
    );
    expect(step(name)).toContain(
      'bun experiments/issue-89/original-mirror.mjs --current --python target/debug/universal-translator'
    );
  });

  it('fails Clippy on Cargo warnings as well as on lints', () => {
    expect(step('Lint Rust')).toContain(
      'run: bash scripts/check-cargo-warnings.sh cargo clippy --locked --all-targets -- -D warnings'
    );
  });

  it('runs both binary WebAssembly readers on the assembled references before uploading the CLI', () => {
    const readback = workflow.indexOf(
      'WASM_RUST_TRANSLATOR=target/debug/universal-translator bun experiments/issue-89/wasm-readback.mjs'
    );
    expect(readback).toBeGreaterThan(workflow.indexOf('- name: Test Rust'));
    expect(readback).toBeLessThan(
      workflow.indexOf('- name: Upload the tested translator')
    );
  });

  for (const format of ['wasm', 'jvm']) {
    it(`checks all four ${format} shards with the tested Rust CLI`, () => {
      const inputs = workflow.indexOf(
        `printf '%s\\n' {1..4}/4 | ${format.toUpperCase()}_RUST_TRANSLATOR=target/debug/universal-translator xargs -P4 -I{} env UT_BINARY_SHARD={} node --test js/tests/rosetta-${format}.test.js`
      );
      expect(inputs).toBeGreaterThan(workflow.indexOf('- name: Test Rust'));
      expect(inputs).toBeLessThan(
        workflow.indexOf('- name: Upload the tested translator')
      );
    });
  }

  it('splits the independent inputs into four paired checks before uploading the CLI', () => {
    const typed = workflow.indexOf(
      '--shard={1..4}/4 | UT_RUST=target/debug/universal-translator xargs -n1 -P4 bun experiments/issue-89/typed-recipes.mjs --paired'
    );
    expect(typed).toBeGreaterThan(workflow.indexOf('- name: Test Rust'));
    expect(typed).toBeLessThan(
      workflow.indexOf('- name: Upload the tested translator')
    );
  });

  it('denies rustdoc warnings such as broken intra-doc links', () => {
    const docs = step('Check Rust documentation');
    expect(docs).toContain('RUSTDOCFLAGS: -D warnings');
    expect(docs).toContain('run: cargo doc --locked --no-deps');
  });

  itUnless(sandboxed, noPosixShell)(
    'fails on a warning that Cargo exits 0 for',
    () => {
      const result = check(
        "echo 'warning: unused manifest key: package.bogus' >&2"
      );
      expect(result.status).toBe(1);
      expect(result.stdout).toContain('unused manifest key');
      expect(result.stderr).toContain('::error::Cargo reported warnings');
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'passes clean output and keeps a failing exit status',
    () => {
      const clean = check("echo '    Finished `dev` profile'");
      expect(clean.status).toBe(0);
      expect(clean.stdout).toContain('Finished');
      expect(check('echo "error[E0425]: oops"; exit 101').status).toBe(101);
    }
  );

  itUnless(sandboxed, noPosixShell)(
    'ignores a warning word that does not start a line',
    () => {
      expect(check("echo 'note: no warning: here'").status).toBe(0);
    }
  );
});

const priority = readWorkflow('.github/workflows/priority-inputs.yml');

it('checks the tested build in independent native and readback groups', () => {
  const caller = getJobBlock(workflow, 'priority-inputs');
  expect(caller).toContain('needs: [translation]');
  for (const input of ['artifact-name', 'source-tree']) {
    expect(caller).toContain(
      `${input}: \${{ needs.translation.outputs.${input} }}`
    );
  }
  const job = getJobBlock(priority, 'priority-inputs');
  for (const marker of [
    'fail-fast: false',
    'group: [native, readback, compiler]',
    'EXPECTED_TREE: ${{ inputs.source-tree }}',
    'uses: actions/download-artifact@v8',
    'name: ${{ inputs.artifact-name }}',
    'chmod +x target/debug/universal-translator',
    'UT_PRIORITY_GROUP: ${{ matrix.group }}',
    'bash scripts/check-regex-toolchains.sh',
    'bash scripts/check-rattle-dialect.sh library',
    'bash scripts/check-rattle-dialect.sh compiler',
  ]) {
    expect(job).toContain(marker);
  }
  expect(getJobBlock(workflow, 'pipeline-status')).toContain(
    "needs.priority-inputs.result != 'success'"
  );
});

it('includes every native priority profile and its assembler in the paired checks', () => {
  const script = readFileSync('scripts/check-priority-inputs.sh', 'utf8');
  const native = step(
    'Check native priority inputs with both engines',
    priority
  );
  expect(native).toContain('UT_RUST: target/debug/universal-translator');
  expect(native).toContain('bash scripts/check-priority-inputs.sh');
  expect(
    step('Install the pinned IL assembler for priority inputs', priority)
  ).toContain('bash scripts/install-ilasm.sh');
  expect(script).toContain('bun experiments/issue-89/regex-profiles.mjs');
  expect(script).toContain('bun experiments/issue-89/regex-elixir.mjs');
  expect(script).toContain('bash scripts/build-priority-hosts.sh "$host"');
  expect(script).toContain('export UT_MACHINE_HOST_DIR="$host"');
  expect(script).toContain('for (const id of Object.keys(profiles))');
  expect(script).toContain('for (const id of Object.keys(readbackProfiles))');
  for (const tools of [
    'elixir',
    'sqlite3 libsqlite3-dev',
    'jasmin-sable',
    'nasm',
    'llvm-18',
    'gcc-aarch64-linux-gnu libc6-dev-arm64-cross qemu-user',
  ]) {
    expect(script).toContain(`packages+=(${tools})`);
  }
});

itUnless(sandboxed, noPosixShell)(
  'checks each priority profile exactly once across both jobs',
  () => {
    function list(group) {
      const result = spawnSync(
        'bash',
        ['scripts/check-priority-inputs.sh', '--list'],
        {
          env: { ...process.env, UT_PRIORITY_GROUP: group },
          encoding: 'utf8',
          timeout: 10000,
        }
      );
      expect(result.status).toBe(0);
      return result.stdout.trim().split('\n');
    }
    const native = list('native');
    const readback = list('readback');
    const all = list('all');
    expect(native).toContain('jvm');
    expect(readback).toContain('elixir');
    expect([...native, ...readback]).toEqual(all);
    expect(new Set(all).size).toBe(all.length);
  }
);

itUnless(sandboxed, noPosixShell)(
  'prints the first nonempty Rust diagnostic for a failed dialect translation',
  () => {
    const result = spawnSync(
      'bash',
      [
        '-c',
        `
      set -eu
      dir=$(mktemp -d)
      trap 'rm -rf "$dir"' EXIT
      printf 'fn main() {}\n' > "$dir/input.rt"
      cat > "$dir/translator" <<'MOCK'
#!/bin/sh
echo >&2
echo "translation failed" >&2
exit 1
MOCK
      chmod +x "$dir/translator"
      UT_RUST="$dir/translator" "$1" experiments/issue-89/rattle-dialect.mjs "$dir"
    `,
        'check',
        process.execPath,
      ],
      { encoding: 'utf8', timeout: 15000 }
    );
    expect(result.status).toBe(1);
    expect(result.stdout).toContain('input.rt translation failed');
    expect(result.stdout).toContain('Stable translations 0 of 1');
  }
);

it('includes the pinned Rattle library and linked dialect Rust sources in paired readback', () => {
  const script = readFileSync('scripts/check-rattle-dialect.sh', 'utf8');
  expect(script).toContain('/rattle/library/');
  expect(script).toContain('/rattle/third_party/*/compiler/**/*.rt');
  expect(script).toContain(
    '"$source_dir/rattle/compiler" --compiler --include-rs --pinned'
  );
  expect(script).toContain('"$source_dir/rattle/tests/dialect" --include-rs');
  expect(script).toContain(
    '"$source_dir/rattle/library" --library --include-rs'
  );
});

itUnless(sandboxed, noPosixShell)(
  'checks Rattle statement test crates independently and reports the failing section',
  () => {
    const result = spawnSync(
      'bash',
      [
        '-c',
        `
      set -eu
      dir=$(mktemp -d)
      trap 'rm -rf "$dir"' EXIT
      mkdir -p "$dir/proving/statements/tests/cases"
      cat > "$dir/proving/statements/tests/cases/refused.rt" <<'CRATES'
//! statement cases
// ---- first
fn f() {}
// ---- second
fn f() {}
// ---- third
fn f( {
CRATES
      unset UT_RUST
      "$1" experiments/issue-89/rattle-dialect.mjs "$dir" --compiler --pinned
    `,
        'check',
        process.execPath,
      ],
      { encoding: 'utf8', timeout: 15000 }
    );
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Incomplete pinned compiler set');
    expect(result.stdout).toContain('refused.rt#1 ok');
    expect(result.stdout).toContain('refused.rt#2 ok');
    expect(result.stdout).toContain('refused.rt#3 ');
    expect(result.stdout).toContain('Stable translations 2 of 3');
  }
);

itUnless(sandboxed, noPosixShell)(
  'counts the annotated invalid cast separately and checks both Rust batch passes',
  () => {
    function audit(diagnostic, secondPass) {
      return spawnSync(
        'bash',
        [
          '-c',
          `
      set -eu
      dir=$(mktemp -d)
      trap 'rm -rf "$dir"' EXIT
      mkdir -p "$dir/typeck/tests/cases"
      {
        for ((i=0; i<47; i++)); do echo; done
        echo '// InvalidCast'
        echo 'fn case_11(x: u8) -> bool { x as bool }'
      } > "$dir/typeck/tests/cases/rejected.rt"
      echo 'fn keep() {}' > "$dir/z.rt"
      cat > "$dir/translator" <<'MOCK'
#!/bin/sh
test "$1" = translate-batch || exit 1
case "$(cat)" in
  *InvalidCast*) printf '[{"error":"%s"},{"translation":"fn keep() {}"}]' "$DIAGNOSTIC" ;;
  *) printf '%s' "$SECOND" ;;
esac
MOCK
      chmod +x "$dir/translator"
      DIAGNOSTIC="$2" SECOND="$3" UT_RUST="$dir/translator" "$1" experiments/issue-89/rattle-dialect.mjs "$dir" --compiler
    `,
          'check',
          process.execPath,
          diagnostic,
          JSON.stringify(secondPass),
        ],
        { encoding: 'utf8', timeout: 15000 }
      );
    }
    const reason = 'Unsupported Rattle conversion (line 49)';
    const stable = [{ translation: 'fn keep() {}' }];
    const good = audit(reason, stable);
    expect(good.status).toBe(0);
    expect(good.stdout).toContain('Expected rejections 1 of 1');
    expect(good.stdout).toContain('Stable translations 1 of 1');
    expect(audit('unexpected syntax', stable).status).toBe(1);
    expect(audit(reason, [{ translation: 'fn changed() {}' }]).status).toBe(1);
    expect(audit(reason, []).status).toBe(1);
  }
);
