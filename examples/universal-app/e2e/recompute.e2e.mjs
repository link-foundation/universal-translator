import assert from 'node:assert/strict';

// Hold the next worker before its first message so that observing the
// previous output never depends on CPU speed.
async function holdExecution(page) {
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
}

// Open a fresh page so a random draw cannot change other tests' seed.
export async function checkBusyExample(browser, url) {
  const tab = await browser.newPage();
  try {
    await tab.goto(`${url}?seed=7`);
    await tab.waitForSelector('#execution-output[aria-busy=false]');
    const source = tab.locator('#source-text');
    const before = await source.getAttribute('data-value');
    assert.ok(before);
    await holdExecution(tab);
    await tab.selectOption('#backend', 'javascript');
    await tab.waitForFunction(() => globalThis.heldMode === 'javascript');
    const button = tab.locator('button[data-kind=Program]');
    assert.equal(await button.isEnabled(), true);
    await button.click();
    await tab.waitForFunction((old) => {
      const next =
        globalThis.document.querySelector('#source-text')?.dataset.value;
      return next && next !== old;
    }, before);
    // The previous worker must never have returned an answer or timed out.
    assert.doesNotMatch(
      await tab.innerText('#execution-output'),
      /timed out/iu
    );
  } finally {
    await tab.close();
  }
}

// Enter with a completed Meta run.
export async function checkRecomputation(page) {
  const output = page.locator('#execution-output');
  const previous = await output.textContent();
  assert.ok(previous);
  assert.equal(await page.inputValue('#timeout'), '10');
  await holdExecution(page);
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
