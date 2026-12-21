import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  javascriptEngine,
  rustEngine,
  verifyPair,
} from '../../scripts/check-rosetta.mjs';

const target = 'java@1.4';
const source = `
public class Main {
    public static void main(String[] args) throws Exception {
        System.out.println(System.getProperty("java.specification.version"));
        System.out.println(System.getProperty("java.class.version"));
        System.out.println(args[0]);
        System.out.println(System.in.read());
        java.io.FileInputStream input = new java.io.FileInputStream("input.txt");
        java.io.FileOutputStream output = new java.io.FileOutputStream("output.txt");
        for (int octet; (octet = input.read()) != -1;) output.write(octet);
        input.close();
        output.close();
    }
}
`;
assert.deepEqual(
  observeProgram(source, target, {
    input: 'X',
    args: ['two words'],
    files: { 'input.txt': 'fixture contents' },
    written: ['output.txt'],
  }),
  {
    stdout: '1.4\n48.0\ntwo words\n88\n',
    files: [['output.txt', Buffer.from('fixture contents')]],
  }
);

const directory = mkdtempSync(join(tmpdir(), 'rosetta-java14-'));
try {
  const file = join(directory, 'Main.java');
  const compile = () =>
    execFileSync('javac-1.4', ['-d', directory, file], { stdio: 'pipe' });
  writeFileSync(file, source);
  compile();
  const bytes = readFileSync(join(directory, 'Main.class'));
  assert.equal(bytes.readUInt32BE(0), 0xcafebabe);
  assert.equal(bytes.readUInt16BE(6), 48);
  writeFileSync(
    file,
    `class Main {
        void print(String[] args) {
            for (String arg : args) System.out.println(arg);
        }
    }`
  );
  assert.throws(compile, (error) =>
    /'for each' statements are only available if source level is 5\.0/u.test(
      error.stderr.toString()
    )
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
console.log('PASS Java 1.4 edition, class version, stdin, arguments and files');

const [binary] = process.argv.slice(2);
const engines = [javascriptEngine(), ...(binary ? [rustEngine(binary)] : [])];
for (const engine of engines) {
  const source =
    'const table = [3000000000]; let i = 0; table[i] += 1; console.log(table[i]);';
  verifyPair({ source, runs: [{ stdout: '3000000001\n' }] }, target, engine);
  const primes = JSON.parse(
    readFileSync('examples/rosetta/11872.json', 'utf8')
  );
  verifyPair(primes, target, engine);
  console.log(
    `PASS ${engine.name} ${target} wide array positions and prime jumps`
  );
}
for (const [task, stdout] of [
  ['reverse-a-string', '\u0301e😀a\n'],
  ['substring', '😀e\u0301\na😀\n\n'],
  ['string-comparison', '1\n-1\n0\n1\n'],
  ['palindrome-detection', 'yes\nno\nyes\n'],
]) {
  const source = readFileSync(`examples/programs/${task}.js`, 'utf8');
  for (const engine of engines) {
    verifyPair({ source, runs: [{ stdout }] }, target, engine);
    console.log(`PASS ${engine.name} ${target} ${task}`);
  }
}
