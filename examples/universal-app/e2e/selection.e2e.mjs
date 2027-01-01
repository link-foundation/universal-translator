import assert from 'node:assert/strict';

// Use the colours Chromium paints, including the inactive editor's theme.
function luminance(rgb) {
  const channels = rgb.match(/^rgb\((\d+), (\d+), (\d+)\)$/u);
  assert.ok(channels, `Expected an opaque colour, got ${rgb}`);
  const [red, green, blue] = channels.slice(1).map((value) => {
    const c = Number(value) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}

function contrast(first, second) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

// The linked regions check leaves the final "second" selected. Collapse
// to its end and extend backwards so only "ond" gets the stronger colour.
export async function checkPartialSelection(tab) {
  await tab.keyboard.press('ArrowRight');
  for (let i = 0; i < 3; i++) {
    await tab.keyboard.press('Shift+ArrowLeft');
  }
  for (const side of ['source', 'target']) {
    const pane = tab.locator(`#${side}-text`);
    await pane
      .locator('.map-selection')
      .filter({ hasText: /^ond$/u })
      .waitFor();
    const spans = await pane.locator('.map-context').evaluateAll((nodes) =>
      nodes.map((node) => {
        const { color, backgroundColor } = globalThis.getComputedStyle(node);
        return {
          text: node.textContent,
          exact: node.classList.contains('map-selection'),
          background: backgroundColor,
          color,
        };
      })
    );
    const text = (exact) =>
      spans
        .filter((s) => s.exact === exact)
        .map((s) => s.text)
        .join('');
    assert.equal(text(false), 'secondsec', side);
    assert.equal(text(true), 'ond', side);
    const selected = spans.find((s) => s.exact);
    const strong = contrast(selected.color, selected.background);
    for (const span of spans.filter((s) => !s.exact)) {
      const soft = contrast(span.color, span.background);
      assert.ok(soft >= 4.5 && strong > soft, `${side} text contrast`);
      assert.ok(
        contrast(span.background, selected.background) >= 3,
        `${side} backgrounds`
      );
    }
  }
}
