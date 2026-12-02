// Monaco can mount before either pane has painted its syntax colours.
export function previewEditorsReady() {
  return ['#source-text', '#target-text'].every((pane) => {
    const tokens = globalThis.document.querySelectorAll(
      `${pane} .view-line > span > span`
    );
    const colours = new Set(
      Array.from(tokens)
        .filter((token) => token.textContent.trim())
        .map((token) => globalThis.getComputedStyle(token).color)
    );
    return colours.size > 1;
  });
}
