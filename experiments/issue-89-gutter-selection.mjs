// Test WebKit's document selection in isolation from translation and execution.
// The app stylesheet, Monaco loader and line numbers match the app. Text on
// either side of the editor makes a page selection cross the whole margin.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { webkit } from 'playwright-core';

const require = createRequire(import.meta.url);
const { PNG } = require('../node_modules/playwright-core/lib/utilsBundle.js');

function sample(png, start) {
  const { data, width, height } = PNG.sync.read(png);
  assert.ok(start < height - 20);
  const pixels = [];
  for (let y = start; y < height - 10; y++) {
    const row = y * width;
    pixels.push(data.subarray(4 * (row + 2), 4 * (row + width - 3)));
  }
  return Buffer.concat(pixels);
}

const [captures, appUrl = 'http://127.0.0.1:5176/'] = process.argv.slice(2);
if (!captures) {
  throw new Error('Pass an existing directory for the screenshots');
}
const browser = await webkit.launch({
  executablePath: process.env.WEBKIT_EXECUTABLE || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1250, height: 1050 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(appUrl, (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: `<!doctype html>
      <link href="/src/styles.css" rel="stylesheet">
      <body style="padding:40px">
        <p>Source</p>
        <div id="source-text" style="height:640px;width:740px"></div>
        <p>Translation</p>
      </body>`,
    })
  );
  await page.goto(appUrl);
  await page.evaluate(async () => {
    const { loadMonaco } = await import('/src/monaco.js');
    const monaco = await loadMonaco();
    const editor = monaco.editor.create(
      globalThis.document.getElementById('source-text'),
      {
        theme: 'vs-dark',
        scrollBeyondLastLine: false,
        lineNumbersMinChars: 3,
        minimap: { enabled: false },
        folding: true,
        showFoldingControls: 'always',
      }
    );
    editor.setValue(
      'int main(int argc, char** argv)\n{\n    try{\n        int i=0;\n        throw 8;\n    }\n    catch(int e)\n    {\n        return e;\n    }\n    return 0;\n}'
    );
    editor.focus();
    editor.setPosition({ lineNumber: 12, column: 2 });
  });
  await page.waitForSelector('#source-text .margin .line-numbers');
  const margin = page.locator('#source-text .margin');
  await page.waitForFunction(
    () =>
      globalThis.document.querySelector('#source-text .margin').clientHeight >=
      630
  );
  const gutter = await margin.boundingBox();
  const line = await margin
    .locator('.line-numbers')
    .filter({ hasText: /^12$/u })
    .boundingBox();
  const blank = line.y + line.height - gutter.y;
  const start = Math.ceil(blank) + 8;
  const reference = sample(await margin.screenshot(), start);
  await page.mouse.click(8, gutter.y - 20);
  await page.keyboard.press('Control+a');
  const selected = await margin.evaluate((el) => ({
    length: el.ownerDocument.getSelection().toString().length,
    userSelect: globalThis.getComputedStyle(el).userSelect,
  }));
  const picture = await margin.screenshot({
    path: join(captures, 'gutter-selected.png'),
  });
  console.log({ blank, selected, errors });
  await page.mouse.click(line.x + line.width / 2, line.y + line.height / 2);
  const selection = await page.evaluate(async () => {
    const { loadMonaco } = await import('/src/monaco.js');
    const monaco = await loadMonaco();
    const editor = monaco.editor
      .getEditors()
      .find((e) => e.getDomNode().closest('#source-text'));
    return editor.getModel().getValueInRange(editor.getSelection());
  });
  assert.deepEqual(errors, []);
  assert.equal(selection, '}');
  assert.ok(selected.length > 0);
  assert.ok(
    reference.equals(sample(picture, start)),
    'Page selection painted the blank gutter'
  );
  assert.equal(selected.userSelect, 'none');
} finally {
  await browser.close();
}
