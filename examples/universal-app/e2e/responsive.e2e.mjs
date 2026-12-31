import assert from 'node:assert/strict';

// Check the actual editors, not their labels or grid tracks. Monaco and the
// native textareas have different DOM structures.
async function panes(page) {
  const { widths, heights, overflow } = await page.evaluate(() => {
    const boxes = [
      'source-text',
      'target-text',
      'source-meta',
      'execution-output',
    ].map((id) =>
      globalThis.document.getElementById(id).getBoundingClientRect()
    );
    return {
      widths: boxes.map((box) => box.width),
      heights: boxes.map((box) => box.height),
      overflow:
        globalThis.document.documentElement.scrollWidth - globalThis.innerWidth,
    };
  });
  assert.ok(overflow <= 0, 'no horizontal page scrolling');
  assert.ok(Math.max(...heights) - Math.min(...heights) < 1);
  assert.ok(Math.abs(widths[0] - widths[2]) < 1);
  assert.ok(Math.abs(widths[1] - widths[3]) < 1);
  return { left: widths[0], right: widths[1], height: heights[0] };
}

export async function responsiveTranslation(browser, url, errors) {
  const context = await browser.newContext({
    locale: 'ru',
    viewport: { width: 430, height: 932 },
    hasTouch: true,
    isMobile: true,
  });
  try {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url);
    await page.waitForSelector('#execution-output[aria-busy=false]');
    const locale = page.locator('#quick-locale');
    assert.equal(
      await locale.evaluate(
        (select) => globalThis.getComputedStyle(select).textOverflow
      ),
      'ellipsis'
    );
    await page.fill('textarea#source-text', 'console.log(123);');
    await page.waitForSelector('#target-text', { state: 'visible' });
    await page.waitForFunction(() =>
      globalThis.document
        .querySelector('#target-text')
        ?.value?.includes('print(123)')
    );
    await page.waitForSelector('.painted-input pre .hl-number');
    const handle = page.locator('.pane-sizer');
    assert.equal(await handle.isVisible(), false);
    await panes(page);

    await page.tap('#settings-link');
    const track = page
      .locator('#settings-panel ui-slider [data-part=track]')
      .first();
    assert.ok((await track.boundingBox()).width > 150);
    await page.tap('[data-key=editor] [role=combobox]');
    const option = page.locator('ui-option[data-value=monaco]');
    const box = await option.boundingBox();
    assert.ok(box.width > 250 && box.height < 80);
    await option.tap();
    await page.locator('#settings-panel button').first().tap();
    await page.locator('#source-text .view-line').first().tap();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.insertText('console.log(678);');
    await page.waitForSelector('#target-text[data-value*="print(678)"]');
    await panes(page);

    for (const viewport of [
      { width: 768, height: 1024 },
      { width: 1440, height: 1000 },
    ]) {
      await page.setViewportSize(viewport);
      await handle.waitFor();
      const before = await panes(page);
      assert.ok(Math.abs(before.left - before.right) < 1);
      const row = page.locator('.code-grid').first();
      const originalHeight = (await row.boundingBox()).height;
      await handle.press('ArrowDown');
      assert.equal((await panes(page)).height, before.height + 16);
      // Give the connector SVG time to acquire its expanded viewBox.
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            globalThis.requestAnimationFrame(() =>
              globalThis.requestAnimationFrame(() => resolve())
            )
          )
      );
      await handle.press('ArrowUp');
      await handle.press('ArrowUp');
      assert.equal((await panes(page)).height, before.height - 16);
      assert.ok((await row.boundingBox()).height <= originalHeight - 16);
      if (viewport.width > 860) {
        // The localized automatic choice must fit beside the native arrow.
        assert.ok(
          await locale.evaluate((select) => {
            const ctx = globalThis.document
              .createElement('canvas')
              .getContext('2d');
            ctx.font = globalThis.getComputedStyle(select).font;
            return (
              select.clientWidth >=
              ctx.measureText(select.selectedOptions[0].textContent).width + 24
            );
          })
        );
        await handle.press('ArrowLeft');
        assert.equal((await panes(page)).left, before.left - 16);
      }
      await handle.press('Home');
      assert.deepEqual(await panes(page), before);
    }

    await lockedTargets(page, url);
  } finally {
    await context.close();
  }
}

async function lockedTargets(page, url) {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto(new URL('to/blood/', url).href);
  await page.waitForSelector('#target-text[data-value*="42"]');
  assert.equal(await page.inputValue('#target-language'), 'blood');
  assert.equal(await page.isDisabled('#target-language'), true);
  assert.equal(await page.locator('.swap').count(), 0);
  assert.ok(await page.$eval('.brand-mark img', (img) => img.naturalWidth));
  await panes(page);
  assert.equal(await page.locator('.target-label svg').isVisible(), true);
  await page.click('#tab-docs');
  assert.ok(
    await page
      .locator('.docs pre')
      .innerText()
      .then((text) => text.includes('npm ci'))
  );
  assert.ok(
    (await page.locator('.docs pre').innerText()).includes('node --test')
  );
  assert.equal(
    await page.locator('.docs a[href$="/docs/questions.md"]').count(),
    1
  );
  await page.click('.target-list a[href$="to/rust/"]');
  await page.waitForSelector('.app-shell[data-target=rust]');
  assert.equal(await page.inputValue('#target-language'), 'rust');
  await page.waitForSelector('#execution-output[aria-busy=false]');
  await panes(page);

  for (const id of ['kova', 'arabic']) {
    await page.goto(new URL(`to/${id}/`, url).href);
    await page.waitForSelector('#execution-output[aria-busy=false]');
    assert.equal(await page.inputValue('#target-language'), id);
    assert.equal(await page.isDisabled('#target-language'), true);
    assert.equal(await page.isDisabled('#target-version'), true);
    await panes(page);
  }
  assert.equal(await page.locator('.endonym').innerText(), 'العربية');
  const release = page.locator('.header-version');
  const version = await release.innerText();
  assert.match(version, /^v\d+\.\d+\.\d+/u);
  assert.equal(version, await page.locator('#release-version').innerText());
  assert.ok(
    (await release.getAttribute('href')).endsWith(`/releases/tag/${version}`)
  );
}
