import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { itUnless, sandboxed } from './helpers/skip.js';

const script =
  process.env.SAFARI_GUTTER_SCRIPT ??
  fileURLToPath(
    new URL('../../experiments/issue-16-gutter-safari.mjs', import.meta.url)
  );

itUnless(sandboxed)(
  'waits for Monaco mapping bars before checking the Safari gutter',
  async () => {
    const captures = await mkdtemp(join(tmpdir(), 'safari-gutter-'));
    let measurements = 0;
    const gestures = [];
    const server = createServer(async (request, response) => {
      let payload = '';
      for await (const chunk of request) {
        payload += chunk;
      }
      let value = null;
      if (request.url === '/status') {
        value = { ready: true };
      } else if (request.url === '/session') {
        value = { sessionId: 'test', capabilities: { browserName: 'safari' } };
      } else if (request.url.endsWith('/execute/sync')) {
        value = true;
        if (JSON.parse(payload).script.includes('function geometry(')) {
          measurements++;
          value = {
            x: 30,
            bottom: 200,
            blank: 400,
            blankHitsMargin: true,
            nativeSelection: 0,
            bars: measurements >= 4 ? [{ bottom: 200 }] : [],
          };
        }
      } else if (request.url.endsWith('/actions')) {
        gestures.push(measurements);
      } else if (request.url.endsWith('/element')) {
        value = { 'element-6066-11e4-a52e-4f735466cecf': 'editor' };
      } else if (request.url.endsWith('/screenshot')) {
        value = Buffer.from('mock screenshot').toString('base64');
      }
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ value }));
    });
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const { port } = server.address();
      const args = globalThis.Deno ? ['run', '-A'] : [];
      await promisify(execFile)(
        process.execPath,
        [
          ...args,
          script,
          `http://127.0.0.1:${port}`,
          'http://127.0.0.1/',
          captures,
        ],
        { timeout: 10_000 }
      );
      assert.equal(gestures.length, 3);
      assert.ok(gestures.every((count) => count >= 4));
      assert.deepEqual((await readdir(captures)).sort(), [
        'click.png',
        'drag-from-last-line.png',
        'drag-to-last-line.png',
        'editor.png',
        'initial.png',
      ]);
    } finally {
      server.closeAllConnections();
      await Promise.all([
        new Promise((resolve) => server.close(resolve)),
        rm(captures, { recursive: true, force: true }),
      ]);
    }
  }
);
