const s = require('../../common-library/system.cjs');
const assert = require('node:assert/strict');
if (process.argv.includes('--trace')) {
  s.trace = (message) => require('node:fs').writeSync(2, `${message}\n`);
}
const first = s.threadStart(() => 11 * 2);
const second = s.threadStart(() => {
  throw new Error('worker failed');
});
assert.equal(s.threadJoin(first), 22);
assert.throws(() => s.threadJoin(first), /already joined/u);
assert.throws(() => s.threadJoin(second), /worker failed/u);
const listener = s.tcpListen('127.0.0.1', 0);
const client = s.tcpConnect('127.0.0.1', s.tcpLocalPort(listener));
const peer = s.tcpAccept(listener);
s.tcpSend(client, 'hé\0abc');
assert.equal(s.tcpReceive(peer, 3), 'hé');
assert.equal(s.tcpReceive(peer, 4), '\0abc');
s.tcpSend(peer, 'okay');
assert.equal(s.tcpReceive(client, 4), 'okay');
s.tcpSend(peer, 'é');
assert.throws(() => s.tcpReceive(client, 1), /Invalid TCP UTF-8/u);
assert.throws(() => s.tcpReceive(client, 1), /Invalid TCP UTF-8/u);
s.tcpClose(peer);
assert.throws(() => s.tcpReceive(client, 1), /Short TCP read/u);
s.tcpClose(client);
s.tcpClose(listener);
