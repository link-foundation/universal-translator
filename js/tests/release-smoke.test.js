import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { expect } from 'test-anywhere';
import { itUnless } from './helpers/skip.js';

const smoke = itUnless(
  globalThis.Bun || globalThis.Deno ? 'release runs on Node.js' : null
);
const source = 'print(42)\n';
const from = 'python';
const to = 'javascript';
const expected = 'console.log(42);\n';
const library = () => import('@link-foundation/universal-translator');

smoke('translates through the public package export', async () => {
  const { translate } = await library();
  expect(translate(source, from, to)).toBe(expected);
});

smoke('translates stdin through the CLI', () => {
  const cli = fileURLToPath(
    new URL('../../bin/universal-translator.js', import.meta.url)
  );
  const output = execFileSync(
    process.execPath,
    [cli, 'translate', from, to, '-'],
    {
      input: source,
      encoding: 'utf8',
      timeout: 15000,
    }
  );
  expect(output).toBe(expected);
});

smoke('serves translations over HTTP', async () => {
  const { createTranslationServer } = await library();
  const server = createTranslationServer();
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(`${base}/translate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source, from, to }),
      signal: AbortSignal.timeout(15000),
    });
    expect(response.status).toBe(200);
    expect((await response.json()).output).toBe(expected);
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

smoke('translates an editor request through the web app worker', async () => {
  const worker = new Worker(
    new URL('../../scripts/smoke-test-release.mjs', import.meta.url)
  );
  try {
    worker.postMessage({ id: 1, request: { input: source, from, to } });
    const [reply] = await once(worker, 'message', {
      signal: AbortSignal.timeout(15000),
    });
    expect(reply.id).toBe(1);
    expect(reply.result.complete).toBe(true);
    expect(reply.result.text).toBe(expected);
    expect(reply.result.lineMap).toEqual([[0, 0]]);
  } finally {
    await worker.terminate();
  }
});
