import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
function stable(code, fragments) {
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const fragment of fragments) {
    assert.ok(out.includes(fragment), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
}

it('follows mutable storage through indexed calls and explicit reborrows', () => {
  stable(
    `impl Lanes {
    fn store(&mut self, lane: usize, x: u8) {
        self.0.as_mut_array()[lane] = x;
        *chunk_at_mut(&mut self.tokens, lane) = x;
    }
    fn dealloc(&self, _: *mut u8, _: Layout) {}
}`,
    [
      'self.0.as_mut_array()[lane] = x;',
      '*chunk_at_mut(&mut self.tokens, lane) = x;',
      'dealloc(&self, _: *mut u8, _: Layout)',
    ]
  );
  for (const body of [
    'fn store(&self) { self.0.as_mut_array()[0] = 0; }',
    'fn store(&self) { *chunk_at_mut(&mut self.tokens, 0) = 0; }',
    'fn store(&mut self) { *chunk_at_mut(&self.tokens, 0) = 0; }',
    'fn store(&self, a: u8, a: u8) {}',
  ]) {
    assert.throws(
      () => translator.toMeta(`impl Lanes { ${body} }`, 'rattle'),
      /mutable receiver|invalid method parameter/u
    );
  }
});

it('retains qualified records, labelled iterations and unit variant guards in methods', () => {
  stable(
    `impl Scene {
    fn add(&mut self, x: u8) {
      let None = self.hit(x) else { return };
      self.draw(x);
    }
    fn walk(&mut self) {
      'places: while self.more() { self.draw(0); }
    }
    fn draw(&mut self, x: u8) {
      self.push(Shape::Ball { x });
    }
  }`,
    ['let None = self.hit(x) else', "'places: while", 'Shape::Ball { x }']
  );
});

it('scopes an ordinary break to a labelled loop expression', () => {
  stable("fn run() { 'steps: loop { if done() { break; } } }", [
    "'steps: loop",
    'break;',
  ]);
  assert.throws(
    () => translator.toMeta("fn run() { 'steps: { break; } }", 'rattle'),
    /enclosing loop/u
  );
});
