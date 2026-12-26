// Exercise generated programs independently of their reverse readers.
// Public evidence is optional. Only fixed built-in code is executed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { discoverQuestion, translateQuestion } from '../../js/src/index.js';

const question = 'Which CPU your machine has?';
const sql = translateQuestion(question, 'sql');
const python = translateQuestion(question, 'python', { api: 'model' });
const output = execFileSync(
  'python3',
  [
    '-c',
    [
      'import sqlite3',
      python,
      "db = sqlite3.connect(':memory:')",
      "db.execute('CREATE TABLE machine(cpu TEXT, gpu TEXT)')",
      "db.execute(\"INSERT INTO machine VALUES ('alpha', 'beta')\")",
      'model = {"machine": {"cpu": "alpha", "gpu": "beta"}}',
      `assert db.execute(${JSON.stringify(
        sql
      )}).fetchone() == (answer_machine_cpu(model),)`,
      'print(answer_machine_cpu(model))',
    ].join('\n'),
  ],
  { encoding: 'utf8', timeout: 5000 }
);
assert.equal(output.trim(), 'alpha');

const online = process.argv.includes('--public');
const options = online
  ? { publicSearch: 'process.version javascript' }
  : {
      evidence: [{ text: 'Use process.version for the runtime release.' }],
    };
if (process.argv.includes('--skip-stack')) {
  options.fetch = (address, settings) =>
    new URL(address).hostname === 'api.stackexchange.com'
      ? Promise.reject(new Error('Respecting provider backoff'))
      : fetch(address, settings);
}
const expected = translateQuestion(
  'What is the program version?',
  'javascript'
);
const answer = await discoverQuestion(
  'How do I read the JavaScript runtime version?',
  'javascript',
  {
    ...options,
    api: 'program',
    verify({ path, code }) {
      if (path !== 'program.version' || code !== expected) {
        return false;
      }
      const value = execFileSync('node', ['--input-type=module', '-'], {
        input: `${expected}console.log(answer_program_version());`,
        encoding: 'utf8',
        timeout: 5000,
      });
      return value.trim() === process.version;
    },
  }
);
assert.equal(answer.path, 'program.version');
console.log(
  JSON.stringify(
    {
      model: output.trim(),
      path: answer.path,
      attempts: answer.attempts,
      errors: answer.errors,
    },
    null,
    2
  )
);
