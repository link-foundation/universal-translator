import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runOpenGml } from '../../examples/programs/gml-source.mjs';
import { itUnless, sandboxed } from './helpers/skip.js';
import { describe, expect, it } from 'test-anywhere';
import { extensions, shardOf } from '../../examples/programs/verify-native.mjs';
import { usesContractLibrary } from '../../examples/programs/contract-libraries.mjs';

it('links imports introduced by text operations and closure conversion', () => {
  for (const [target, statement] of [
    ['objc', '#import "common_library.h"'],
    ['java', 'a = CommonLibrary.appendValue(a, 1);'],
    ['fortran', '    use common_library'],
    ['bash', 'source "$(dirname "$0")/common_library.sh"'],
  ]) {
    expect(usesContractLibrary(target, statement)).toBe(true);
    expect(usesContractLibrary(target, '')).toBe(false);
  }
});

itUnless(sandboxed)(
  'links OpenGML output without a collection constructor',
  () => {
    const directory = mkdtempSync(join(tmpdir(), 'gml-output-'));
    try {
      const file = join(directory, 'program.gml');
      for (const call of [
        'print_line("hello")',
        'write_text("a")',
        'write_integer(2)',
        'end_line()',
        'ut_queue_create()',
      ]) {
        const program = `${call};\n`;
        writeFileSync(file, program);
        const script = runOpenGml(file, undefined, (_, path) =>
          readFileSync(path, 'utf8')
        );
        expect(script).toContain(`function ${call.split('(')[0]}(`);
        expect(script.endsWith(program)).toBe(true);
      }
      writeFileSync(
        file,
        'function print_line(t) { show_debug_message(t); }\nprint_line("write_integer(2)");'
      );
      expect(runOpenGml(file, undefined, (_, path) => path)).toBe(file);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  }
);

// The native check deals the (task, target) pairs to worker processes. The
// example programs are checked against 40 targets on 4-CPU runners, and
// 40 is a multiple of 4: a target dealt by its position alone would always
// fall to the same worker, which then compiles every Kotlin, Scala and C#
// program by itself after the other workers have finished.
describe('native check shards', () => {
  const targets = Object.keys(extensions);
  const tasks = 30;

  it('deals a target to every shard in turn', () => {
    for (const shards of [2, 4, 8]) {
      for (let target = 0; target < targets.length; target += 1) {
        const dealt = new Set();
        for (let task = 0; task < tasks; task += 1) {
          dealt.add(shardOf(task, target, shards));
        }
        expect([...dealt].sort()).toEqual([...Array(shards).keys()]);
      }
    }
  });

  it('checks every pair on exactly one shard, in equal shares', () => {
    const shards = 4;
    const counts = Array(shards).fill(0);
    for (let task = 0; task < tasks; task += 1) {
      for (let target = 0; target < targets.length; target += 1) {
        const owners = [...Array(shards).keys()].filter(
          (shard) => shardOf(task, target, shards) === shard
        );
        expect(owners.length).toBe(1);
        counts[owners[0]] += 1;
      }
    }
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });
});
