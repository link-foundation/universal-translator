import { describe, expect, it } from 'test-anywhere';
import { extensions, shardOf } from '../../examples/programs/verify-native.mjs';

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
