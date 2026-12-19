#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import samples from '../../data/grammars/scala/scanner-samples.json' with { type: 'json' };

// Parse independent units in batches without resolving dependencies or running code.
const inputs = [...samples];
const directory = new URL('../../examples/rosetta/', import.meta.url);
for (const name of readdirSync(directory).sort()) {
  if (/^\d+\.json$/u.test(name)) {
    const { sources } = JSON.parse(readFileSync(new URL(name, directory)));
    if (typeof sources?.scala === 'string') {
      inputs.push({ feature: name, source: sources.scala, ok: true });
    }
  }
}
for (const expected of [true, false]) {
  const dir = mkdtempSync(join(tmpdir(), 'scala-'));
  try {
    const batch = inputs.filter(({ ok, scala3 = ok }) => scala3 === expected);
    const files = batch.map(({ source }, i) => {
      const path = join(dir, `Input${i}.scala`);
      writeFileSync(path, source);
      return path;
    });
    const { status, stderr, error } = spawnSync(
      process.argv[2] ?? 'scalac',
      ['-Ystop-after:parser', '-color:never', ...files],
      {
        encoding: 'utf8',
        env: {
          ...process.env,
          JAVA_OPTS:
            '-Xmx150m -Xss1m -XX:ActiveProcessorCount=1 -XX:+UseSerialGC',
        },
      }
    );
    if (error) {
      throw error;
    }
    if (process.env.ROSETTA_VERBOSE) {
      console.error(stderr);
    }
    if (status !== (expected ? 0 : 1)) {
      console.error(status, stderr.slice(0, 2000));
      process.exitCode = 1;
    }
    for (const [i, { feature }] of batch.entries()) {
      const ok = !stderr
        .split('\n')
        .some((line) => line.includes(`Error: ${files[i]}:`));
      console.log(JSON.stringify({ feature, ok, expected }));
      if (ok !== expected) {
        console.error(feature);
        process.exitCode = 1;
      }
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
