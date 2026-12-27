import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

it('preserves integer terms during Python float cancellation', () => {
  // CPython 3.12.3 sums these to 0.0, but the all-float list to 4.0.
  const source = 'print(sum([1e20, 3, 1, -1e20]))\n';
  const written = translator.translate(source, 'python', 'python');
  assert.ok(written.includes(', 3, 1, -'), written);
});

it('preserves list literals across calls while typing homogeneous Rust vectors', () => {
  const source = [
    'def first(values):',
    '    return values[0]',
    'print(first([1, 2]))',
    'print(first([1.0, 2.0, 1, -4, 5e0]))',
    '',
  ].join('\n');
  const meta = translator.toMeta(source, 'python');
  const python = translator.fromMeta(meta, 'python', { from: 'python' });
  assert.ok(python.includes('first([1, 2])'), python);
  assert.ok(python.includes('first([1.0, 2.0, 1, -4, 5.0])'), python);
  const rust = translator.fromMeta(meta, 'rust', { from: 'python' });
  assert.ok(rust.includes('vec![1.0, 2.0, 1.0, -4.0, 5.0]'), rust);
});
