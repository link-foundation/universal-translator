// Tesseract returns bounding boxes in image pixels. Recover indentation
// from the first code word, excluding an editor's line-number gutter.
export function recognizedSource(data) {
  const lines =
    data.blocks?.flatMap((block) =>
      block.paragraphs.flatMap((paragraph) => paragraph.lines)
    ) ?? [];
  if (!lines.length) {
    return data.text.trimEnd();
  }
  const code = codeLines(lines);
  const widths = lines
    .flatMap((line) =>
      line.words
        .filter((word) => word.text.length >= 3)
        .map((word) => (word.bbox.x1 - word.bbox.x0) / word.text.length)
    )
    .sort((a, b) => a - b);
  const width = widths[Math.floor(widths.length / 2)] || 1;
  // Proportional side bearings can move the detected left edge of
  // otherwise aligned lines by a fraction of a character.
  const columns = code
    .map(({ left }) => left)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const margin = columns[0];
  const indents = new Map();
  let start = margin;
  for (const x of columns) {
    if (x - start > width / 2) {
      start = x;
    }
    indents.set(x, Math.min(120, Math.round((start - margin) / width)));
  }
  return code
    .map((line) =>
      line.text && line.left !== undefined
        ? ' '.repeat(indents.get(line.left)) + line.text
        : ''
    )
    .join('\n')
    .trimEnd();
}

function codeLines(lines) {
  const numbered = (line) => /^\d+$/u.test(line.words[0]?.text);
  const numbers = lines.filter(numbered);
  if (numbers.length <= lines.length / 2) {
    return lines.map((line) => ({
      left: line.words[0]?.bbox.x0,
      text: line.text.trim(),
    }));
  }
  // Start below the editor tab. A smudged digit is still inside the
  // gutter if its bounding box ends alongside the other line numbers.
  const right = numbers.reduce(
    (x, line) => Math.max(x, line.words[0].bbox?.x1 ?? 0),
    0
  );
  return lines.slice(lines.findIndex(numbered)).map((line) => {
    const gutter = numbered(line) || line.words[0]?.bbox?.x1 <= right;
    return {
      left: line.words[Number(gutter)]?.bbox.x0,
      text: (gutter ? line.text.replace(/^\s*\S+\s*/u, '') : line.text).trim(),
    };
  });
}

export async function readImage(file, createWorker, trace) {
  const worker = await createWorker('eng');
  try {
    await worker.setParameters({
      preserve_interword_spaces: '1',
      tessedit_pageseg_mode: '6',
    });
    const { data } = await worker.recognize(
      file,
      {},
      { text: true, blocks: true }
    );
    trace?.(data.blocks);
    const text = recognizedSource(data);
    if (!text.trim()) {
      throw new Error('Empty image');
    }
    return text;
  } finally {
    await worker.terminate();
  }
}
