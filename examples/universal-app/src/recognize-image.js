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
  const gutter =
    lines.filter((line) => /^\d+$/u.test(line.words[0]?.text)).length >
    lines.length / 2;
  const code = lines.map((line) => {
    const words = line.words;
    const numbered = gutter && /^\d+$/u.test(words[0]?.text);
    const first = words[Number(numbered)];
    return {
      left: first?.bbox.x0,
      text: (numbered
        ? line.text.replace(/^\s*\d+\s*/u, '')
        : line.text
      ).trim(),
    };
  });
  const widths = lines
    .flatMap((line) =>
      line.words
        .filter((word) => word.text.length >= 3)
        .map((word) => (word.bbox.x1 - word.bbox.x0) / word.text.length)
    )
    .sort((a, b) => a - b);
  const width = widths[Math.floor(widths.length / 2)] || 1;
  const left = Math.min(...code.map((line) => line.left ?? Infinity));
  return code
    .map((line) =>
      line.text && line.left !== undefined
        ? ' '.repeat(Math.min(120, Math.round((line.left - left) / width))) +
          line.text
        : ''
    )
    .join('\n')
    .trimEnd();
}

export async function readImage(file, createWorker) {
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
    const text = recognizedSource(data);
    if (!text.trim()) {
      throw new Error('Empty image');
    }
    return text;
  } finally {
    await worker.terminate();
  }
}
