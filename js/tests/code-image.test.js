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
