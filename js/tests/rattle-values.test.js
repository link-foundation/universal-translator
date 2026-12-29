import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

it('preserves Rattle async captures and inline const blocks', () => {
  const code = `fn make(value: u8) {
    let base = const { 2 + 3 };
    let future = async move { value + base };
    let result = run(async { future.await });
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'const {',
    'async move {',
    'run(async {',
    'future.await',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes a pinned by-value receiver from a parameter named pin', () => {
  const code = `struct Job(u8);
impl Job {
    fn finish(pin self) {}
    fn new(pin: u8) -> Self { Self(pin) }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['fn finish(pin self)', 'fn new(pin: u8) -> Self']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});
