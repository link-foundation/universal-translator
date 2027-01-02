import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();
function roundTrip(input) {
  const out = translator.translate(input, 'rattle', 'rattle');
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
  return out;
}

it('distinguishes a function-valued field from a method', () => {
  for (const call of [
    '(table.bytes)(value)',
    '(black_box(table).bytes)(value)',
    'table.bytes(value)',
    'black_box(table).bytes(value)',
  ]) {
    assert.ok(
      roundTrip(`fn main() { println!("{}", ${call}); }`).includes(call),
      call
    );
  }
});

it('keeps observable line and column numbers through macro expansion', () => {
  for (const src of [
    '\uFEFF#!/usr/bin/env run "/*\n\nfn main() { assert_eq!(line!(), 3); }\n',
    'fn main() {\n\n        assert_eq!(line!(), 3);\n}\n',
    'macro_rules! here { () => { column!() }; }\n\nfn main() {        assert_eq!(here!(), 31); }\n',
    'macro_rules! line { () => { builtin # line }; }\nfn main() -> u8 {\n\n  line!() as u8\n}\n',
  ]) {
    assert.equal(roundTrip(src), src);
  }
  const literal = 'fn main() {println!("line!()");}';
  assert.notEqual(roundTrip(literal), literal);
  const output = createTranslator({
    rules: { output: [{ find: 'line!', replace: 'column!' }] },
  });
  assert.match(
    output.translate('fn main() { line!(); }', 'rattle', 'rattle'),
    /column!/u
  );
});

it('leaves expression macros in item position outside main', () => {
  const code = roundTrip('fn main() {} format!("{}", 1);');
  assert.match(code, /fn main\(\) \{\s*\}\s*format!\(/u);
});

it('keeps the distinction between trait bounds and proof clauses', () => {
  for (const name of ['spec', 'always']) {
    for (const comma of ['', ',']) {
      const code = roundTrip(
        `trait ${name} {} fn main() { fn f<T>() where T: for<'a> ${name}${comma} {} }`
      );
      assert.ok(code.includes(`for<'a> ${name}${comma}\n`), code);
    }
  }
});

it('ends an unlabelled statement block before a dereference', () => {
  const out = roundTrip(
    '#![dialect(Rust)] fn byte(x: &u8) -> u8 { { check(x); } *x }'
  );
  assert.match(out, /\}\s*;?\s*\*x\s*\}/u);
  const product = roundTrip(
    '#![dialect(Rust)] fn mul(x: u8) -> u8 { ({ x }) * x }'
  );
  assert.match(product, /\(\{\s*x\s*\}\) \* x\s*\}/u);
});

it('keeps the tail values of both branches in a constant block', () => {
  const out = roundTrip(
    'fn test() -> Option<u8> { const { if 1 < 2 { panic!("no") } else { None } } }'
  );
  assert.match(out, /panic!\("no"\)\s*\} else \{\s*None\s*\}/u);
  const unit = roundTrip('fn unit() { const { if true { call(); } } }');
  assert.ok(unit.includes('call();'), unit);
});

it('retains chained comparisons separately from grouped comparisons', () => {
  for (const expr of ['a < b < 3', '(a < b) == true']) {
    const out = roundTrip(`fn test(a: u8, b: u8) -> bool { ${expr} }`);
    assert.ok(out.includes(expr), out);
  }
});

it('keeps unresolved print captures in the original format field', () => {
  const out = roundTrip(
    'fn show(n: u8) { println!("{} {} {missing}", n, Some(n)); }'
  );
  assert.ok(out.includes('"{} {} {missing}", n, Some(n)'), out);
});

it('reads standalone macro fragments as statements while preserving crate items', () => {
  const statement = 'println!("{}", 47);';
  const fragment = translator.translateFragment(statement, 'rattle', 'python');
  assert.equal(fragment, 'print(47)\n');
  assert.equal(
    translator.parseFragment(`${statement}\n${statement}`, 'rattle').kind,
    'statements'
  );
  for (const source of [
    `${statement} fn main() {}`,
    `#[cfg(test)] ${statement}`,
    `crate::${statement}`,
  ]) {
    assert.equal(translator.parseFragment(source, 'rattle').kind, 'program');
  }
});
