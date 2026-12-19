import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const source = `
.read input.sql
SELECT category, COUNT(*) FROM items GROUP BY category ORDER BY category;
`;
assert.deepEqual(
  observeProgram(source, 'sql', {
    files: {
      'input.sql': `
CREATE TABLE items(category TEXT);
INSERT INTO items VALUES ('tea'), ('coffee'), ('tea');
`,
    },
  }),
  { stdout: 'coffee|1\ntea|2\n', files: [] }
);
assert.throws(
  () => observeProgram('SELECT * FROM absent;', 'sql', {}),
  /no such table: absent/
);
assert.throws(
  () => observeProgram('SELECT 1;', 'sql', { input: 'unused' }),
  /do not accept process input/
);
assert.throws(
  () => observeProgram('SELECT 1;', 'sql', { args: ['unused'] }),
  /do not accept process input/
);
console.log('Verified SQLite query results, relative inputs and diagnostics');
