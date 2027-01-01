#!/usr/bin/env node

// Run the same focused tests as the main suite without its coverage or
// toolchain requirements. The web worker needs a browser-style message port.
import { execFileSync } from 'node:child_process';
import { isMainThread, parentPort } from 'node:worker_threads';

if (isMainThread) {
  execFileSync(process.execPath, ['--test', 'js/tests/release-smoke.test.js'], {
    cwd: new URL('../', import.meta.url),
    stdio: 'inherit',
    timeout: 60000,
  });
} else {
  globalThis.postMessage = (message) => parentPort.postMessage(message);
  await import('../examples/universal-app/src/translate-worker.js');
  parentPort.on('message', (data) => globalThis.onmessage({ data }));
}
