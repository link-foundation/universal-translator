import { readFileSync, statSync } from 'node:fs';
import { parse } from 'yaml';
import { expect, it } from 'test-anywhere';

const path = '.github/workflows/nix.yml';
const { on, jobs } = parse(readFileSync(path, 'utf8'));
const flake = readFileSync('flake.nix', 'utf8');

it('checks every Linux package on a native runner', () => {
  const runners = { aarch64: 'ubuntu-24.04-arm', x86_64: 'ubuntu-24.04' };
  const systems = [...flake.matchAll(/"([\w]+-linux)"/gu)].map(([, id]) => id);
  const matrix = jobs.nix.strategy.matrix.include;
  expect(matrix.map(({ system }) => system).sort()).toEqual(systems.sort());
  for (const { system, runner } of matrix) {
    expect(runner).toBe(runners[system.split('-')[0]]);
  }
});

it('triggers the package checks for the files used by the derivation', () => {
  const files = new Set([path, 'flake.nix', 'flake.lock']);
  for (const source of [flake, readFileSync('package.nix', 'utf8')]) {
    for (const [, input] of source.matchAll(/\.\/(\w[\w./-]*)(?=[;\s])/gu)) {
      files.add(statSync(input).isDirectory() ? `${input}/**` : input);
    }
  }
  for (const input of files) {
    for (const { paths } of [on.pull_request, on.push]) {
      const matches = paths.filter(
        (pattern) =>
          input === pattern ||
          (pattern.endsWith('/**') && input.startsWith(pattern.slice(0, -2)))
      );
      expect([input, matches.length > 0]).toEqual([input, true]);
    }
  }
});

it('checks the local package and contributor shell offline after fetching inputs', () => {
  const script = 'scripts/check-nix-offline.sh';
  const commands = jobs.nix.steps.map(({ run }) => run).join('\n');
  expect(commands).toContain(
    'nix develop --no-update-lock-file . --command true'
  );
  expect(commands).toContain(`bash ${script} "$SYSTEM"`);
  expect(on.push.paths).toContain(script);
  expect(on.pull_request.paths).toContain(script);
  const source = readFileSync(script, 'utf8');
  for (const command of ['eval', 'run', 'profile add', 'develop']) {
    expect(source).toContain(`nix ${command} --offline --no-update-lock-file`);
  }
  expect(source).toContain('PATH=/nonexistent');
});

it('pins one compatible native canvas archive per supported flake output', () => {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  const systems = new Set(
    [...flake.matchAll(/"(\w+-(?:linux|darwin))"/gu)].map(([, id]) => id)
  );
  expect(systems.size).toBe(4);
  for (const system of systems) {
    const [arch, os] = system.split('-');
    const cpu = arch === 'aarch64' ? 'arm64' : 'x64';
    const selected = Object.entries(lock.packages).filter(
      ([name, dep]) =>
        name.startsWith('node_modules/@napi-rs/canvas-') &&
        !dep.dev &&
        dep.os.includes(os) &&
        dep.cpu.includes(cpu) &&
        (!dep.libc || dep.libc.includes('glibc'))
    );
    expect([system, selected.length]).toEqual([system, 1]);
    const [, archive] = selected[0];
    expect(archive.integrity).toMatch(/^sha512-/u);
    expect(archive.version).toBe(
      lock.packages['node_modules/@napi-rs/canvas'].version
    );
  }
});
