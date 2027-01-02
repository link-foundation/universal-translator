#!/usr/bin/env node

// Run the same focused tests as the main suite without its coverage or
// toolchain requirements. The web worker needs a browser-style message port.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isMainThread, parentPort } from 'node:worker_threads';

const root = new URL('../', import.meta.url);

async function checkPackedRelease() {
  const { checkLibraryEntryPoint } = await import('./smoke-test-package.mjs');
  const workspace = mkdtempSync(join(tmpdir(), 'translator-pack-'));
  try {
    const archive = execFileSync(
      'npm',
      [
        'pack',
        '--offline',
        '--ignore-scripts',
        '--silent',
        '--pack-destination',
        workspace,
      ],
      { cwd: root, encoding: 'utf8' }
    ).trim();
    // Reuse the resolutions and cached tarballs from npm ci. The consumer
    // declares only the packed translator, so missing dependencies still fail.
    writeFileSync(join(workspace, 'package.json'), '{"private":true}');
    copyFileSync(
      new URL('package-lock.json', root),
      join(workspace, 'package-lock.json')
    );
    execFileSync(
      'npm',
      [
        'install',
        '--offline',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        join(workspace, archive),
      ],
      { cwd: workspace, stdio: 'inherit' }
    );
    checkLibraryEntryPoint({
      workspace,
      packageName: '@link-foundation/universal-translator',
    });
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
}

if (isMainThread) {
  execFileSync(process.execPath, ['--test', 'js/tests/release-smoke.test.js'], {
    cwd: root,
    stdio: 'inherit',
    timeout: 60000,
  });
  await checkPackedRelease();
} else {
  globalThis.postMessage = (message) => parentPort.postMessage(message);
  await import('../examples/universal-app/src/translate-worker.js');
  parentPort.on('message', (data) => globalThis.onmessage({ data }));
}
