import assert from 'node:assert/strict';

// Enter with a completed Meta run. Hold the next worker before its first
// message so that observing the previous output never depends on CPU speed.
export async function checkRecomputation(page) {
  const output = page.locator('#execution-output');
  const previous = await output.textContent();
  assert.ok(previous);
  assert.equal(await page.inputValue('#timeout'), '10');
  await page.evaluate(() => {
    const Worker = globalThis.Worker;
    globalThis.Worker = class extends Worker {
      constructor(url, options) {
        if (String(url).includes('execution-worker')) {
          return {
            postMessage(request) {
              globalThis.heldMode = request.mode;
            },
            terminate() {},
          };
        }
        super(url, options);
      }
    };
    globalThis.restoreWorker = () => {
      globalThis.Worker = Worker;
      delete globalThis.heldMode;
      delete globalThis.restoreWorker;
    };
  });
  try {
    await page.selectOption('#backend', 'javascript');
    await page.waitForFunction(() => globalThis.heldMode === 'javascript');
    assert.equal(await output.getAttribute('aria-busy'), 'true');
    assert.equal(await output.textContent(), previous);
    assert.equal(await page.textContent('#run-status'), '');
    await page.fill('#timeout', '0.2');
    await page.waitForSelector('#execution-output[aria-busy="false"]');
    assert.match(
      await output.textContent(),
      /Execution timed out after 200 ms/u
    );
  } finally {
    await page.evaluate(() => globalThis.restoreWorker());
  }
  await page.fill('#timeout', '10');
  await page.waitForSelector('#execution-output[aria-busy="false"]');
  assert.match(await page.textContent('#run-status'), /JavaScript/u);
  assert.equal(await output.textContent(), previous);
}
