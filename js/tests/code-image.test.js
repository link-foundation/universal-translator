import { expect, it } from 'test-anywhere';
import {
  readImage,
  recognizedSource,
} from '../../examples/universal-app/src/recognize-image.js';

it('removes a numbered gutter and keeps nested source indentation', () => {
  const line = (n, text, x0) => ({
    text: `${n} ${text}\n`,
    words: [
      { text: String(n) },
      { text, bbox: { x0, x1: x0 + text.length * 10 } },
    ],
  });
  const lines = [
    line(1, 'def f():', 50),
    line(2, 'return 9', 90),
    line(3, 'f()', 50),
  ];
  expect(recognizedSource({ blocks: [{ paragraphs: [{ lines }] }] })).toBe(
    'def f():\n    return 9\nf()'
  );
});

it('releases the OCR worker after success or failure', async () => {
  for (const text of ['print(2)', '']) {
    let terminated = false;
    const createWorker = async () => ({
      setParameters: () => {},
      recognize: (file) => ({ data: { text: file } }),
      terminate: () => {
        terminated = true;
      },
    });
    const output = await readImage(text, createWorker).catch(
      (error) => error.message
    );
    expect(output).toBe(text || 'Empty image');
    expect(terminated).toBe(true);
  }
});

it('skips an editor tab and keeps nearby glyphs in the same column', () => {
  const line = (number, source, x0) => ({
    text: `${number} ${source}`,
    words: [
      { text: number, bbox: { x0: 0, x1: 20 } },
      { text: source, bbox: { x0, x1: x0 + source.length * 25 } },
    ],
  });
  const lines = [
    line('●', 'editor.py', 40),
    line('1', 'def f():', 185),
    line('2', 'a = 1', 292),
    line('B', 'b = 2', 300),
    line('4', 'f()', 185),
  ];
  expect(recognizedSource({ blocks: [{ paragraphs: [{ lines }] }] })).toBe(
    'def f():\n    a = 1\n    b = 2\nf()'
  );
});
