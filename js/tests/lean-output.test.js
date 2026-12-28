import { expect, it } from 'test-anywhere';
import { createTranslator } from '../src/index.js';

it('keeps subtraction signed in Lean output and interpolation', () => {
  const translator = createTranslator();
  const source = 'console.log(0 - 190);\nconsole.log(`value ${0 - 1}`);\n';
  const lean = translator.translate(source, 'javascript', 'lean');
  expect(lean).toContain('IO.println (0 - 190 : Int)');
  expect(lean).toContain('s!"value {(0 - 1 : Int)}"');
  expect(translator.translate(lean, 'lean', 'javascript')).toBe(source);
});

it('reads quoted Lean arguments inside interpolation fields', () => {
  const lean =
    'def main : IO Unit := do\n  let text : String := "digits"\n  IO.println s!"{text}{(String.length "012{345")}"\n';
  const restored = createTranslator().translate(lean, 'lean', 'javascript');
  expect(restored).toContain('${text}${ut_scalar_length("012{345")}');
});
