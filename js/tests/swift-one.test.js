import { it, expect } from 'test-anywhere';
import { swiftOneRunner } from '../../examples/programs/swift-source.mjs';
import { nativeProbeTargets } from '../../experiments/issue-57-session/native-probe-targets.mjs';

it('requires Swift 1 and runs the binary with the original input', () => {
  const commands = [];
  const runner = swiftOneRunner({
    run(tool, args, options) {
      commands.push([tool, ...args]);
      options?.observeStderr(
        'Apple Swift version 1.2 (swiftlang-602.0.49.6)\n'
      );
      return '';
    },
    execute(binary, args, execution) {
      commands.push([binary, ...args]);
      return execution.input;
    },
  });
  expect(runner.run('main.swift', [], { input: 'a b\n' })).toBe('a b\n');
  expect(commands).toEqual([
    ['swiftc-1', '-version'],
    ['swiftc-1', '-o', 'main.swift.out', 'main.swift'],
    ['main.swift.out'],
  ]);
});

it('rejects modern and unknown drivers before compiling Swift 1 source', () => {
  for (const version of [
    'Swift version 6.2',
    'Swift version 10.1',
    'unknown',
  ]) {
    const runner = swiftOneRunner({ run: () => version });
    expect(() => runner.run('main.swift', [], {})).toThrow(
      'must report Swift version 1.x'
    );
  }
});

it('separates controlled profiles from focused native execution', () => {
  const task = { sources: { arabic: '', c: '', 'swift@1': '', swift: '' } };
  expect(nativeProbeTargets(task, () => false)).toEqual(['c', 'swift']);
  expect(nativeProbeTargets(task, (tool) => tool === 'swiftc-1')).toEqual([
    'c',
    'swift@1',
    'swift',
  ]);
});

it('compiles a bounded replay with Swift 1 and verifies its progress', async () => {
  const { mkdtempSync, rmSync, readFileSync, writeFileSync } =
    await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const directory = mkdtempSync(join(tmpdir(), 'swift-one-'));
  const file = join(directory, 'main.swift');
  const fixture = { randomDraws: { bound: 20, values: [1, 10] } };
  let progress = '++';
  const runner = swiftOneRunner({
    run(tool, args) {
      expect(tool).toBe('swiftc-1');
      if (args[0] === '-version') {
        return 'Swift version 1.2';
      }
      expect(args.slice(-3, -1)).toEqual(['-D', 'UT_RANDOM_REPLAY']);
      const driver = readFileSync(args.at(-1), 'utf8');
      expect(driver).toContain('[Int] = [1, 10]');
      expect(driver).toContain('if limit != 20');
      expect(driver).toContain('Darwin.fputs("E", output)');
      return '';
    },
    executeWithRandomFixture(binary, args, execution, env) {
      expect(binary).toBe(`${file}.out`);
      expect(args).toEqual([]);
      expect(execution).toBe(fixture);
      writeFileSync(env.UT_NATIVE_RANDOM_PROGRESS, progress);
      return '1\n10\n';
    },
  });
  try {
    expect(runner.run(file, [], fixture)).toBe('1\n10\n');
    for (const [events, reason] of [
      ['+', 'unused'],
      ['B', 'bound differs'],
      ['++E', 'exhaustion'],
    ]) {
      progress = events;
      expect(() => runner.run(file, [], fixture)).toThrow(reason);
    }
    expect(() =>
      runner.run(file, [], { randomDraws: { bound: 20, values: ['1'] } })
    ).toThrow('malformed');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
