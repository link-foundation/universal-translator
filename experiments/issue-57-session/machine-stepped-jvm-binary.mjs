import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = readFileSync(
  new URL('./machine-stepped-range.py', import.meta.url),
  'utf8'
);
const expected = observeProgram(source, 'python', {}).stdout;
const cli = process.argv[2];
const engines = [javascriptEngine(), ...(cli ? [rustEngine(cli)] : [])];
const directory = mkdtempSync(join(tmpdir(), 'machine-range-jvm-'));
const classpath = process.env.JASMIN_CLASSPATH;
const diagnose = process.env.JVM_DIAGNOSE_VERSION === '1';

try {
  for (const writer of engines) {
    const assembly = join(directory, 'program.j');
    writeFileSync(assembly, writer.translate(source, 'python', 'jvm'));
    execFileSync(classpath ? 'java' : 'jasmin', [
      ...(classpath ? ['-cp', classpath, 'jasmin.Main'] : []),
      '-d',
      directory,
      assembly,
    ]);
    const classFile = join(directory, 'Program.class');
    const binary = readFileSync(classFile);
    assert.equal(observeProgram(binary, 'jvm-class', {}).stdout, expected);
    if (diagnose) {
      console.log(
        execFileSync('javap', ['-c', classFile], { encoding: 'utf8' })
      );
      // Isolate failures after the version check without changing the source
      // class used for native verification.
      binary.writeUInt16BE(52, 6);
    }
    for (const reader of engines) {
      try {
        const output = reader.binary(binary, 'jvm-class', 'python');
        reader.assertMeaning(binary, output, 'jvm-class', 'python');
        assert.equal(observeProgram(output, 'python', {}).stdout, expected);
        console.log(
          `${writer.name} writer and ${reader.name} reader to Python`
        );
      } catch (error) {
        console.error(
          `${writer.name} writer and ${reader.name} reader: ${error.message}`
        );
        process.exitCode = 1;
      }
    }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
