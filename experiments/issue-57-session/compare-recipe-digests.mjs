// Supply the previous controlled.jsonl on stdin and the newly added profile IDs
// on the command line. Check all previous sources before replacing the digests.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { expand } from '../../examples/rosetta/priority/controlled.mjs';

let pages = 0;
let inputs = 0;
for await (const line of createInterface({ input: process.stdin })) {
  const { pageid, rows, sha256 } = JSON.parse(line);
  const { sources } = expand(rows);
  for (const id of process.argv.slice(2)) {
    assert.ok(Object.hasOwn(sources, id), `Missing ${id} on ${pageid}`);
    delete sources[id];
  }
  const digest = createHash('sha256')
    .update(JSON.stringify(sources), 'utf8')
    .digest('hex');
  assert.equal(digest, sha256, `Changed previous inputs on ${pageid}`);
  pages++;
  inputs += Object.keys(sources).length;
}
assert.ok(pages && inputs);
console.log(`Preserved ${inputs} input sources on ${pages} pages`);
