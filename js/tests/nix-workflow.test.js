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
