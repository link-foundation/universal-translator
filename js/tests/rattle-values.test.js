import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { checkEquivalence, createTranslator } from '../src/index.js';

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

it('keeps a native Rattle loop counter in its original scope', () => {
  const code = `struct Step(u8);
fn main() {
    let mut rounds: u8 = 0;
    while rounds < 5 {
        tick(Step(rounds));
        rounds += 1;
    }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let mut rounds: u8 = 0;',
    'while rounds < 5',
    'tick(Step(rounds))',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('does not insert a widened local copy ahead of native Rattle parameter writes', () => {
  const code = `struct Step(u8);
fn count(mut n: u8) -> u8 {
    let step = Step(n);
    n -= 1;
    n
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'fn count(mut n: u8) -> u8',
    'let step = Step(n);',
    'n -= 1;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle visibility paths in fields and signatures', () => {
  const code = `mod outer {
    pub struct Data {
        pub(in crate::outer) index: u8,
    }
    pub(super) struct Pair(pub(crate) u8, pub (u8, u8));
    impl Data {
        pub(in super::outer) fn read(&self) -> u8 { self.index }
    }
    pub(self) fn own() -> u8 { 7 }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'pub(in crate::outer) index: u8',
    'pub(super) struct Pair(pub(crate) u8, pub (u8, u8));',
    'pub(in super::outer) fn read',
    'pub(self) fn own()',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves arguments on associated type projections', () => {
  const code = `trait Exhibit { type Piece<C>; }
struct Museum;
impl Exhibit for Museum { type Piece<C> = C; }
fn main() {
    let item: <Museum as Exhibit>::Piece<Option<u8>> = Some(7);
    assert!(item == Some(7));
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let item: <Museum as Exhibit>::Piece<Option<u8>>',
    'type Piece<C> = C;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps method calls on struct literals in constants and method results', () => {
  const code = `struct Tile { edge: usize }
impl Tile {
    const fn area(&self) -> usize { self.edge * self.edge }
    fn unit() -> usize { Tile { edge: 1 }.area() }
}
const SIZE: usize = Tile { edge: 3 }.area();`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['Tile { edge: 1 }.area()', 'Tile { edge: 3 }.area()']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('recognizes a standalone restricted routine', () => {
  const code = `pub(crate) fn unit() -> u8 { 1 }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['pub(crate) fn unit() -> u8']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains restricted module declarations and re-exports', () => {
  const code = `pub(crate) mod storage;
pub(in crate) use storage::{Value, Item as Named};
mod exports {
    pub(super) use crate::storage::Item;
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'pub(crate) mod storage;',
    'pub(in crate) use storage::{Value, Item as Named};',
    'pub(super) use crate::storage::Item;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves empty macro arguments after an intervening comment', () => {
  const code = `macro_rules! check { () => { fn value() -> u8 { 3 } }; }
fn main() {
    check! /* It writes an item. */
    ();
    assert!(value() == 3);
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['check!();', '/* It writes an item. */']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads portable Rattle subscripts back into JavaScript', () => {
  const source = 'const data = [2, 3]; const i = 1; console.log(data[i]);';
  const out = translator.translate(source, 'javascript', 'rattle');
  assert.ok(out.includes('data[i as usize]'), out);
  const back = translator.translate(out, 'rattle', 'javascript');
  assert.ok(back.includes('console.log(data[i])'), back);
});

it('indexes fields after a Rattle subscript in both reads and stores', () => {
  const code =
    'struct Page { slice: Box<[u8]> }\nfn fill(pages: &mut [Page], p: usize) {\n    pages[p].slice[next()] = pages[0].slice[p];\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('pages[p].slice[next()] = pages[0].slice[p]'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps turbofish type arguments on Rattle struct and enum constructors', () => {
  const code =
    'struct Baton<T> { lap: T }\nenum Trail<U> { End(U), Step { distance: U } }\nfn main() {\n    let first = Baton::<u8> { lap: 1 };\n    let last = Trail::<u8>::End(7);\n    let next = Trail::<u8>::Step { distance: 4 };\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('Baton::<u8> { lap: 1 }'), out);
  assert.ok(out.includes('Trail::<u8>::End(7)'), out);
  assert.ok(out.includes('Trail::<u8>::Step { distance: 4 }'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads Rattle iterator and match method bodies as structural blocks', () => {
  const code =
    'enum Choice { No, Some(u8) }\nimpl Choice {\n    fn score(&self, data: &[u8]) -> u8 {\n        let mut total = 0;\n        for &item in data {\n            total += item;\n        }\n        match self {\n            Choice::No => total,\n            Choice::Some(n) => *n,\n        }\n    }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('for &item in data {'), out);
  assert.ok(out.includes('match self {'), out);
  assert.ok(out.includes('Choice::Some(n) => *n'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains Rattle byte slices, raw byte text and all octet values', () => {
  const code =
    'fn test() {\n    let bytes = b"m\\x00\\xff";\n    let last = b\'\\xff\';\n    let raw = br#"a\\b"#;\n    assert!(bytes.starts_with(b"m"));\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('b"m\\x00\\xff"'), out);
  assert.ok(out.includes("b'\\xff'"), out);
  assert.ok(out.includes('b"a\\\\b"'), out);
  assert.ok(out.includes('starts_with(b"m")'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('rejects non-ASCII and multi-byte Rattle byte literals', () => {
  for (const literal of ['b"é"', "b'ab'", 'br#"é"#', 'b"\\u{41}"', 'b"\\x0"']) {
    assert.throws(() =>
      translator.translate(
        `fn test() { let x = ${literal}; }`,
        'rattle',
        'rattle'
      )
    );
  }
});

it('round trips character and text patterns in Rattle matches', () => {
  const code =
    'fn check(text: &str, ch: char) -> bool {\n    matches!(text, "a" | "b") && matches!(ch, \'a\' | \'\\n\')\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('matches!(text, "a" | "b")'), out);
  assert.ok(out.includes("matches!(ch, '\\u{61}' | '\\u{a}')"), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps subscripts on Rattle slices, array literals and repeat expressions', () => {
  const code =
    'fn first(values: &[u8]) -> u8 {\n    let x = values[1..3][0];\n    let y = [x, values[0]][1];\n    [y; 2][0]\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('values[1..3][0]'), out);
  assert.ok(out.includes('[x, values[0]][1]'), out);
  assert.ok(out.includes('[y; 2][0]'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('detects Rattle byte literals without a macro or a declaration attribute', () => {
  const code = "fn byte() -> u8 {\n    b'A'\n}";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes("b'A'"), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains Rattle assignment expressions inside tuples and match arms', () => {
  const code =
    'fn adjust(values: &mut [u8], state: Option<&mut u8>) {\n    let ((), next) = (values[0] += 1, values[0]);\n    match state {\n        Some(found) => *found = next,\n        None => values[1] += next,\n    }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('(values[0] += 1, values[0])'), out);
  assert.ok(out.includes('Some(found) => *found = next'), out);
  assert.ok(out.includes('None => values[1] += next'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps destructuring closure assignments and native indexed stores intact', () => {
  const code =
    'fn adjust() {\n    let (mut first, mut count) = (1, 2);\n    let assign = move || (first, count) = (count, first);\n    let (mut values, mut index) = ([1, 2], 0);\n    values[index] += { index = 1; 5 };\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('(first, count) = (count, first)'), out);
  assert.ok(out.includes('values[index] += {'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle labelled blocks, loop targets and break values', () => {
  const code =
    "fn choose(leaves: bool) -> u8 {\n    let mut value = 'found: {\n        if leaves { break 'found 2u8; }\n        7u8\n    };\n    'outer: loop {\n        value += 1;\n        if value > 8 { break 'outer; }\n        continue 'outer;\n    }\n    value\n}";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes("'found: {"), out);
  assert.ok(out.includes("break 'found 2u8;"), out);
  assert.ok(out.includes("'outer: loop {"), out);
  assert.ok(out.includes("break 'outer;"), out);
  assert.ok(out.includes("continue 'outer;"), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains multi-statement closures in Rattle methods', () => {
  const code =
    'struct Store { items: Vec<u8> }\nimpl Store {\n    fn append(&mut self) {\n        let mut add = |value| {\n            self.items.push(value);\n            println!("{value}");\n        };\n        add(1);\n        add(2);\n    }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('let mut add = |value| {'), out);
  assert.ok(out.includes('self.items.push(value);'), out);
  assert.ok(out.includes('println!("{value}");'), out);
  assert.ok(out.includes('add(2);'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps a qualified standard library exit status without an import', () => {
  const code =
    'fn main() -> std::process::ExitCode {\n    std::process::ExitCode::from(3u8)\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('fn main() -> std::process::ExitCode {'), out);
  assert.ok(out.includes('std::process::ExitCode::from(3u8)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle tuple targets that refer to dereferences, fields and indexed places', () => {
  const code =
    'fn write(pair: &mut (u8, u8), other: &mut u8, row: &mut [u8]) {\n    (*other, pair.0) = (3, 4);\n    (pair.1, row[0]) = (5, 6);\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('(*other, pair.0) = (3, 4);'), out);
  assert.ok(out.includes('(pair.1, row[0]) = (5, 6);'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains NUL-terminated C strings, Unicode and arbitrary escaped bytes in Rattle', () => {
  const code =
    'fn run() {\n    let normal = c"é\\u{20ac}\\xff";\n    let raw = cr#"x\\n"#;\n    let text = c"ok";\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('c"\\xc3\\xa9\\xe2\\x82\\xac\\xff"'), out);
  assert.ok(out.includes('c"x\\\\n"'), out);
  assert.ok(out.includes('c"ok"'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('rejects embedded NUL bytes in Rattle C strings', () => {
  for (const value of ['\\0', '\\x00', '\\u{0}']) {
    assert.throws(
      () =>
        translator.translate(
          `fn run() { let v = c"${value}"; }`,
          'rattle',
          'rattle'
        ),
      /NUL in Rattle C string/u
    );
  }
});

it('keeps configuration on record fields, tuple slots and variants', () => {
  const code =
    'pub struct Row { #[cfg(any())] pub missing: Unknown, id: u8 }\nstruct Pair(#[cfg(unix)] pub u8, u32);\nenum Entry { #[cfg(feature = "enabled")] A, B(#[cfg(any())] usize), C { #[allow(dead_code)] x: u8 } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#[cfg(any())] pub missing: Unknown'), out);
  assert.ok(out.includes('#[cfg(unix)] pub u8'), out);
  assert.ok(out.includes('#[cfg(feature = "enabled")] A'), out);
  assert.ok(out.includes('B(#[cfg(any())] usize)'), out);
  assert.ok(out.includes('#[allow(dead_code)] x: u8'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps attributes attached to generic parameters', () => {
  const code =
    'pub struct Pair<#[cfg(windows)] A, B>(#[cfg(windows)] pub A, pub B);\ntrait Model<#[allow(unused)] T> { fn read<#[cfg(unix)] const N: usize>(&self); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('<#[cfg(windows)] A, B>'), out);
  assert.ok(out.includes('<#[allow(unused)] T>'), out);
  assert.ok(out.includes('<#[cfg(unix)] const N: usize>'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves nested crate configuration and native cfg predicates', () => {
  const code =
    '#![cfg_attr(not(feature = "std"), no_std)]\npub const NAMED: bool = cfg!(feature = "loud");\npub const ENABLED: bool = cfg!(all(debug_assertions, not(test)));\nmod sides { #![cfg(not(windows))] pub const N: u8 = 3; }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#![cfg_attr(not(feature = "std"), no_std)]'), out);
  assert.ok(out.includes('cfg!(feature = "loud")'), out);
  assert.ok(out.includes('cfg!(all(debug_assertions, not(test)))'), out);
  assert.ok(out.includes('#![cfg(not(windows))]'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps conditional routines with the same name in declaration order', () => {
  const code =
    '#[cfg(debug_assertions)] pub fn mode() -> u8 { 1 }\n#[cfg(not(debug_assertions))] pub fn mode() -> u8 { 0 }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#[cfg(debug_assertions)] pub fn mode()'), out);
  assert.ok(out.includes('#[cfg(not(debug_assertions))] pub fn mode()'), out);
  assert.ok(out.includes('\n    1\n}'), out);
  assert.ok(out.includes('\n    0\n}'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('attaches comments to external modules declared after another item', () => {
  const code =
    'pub struct Sample;\n// Optional module\npub mod optional;\npub type Data = u8;';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('// Optional module\npub mod optional;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves enum discriminants as editable expressions', () => {
  const code =
    '#[repr(i16)] enum Choice { Off = -2, Half = 2 + 3, High(u8) = 9, Other { x: i32 } = 10 }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('Off = -2'), out);
  assert.ok(out.includes('Half = 2 + 3'), out);
  assert.ok(out.includes('High(u8) = 9'), out);
  assert.ok(out.includes('Other { x: i32 } = 10'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves inferred cast targets in functions and associated methods', () => {
  const code =
    'enum Level { Low = 3, High = 9 }\nimpl Level { fn narrow(self) -> u8 { self as _ } }\npub fn level() -> u16 { Level::High as _ }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('self as _'), out);
  assert.ok(out.includes('Level::High as _'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps fallible method statements and nested constructors', () => {
  const code =
    "struct Wrap(u8); impl Wrap { fn show(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result { Display::fmt(self.0, out)?; <u8 as Debug>::fmt(self.0, out) } } struct Inner { value: u8 } struct Outer(Inner); impl Outer { fn new(value: u8) -> Self { Outer(Inner { value }) } }";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('Display::fmt(self.0, out)?;'), out);
  assert.ok(out.includes('Outer(Inner'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('uses gen as an ordinary Rattle routine name', () => {
  const code = 'pub fn gen(seed: u8) -> u8 { seed / 2 }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('fn gen('), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains raw identifiers in Rattle methods and local bindings', () => {
  const code =
    'struct Age(u8); impl Age { fn r#gen(&self) -> u8 { self.0 } } fn main() { let r#gen = Age(3).r#gen(); assert_eq!(r#gen, 3); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('fn r#gen('), out);
  assert.ok(out.includes('let r#gen'), out);
  assert.ok(out.includes('.r#gen()'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps punctuation and adjacent tokens in expression macro calls', () => {
  const code =
    'macro_rules! pick { ($($v:tt)*) => { 7 }; } fn main() { let a = pick![~ < -]; let b = pick!(#[cfg(all())] r#gen word); assert_eq!(a,b); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('pick![~ < -]'), out);
  assert.ok(out.includes('pick!(#[cfg(all())] r#gen word)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('emits named width arguments on native Rattle format calls', () => {
  const code =
    'fn main() { let s = format!("{:width$}", 1, width = 3); assert_eq!(s, "  1"); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('format!("{:width$}", 1, width = 3)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves namespaced inner attributes', () => {
  const code = '#![formatter::skip::macros(pair)]\nfn main() {}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#![formatter::skip::macros(pair)]'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps projections inside generic result types and explicit call arguments', () => {
  const code =
    'fn gather<P: Crop>() -> Option<<P as Crop>::Seed> { collect::<Option<<P as Crop>::Seed>>() }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('Option<<P as Crop>::Seed>'), out);
  assert.ok(out.includes('collect::<Option<<P as Crop>::Seed>>()'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains constant calls with array and text arguments in Rattle array lengths', () => {
  const code =
    'struct Sides([u8; count(&[SQUARE, SQUARE])]); struct Bytes([u8; len("xy")]);';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('[u8; count(&[SQUARE, SQUARE])]'), out);
  assert.ok(out.includes('[u8; len("xy")]'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads byte and NUL-terminated literals in Rattle constant expressions', () => {
  const code =
    'const LABEL: &CStr = c"é"; const HEAD: u8 = b\'X\'; static TEXT: &[u8] = br#"a\\b"#;';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('c"\\xc3\\xa9"'), out);
  assert.ok(out.includes("b'X'"), out);
  assert.ok(out.includes('b"a\\\\b"'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps tool and cfg attributes on local bindings and match arms', () => {
  const code =
    'fn main() {\n    #[formatter::skip]\n    let point = 2;\n    match point { #[cfg(unix)] 2 => {} _ => unreachable!(), }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#[formatter::skip]'), out);
  assert.ok(out.includes('#[cfg(unix)] 2 =>'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves conditional parameters, arguments and array elements in Rattle', () => {
  const code =
    'fn width(#[cfg(windows)] unused: bool, n: u8) -> u8 { n }\nfn main() { let n = width(#[cfg(windows)] true, 1); let list = [n, #[cfg(unix)] 2]; }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#[cfg(windows)] unused: bool'), out);
  assert.ok(out.includes('#[cfg(windows)] true'), out);
  assert.ok(out.includes('#[cfg(unix)] 2'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves key-value cfg predicates inside Rattle functions', () => {
  const code = 'fn main() { let loud = cfg!(feature = "loud"); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('cfg!(feature = "loud")'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves values of conditionally included Rattle tail blocks', () => {
  const code =
    'fn width() -> u8 {\n    #[cfg(unix)] { 1 }\n    #[cfg(windows)] { 2 }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('1\n    }\n    #[cfg(windows)]'), out);
  assert.ok(out.includes('2\n    }\n}'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes runtime fields and shadowed macros from Rattle syntax', () => {
  const code =
    'struct State { ghost: bool, requires: u8 } macro_rules! matches { () => { 40 }; } fn get(s: State) -> u8 { if s.ghost { matches!() } else { s.requires } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('ghost: bool'), out);
  assert.ok(out.includes('matches!()'), out);
  assert.ok(out.includes('s.requires'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves scoped block operands in module closures', () => {
  const code =
    'mod scale { pub fn run(requires: u8) -> u8 { let scale = |ghost: u8| requires * { ghost }; scale(3) } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('requires *'), out);
  assert.ok(out.includes('ghost: u8'), out);
  assert.ok(out.includes('scale(3)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps custom grammar inside qualified Rattle macro invocations', () => {
  const code =
    'fn main() { let x = shelf::inner::need!(requires ghost as u8); assert_eq!(x, 8); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('shelf::inner::need!(requires ghost as u8)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains attributed and renamed external crate imports', () => {
  const code =
    '#[macro_use(count)] extern crate shelf as library; mod local { pub extern crate self as local_lib; } fn main() { count!(a b); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#[macro_use(count)]'), out);
  assert.ok(out.includes('extern crate shelf as library;'), out);
  assert.ok(out.includes('pub extern crate self as local_lib;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves textual macro scope across functions and external modules', () => {
  const code =
    '#[macro_use(count)] extern crate shelf; mod parts; fn main() { assert!(matches!(1, 1)); } macro_rules! matches { () => { 40 }; } fn check() -> u8 { matches!() }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('extern crate shelf;\nmod parts;'), out);
  assert.ok(out.includes('}\nmacro_rules! matches'), out);
  assert.ok(out.includes('}\nfn check()'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps generic functions, constants, types and implementations in local scope', () => {
  const code =
    'fn main() { const N: usize = 3; #[derive(Debug)] struct Tag(u8); impl Tag { fn get(&self) -> u8 { self.0 } } fn id<T>(x: T) -> T { x } mod local { pub fn get() -> u8 { 3 } } let value = id(Tag(3)); assert_eq!(value.get(), local::get()); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('const N: usize = 3;'), out);
  assert.ok(out.includes('#[derive(Debug)]'), out);
  assert.ok(out.includes('struct Tag(u8);'), out);
  assert.ok(out.includes('impl Tag'), out);
  assert.ok(out.includes('fn id<T>(x: T) -> T'), out);
  assert.ok(out.includes('mod local'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains an explicit empty type argument list on a generic method', () => {
  const code = 'fn check() { let value = Some(1).map::<>(|it| it + 1); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('.map::<>('), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps references on individual Rattle iteration bindings', () => {
  const code =
    'fn visit(entries: [(&u8, &u8); 2]) { for (&key, &value) in entries { assert!(key != value); } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('for (&key, &value) in entries'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps macro rules local to a Rattle function', () => {
  const code =
    'fn check() { macro_rules! next { ($value:expr) => { $value + 1 }; } let result = next!(4); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('macro_rules! next'), out);
  assert.ok(out.includes('($value:expr)'), out);
  assert.ok(out.includes('next!(4)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains impls in anonymous constant blocks and typed enum initializers', () => {
  const code =
    'struct Book;\nconst _: () = { impl Book { pub fn pages(&self) -> u8 { 3 } } };\nenum Size { Large = { let n: u8 = 3; n as isize }, }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('const _: () = {'), out);
  assert.ok(out.includes('impl Book {'), out);
  assert.ok(out.includes('pub fn pages'), out);
  assert.ok(out.includes('Large = {'), out);
  assert.ok(out.includes('let n: u8 = 3;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains trait upcasts in array lengths and generic constants', () => {
  const code =
    'const PAIR: [u8; { let _: &dyn Base = &A(1) as &dyn Both; 2 }] = [1, 2];\nfn check() { let n = given::<{ let _: &dyn Base = &A(1) as &dyn Both; 5 }>(); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('[u8; {'), out);
  assert.ok(out.includes('let _: &dyn Base ='), out);
  assert.ok(out.includes('given::<{'), out);
  assert.ok(out.includes('5 }>'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('normalizes trailing captures after calls without moving an early capture', () => {
  const code =
    'fn main() { let five = given::<5>(); println!("{} {five}", data.len()); println!("{five} {}", data.len()); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('"{} {}", data.len(), five'), out);
  assert.ok(out.includes('"{five} {}", data.len(), five = five'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps qualified method calls through trait objects', () => {
  const code =
    'impl dyn Thing { fn cast<T>(&self) -> Option<&T> { <dyn Any>::downcast_ref(self.as_any()) } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('<dyn Any>::downcast_ref(self.as_any())'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps item scopes separate in array initializer blocks', () => {
  const code =
    'const PAIR: [u8; 2] = [{ const N: u8 = 3; N }, { const N: u8 = 4; N }];';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('const N: u8 = 3;'), out);
  assert.ok(out.includes('const N: u8 = 4;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps universe parameters, level bounds and logic predicates', () => {
  const code =
    'trait Slot<level l> logic l { fn take<level m>(&self) -> u8 logic m; } fn check<level l>(x: i64) -> i64 where l >= 1, logic l ensures { result ≡ x } { x }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('level l'), out);
  assert.ok(out.includes('level m'), out);
  assert.ok(out.includes('logic m'), out);
  assert.ok(out.includes('l >= 1'), out);
  assert.ok(out.includes('logic l'), out);
  assert.ok(out.includes('result ≡ x'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads tuple and variant bindings inside Rattle methods', () => {
  const code =
    'struct Pair(u8, u8); impl Pair { fn first(self) -> u8 { let Pair(a, b) = self; let (x, _) = (a, b); x } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('Pair(a, b)'), out);
  assert.ok(out.includes('(x, _)'), out);
  assert.ok(out.includes('(a, b)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains trait ghost defaults independently from their proposition types', () => {
  const code =
    'trait Clone { ghost exact: { Type 0 } = { None }; ghost ok: { Self → Type 0 } = { λ _. ⊤ }; }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('exact: { Type 0 } = { None };'), out);
  assert.ok(out.includes('ok: { Self → Type 0 } = { λ _. ⊤ };'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('tracks ghost names separately from runtime methods', () => {
  const code =
    'impl Hash for Item { ghost hash = { specs.hash.text }; fn hash(&self) -> u8 { 7 } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('ghost hash = { specs.hash.text };'), out);
  assert.ok(out.includes('fn hash(&self)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves compiler supplied method and intrinsic declarations', () => {
  const code =
    '#[intrinsic = "size_of"] pub fn size_of<T>() -> usize; unsafe impl Drop for Unit { const fn drop(&mut self); fn finish(self) spec defaults { tt }; }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('size_of<T>() -> usize;'), out);
  assert.ok(out.includes('const fn drop(&mut self);'), out);
  assert.ok(out.includes('spec defaults { tt };'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps final method and safe function modifiers in their declared order', () => {
  const code =
    'trait Copy { #[inline] final fn copy(self) -> Self { self } } pub safe fn alloc(size: usize) -> usize;';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#[inline] final fn copy(self) -> Self'), out);
  assert.ok(out.includes('pub safe fn alloc(size: usize) -> usize;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('does not wrap native text constructors again on readback', () => {
  const code =
    "pub fn quoted(text: &str) -> String { let mut quoted = String::from('\"'); quoted.push_str(text); quoted.push('\"'); quoted }";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('String::from('), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps documentation on re-exports after modules', () => {
  const code = 'pub mod vec;\n/// For collections.\npub use vec::gap::Gap;';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('/// For collections.\npub use vec::gap::Gap;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('attaches scoped import comments exactly once', () => {
  const code =
    '// License\nuse shelf::prelude::*;\nmacro_rules! opened { () => {} }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('// License\nuse shelf::prelude::*;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps multiline proof boundaries stable before a return', () => {
  const code =
    'fn identity(x: i64) -> i64 {\n    let y = x;\n    prove! {\n        y ≡ x\n        × x ≡ x\n    };\n    prove! { x ≡ y };\n    y\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(
    out.includes('prove! {\n        y ≡ x\n        × x ≡ x\n    };'),
    out
  );
  assert.ok(out.includes('prove! { x ≡ y };'), out);
  assert.ok(out.includes('\n    y\n}'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains the never type on Rattle declarations, aliases and callbacks', () => {
  const code =
    '#[intrinsic] pub fn heap_overflow() -> !;\ntype Abort = fn() -> !;\ntype Never = !;';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('pub fn heap_overflow() -> !;'), out);
  assert.ok(out.includes('fn() -> !'), out);
  assert.ok(out.includes('type Never = !;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains constructors in branches and unsafe field expressions', () => {
  const code =
    'impl Bucket {\n  fn from_parts(data: usize, table: usize) -> Self {\n    Self { data: unsafe { retype(data) }, table }\n  }\n  fn checked(slots: Slots) -> Bucket {\n    if slots.capacity() == 0 { abort(); }\n    Bucket { slots }\n  }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('data: unsafe {'), out);
  assert.ok(out.includes('retype(data)'), out);
  assert.ok(out.includes('if slots.capacity() == 0 {'), out);
  assert.ok(out.includes('Bucket { slots }'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('parses matches, typed closures and raw reference expressions inside methods', () => {
  const code =
    'impl Set {\n    fn ready(&self) -> bool { matches!(self.value, Some(x) if x > 0) }\n    fn find(&self) -> bool { self.items.any(&|x: &u8| *x > 0) }\n    fn slot(&mut self) -> *mut u8 { &raw mut self.byte }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('matches!(self.value, Some(x) if x > 0)'), out);
  assert.ok(out.includes('|x: &u8|'), out);
  assert.ok(out.includes('&raw mut self.byte'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads associated paths after explicit trait and generic arguments in methods', () => {
  const code =
    'impl<T> Bucket<T> {\n    fn clone(&self) -> Bucket<T> { Bucket::<T>::from(self.as_ref()) }\n    fn draw(&self) { <T as Draw>::draw(&self.0); }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('Bucket::<T>::from(self.as_ref())'), out);
  assert.ok(out.includes('<T as Draw>::draw(&self.0)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('leaves the block after an uppercase condition operand with its branch', () => {
  const code =
    'fn state(seen: u8, item: u8) -> u8 {\n    let next = if seen == NEW { RUNNING } else { AWAITED };\n    if valid(Entry { item }) && next != NEW { return next; }\n    AWAITED\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('if seen == NEW {'), out);
  assert.ok(out.includes('valid(Entry { item })'), out);
  assert.ok(out.includes('next != NEW {'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves early returns and jumps in native match arms', () => {
  const code =
    "fn start_sum(input: Option<i32>) -> Option<Option<i32>> {\n match input { Some(start) => return Some(Some(start)), None => return None, }\n}\nfn stop(input: bool) {\n 'outer: loop { match input { true => break 'outer, false => return, } }\n}";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('return Some(Some(start))'), out);
  assert.ok(out.includes('return None'), out);
  assert.ok(out.includes("break 'outer"), out);
  assert.ok(out.includes('false => return'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps named and nested AnTT contracts on Rattle closures', () => {
  const code =
    'fn extend(elements: Vec<u32>) {\n    replace(move |values: Vec<u32>| -> Vec<u32>\n        requires { values ≡ elements }\n        ensures grows { (result ≡ values ++ elements) ⊎ (result ≡ values) }\n        ensures* { (x : {Type 0}) → x ≡ x }\n        { with_copies(values, elements) });\n    inspect(|flag| ensures(flag));\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('requires { values ≡ elements }'), out);
  assert.ok(
    out.includes(
      'ensures grows { (result ≡ values ++ elements) ⊎ (result ≡ values) }'
    ),
    out
  );
  assert.ok(out.includes('ensures* { (x : {Type 0}) → x ≡ x }'), out);
  assert.ok(out.includes('ensures(flag)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves unsafe tail writes through raw pointers in Rattle methods', () => {
  const code =
    'impl<T> Vec<T> {\n unsafe fn set_len(&mut self, len: usize) {\n    let header = self as *mut Vec<T> as *mut Header<T>;\n    unsafe { (*header).len = len };\n }\n}\nimpl Drop for Guard {\n fn drop(&mut self) { let borrow = self.borrow; unsafe { *borrow = *borrow - 1 }; }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('unsafe {'), out);
  assert.ok(out.includes('(*header).len = len'), out);
  assert.ok(out.includes('*borrow = *borrow - 1'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves borrowed record initializers in Rattle constants and method results', () => {
  const code =
    'const PARTS: &Parts = &Parts { reciprocals: [1.5, 1.25] };\nimpl Message {\n fn default() -> &\'static Message { &Message { kind: ErrorKind::WriteZero, text: "empty" } }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('&Parts {'), out);
  assert.ok(out.includes('[1.5, 1.25]'), out);
  assert.ok(out.includes('&Message {'), out);
  assert.ok(out.includes('ErrorKind::WriteZero'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('respects borrowed places and bare returns in Rattle methods', () => {
  const code =
    'impl Counter { fn advance(&mut self, n: usize) { if n == 0 { return; } let position = &mut self.pos; *position += n; } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('return;'), out);
  assert.ok(out.includes('&mut self.pos'), out);
  assert.ok(out.includes('*position += n;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps typed ghost members in Rattle implementations', () => {
  const code =
    'impl<T: Integer> Model for NonZero<T> {\n  ghost Value = { T };\n  ghost given: { T-Inner → T } = { T-Integer.number };\n  ghost allows: { specs.fs.Ends → Type l };\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('ghost Value = { T };'), out);
  assert.ok(
    out.includes('ghost given: { T-Inner → T } = { T-Integer.number };'),
    out
  );
  assert.ok(out.includes('ghost allows: { specs.fs.Ends → Type l };'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps thread-local static declarations without fabricating an initializer', () => {
  const code =
    '#[thread_local] static TOP: Top; #[thread_local(uses(heap::ENDING))] static LATE: ThreadLocal<Late>;';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('#[thread_local] static TOP: Top;'), out);
  assert.ok(out.includes('static LATE: ThreadLocal<Late>;'), out);
  assert.throws(
    () => translator.toMeta('const N: usize;', 'rattle'),
    /expected =/u
  );
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains local record initializers followed by a returned record', () => {
  const code =
    'impl List { fn new() -> List { let ends = Links { previous: ptr::null_mut(), next: ptr::null_mut() }; List { ends, len: 0, nodes: Blocks::new() } } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('let ends = Links {'), out);
  assert.ok(out.includes('previous: ptr::null_mut()'), out);
  assert.ok(out.includes('nodes: Blocks::new()'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps labelled while loops and jump destinations', () => {
  const code =
    "fn scan(mut n: usize) { 'stride: while n > 0 { n -= 1; if n == 3 { continue 'stride; } if n == 1 { break 'stride; } } }";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes("'stride: while n > 0 {"), out);
  assert.ok(out.includes("continue 'stride;"), out);
  assert.ok(out.includes("break 'stride;"), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('attaches leading crate documentation once before a macro-scoped external module', () => {
  const code =
    '// License\n//! Documented.\nmod gen;\nmacro_rules! gen { () => {} }\nfn main() { gen!(); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(
    out.includes('// License\n//! Documented.\nmod gen;\nmacro_rules! gen'),
    out
  );
  assert.ok(out.includes('gen!();'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains half-open and inclusive match ranges with byte, character and path bounds', () => {
  const code =
    "fn class(c: char) -> usize {\n match c { 'a'..='z' | 'A'..='Z' => 1, _ => 0 }\n}\nfn byte(c: u8) -> usize {\n match c { b'\\t' | b' '..=b'~' | b'&' => 2, _ => 0 }\n}\nfn group(n: usize) -> usize {\n match n { ..=1 => 1, 2..4 => 2, hole @ LOW..=HIGH => hole, 100.. => 4, _ => 0 }\n}";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes("'\\u{61}'..='\\u{7a}' | '\\u{41}'..='\\u{5a}'"), out);
  assert.ok(out.includes("b'\\x09' | b' '..=b'~' | b'&'"), out);
  assert.ok(out.includes('..=1 => 1'), out);
  assert.ok(out.includes('2..4 => 2'), out);
  assert.ok(out.includes('hole @ LOW..=HIGH => hole'), out);
  assert.ok(out.includes('100.. => 4'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves restricted visibility separately for runtime and ghost fields', () => {
  const code =
    'pub(crate) struct Map { pub(super) ghost: u8, pub(super) ghost is_tree: { IsTree ghost }, pub(crate) ghost valid: { Bound ghost }, }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('pub(super) ghost: u8,'), out);
  assert.ok(out.includes('pub(super) ghost is_tree: { IsTree ghost },'), out);
  assert.ok(out.includes('pub(crate) ghost valid: { Bound ghost },'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps main before later routines so compiler diagnostics stay in source order', () => {
  const code =
    'fn first() requires { True } {} fn main() { first(); } fn last() {}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('fn first()'), out);
  assert.ok(out.includes('fn main()'), out);
  assert.ok(out.includes('fn last()'), out);
  assert.ok(
    out.indexOf('fn first') < out.indexOf('fn main') &&
      out.indexOf('fn main') < out.indexOf('fn last'),
    out
  );
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps mixed modules, routines and documented items in source order', () => {
  const translate = (s) => translator.translate(s, 'rattle', 'rattle');
  const source =
    'pub(crate) mod steps;\nmod plain;\nfn main() {}\n/// Later\nstruct Later;';
  const out = translate(source);
  assert.match(
    out,
    /mod steps;\s+mod plain;\s+fn main\(\)[^]*\/\/\/ Later\nstruct Later;/u
  );
  assert.equal(translate(out), out);
  for (const code of [
    '// License\n//! No code.\n',
    '// License only\n',
    'struct Row;\n// End of file\n',
    'mod a;\n/// Public.\npub mod b;\nmod c;\n',
  ]) {
    assert.equal(translate(code), code);
  }
});

it('reads record arguments and native token trees inside methods', () => {
  const code =
    'struct T; impl T { fn put(&self, n: u8) { emit(self, Row { n }); self.put_ref(&Row { n }); self.sink(bytes!(n: 8)); self.sink(horner!(n; 1, 2)); } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('emit(self, Row { n })'), out);
  assert.ok(out.includes('self.put_ref(&Row { n })'), out);
  assert.ok(out.includes('bytes!(n: 8)'), out);
  assert.ok(out.includes('horner!(n; 1, 2)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves fallible entry point types and propagates IO errors', () => {
  const code =
    'use std::io; fn main() -> io::Result<()> { write_file()?; Ok(()) }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('fn main() -> io::Result<()>'), out);
  assert.ok(out.includes('write_file()?;'), out);
  assert.ok(out.includes('Ok(())'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps unit values in fallible main without requiring any attributes', () => {
  const code = 'fn main() -> Result<(), Error> { Ok(()) }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('fn main() -> Result<(), Error>'), out);
  assert.ok(out.includes('Ok(())'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains native procedure pointer types without wrapping them in closures', () => {
  const code =
    '#![dialect(Rust)]\nfn pages_held(size: usize, trim: fn()) -> usize { trim(); size }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(
    out.includes('fn pages_held(size: usize, trim: fn()) -> usize'),
    out
  );
  assert.ok(out.includes('trim();'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps simultaneous stores and mutable receiver bindings distinct', () => {
  const code =
    'impl T { fn swap(&mut self, mut x: u8) { (self.a, x) = (x, self.a); } fn append(mut self, text: String) -> Self { self += text; self } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('(self.a, x) = (x, self.a);'), out);
  assert.ok(out.includes('self += text;'), out);
  for (const source of [
    code.replace('mut x:', 'x:'),
    code.replace('mut self, text', '&mut self, text'),
    code.replace('x) =', 'x) +='),
  ]) {
    assert.throws(
      () => translator.toMeta(source, 'rattle'),
      /mutable receiver/u
    );
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('tracks mutable roots of projected calls in method writes', () => {
  const code =
    'impl T { fn set(&mut self, slice: &mut [u8], value: u8) { *self.as_mut() = value; *item(slice, 0) = value; self.block.parts_mut().0.capacity = 1; } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('*self.as_mut() = value;'), out);
  assert.ok(out.includes('*item(slice, 0) = value;'), out);
  assert.ok(out.includes('self.block.parts_mut().0.capacity = 1;'), out);
  for (const src of [
    code.replace('&mut self', '&self'),
    code.replace('&mut [', '&['),
  ]) {
    assert.throws(() => translator.toMeta(src, 'rattle'), /mutable receiver/u);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps tail calls in both branches of a unit method', () => {
  const code =
    'impl T { fn select(&mut self, flag: bool) { if flag { self.move_first() } else { self.pass_first() } } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(
    out.includes('if flag { self.move_first() } else { self.pass_first() }'),
    out
  );
  assert.throws(
    () =>
      translator.translate(
        'impl T { fn select(&mut self, flag: bool) { if flag { self.move_first() } else { 1 } } }',
        'rattle',
        'rattle'
      ),
    /expected unit method body/
  );
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves scoped statements in method branches before a tail expression', () => {
  const code =
    'impl T { fn step(&mut self, a: bool, b: bool) -> u8 { let mut n = 0; if a { self.start(); } else if b { n += 1; } else { let v = 2; n = v; } n } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('} else if b {'), out);
  assert.ok(out.includes('} else {'), out);
  assert.ok(out.includes('n = v;'), out);
  assert.throws(
    () => translator.translate(code.replace('mut n', 'n'), 'rattle', 'rattle'),
    /mutable receiver place/
  );
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads record update bases and qualified generic calls inside Rattle methods', () => {
  const code =
    'impl FileTimes { fn set(self, time: T) -> Self { Self { accessed: Some(time), ..self } } fn end(range: &Self) -> Ends { Ends { end: RangeBounds::<T>::end_bound(range) } } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('..self'), out);
  assert.ok(out.includes('RangeBounds::<T>::end_bound(range)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes negative trait implementations from never types', () => {
  const code =
    'impl<T> !Send for Lender<T> {} impl !Sync for PhantomPinned {} impl Copy for ! {} impl ! {}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('impl<T> !Send for Lender<T>'), out);
  assert.ok(out.includes('impl !Sync for PhantomPinned'), out);
  assert.ok(out.includes('impl Copy for ! {'), out);
  assert.ok(out.includes('impl ! {'), out);
  for (const invalid of ['impl !Send {}', 'impl !Send for T { fn run() {} }']) {
    assert.throws(() => translator.translate(invalid, 'rattle', 'rattle'));
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('round-trips arithmetic on constants in Rattle array lengths', () => {
  const code =
    'static TAGS: [u8; 255 + WINDOW] = [0; 255 + WINDOW]; struct Words([u32; KINDS * WORDS]);';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('[u8; 255 + WINDOW]'), out);
  assert.ok(out.includes('[u32; KINDS * WORDS]'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves explicit assignment operators inside native Rattle method loops', () => {
  const code =
    'impl Wide { fn scale(mut x: u32) -> u32 { for _ in 0..2 { x += 4; x = x + x * 2; x *= x + 2; } x } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('x += 4;'), out);
  assert.ok(out.includes('x = x + x * 2;'), out);
  assert.ok(out.includes('x *= x + 2;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves character and named alias casts in Rattle methods and blocks', () => {
  const code =
    'type Address = *mut u8; impl T { fn as_char(byte: u8) -> char { byte as char } fn bytes(bytes: &[u8]) { for byte in bytes { emit(*byte as char); } } fn cast(at: usize) -> Address { at as Address } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('byte as char'), out);
  assert.ok(out.includes('*byte as char'), out);
  assert.ok(out.includes('at as Address'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads nested Rattle static records', () => {
  const code =
    'static SHARED: Shared = Shared { next_id: 1, spares: Spares { first: 0 as *mut Link } };';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('spares: Spares'), out);
  assert.ok(out.includes('as *mut Link'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains borrowed blocks and constructor arguments of Rattle storage', () => {
  const code =
    'static LATE: Mutex<Late> = Mutex::new(Late { kept: 0 }); const ROWS: &[u64; 2] = &{ let mut rows = [0; 2]; rows[0] = 1; rows };';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('Mutex::new(Late {'), out);
  assert.ok(out.includes('kept: 0'), out);
  assert.ok(out.includes('&{'), out);
  assert.ok(out.includes('rows[0] = 1;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains local variables in value branches and mutable closure arguments', () => {
  const code =
    'impl Val { fn next(&mut self) -> u8 { call(&mut |v| v) } fn val(self) -> u8 { take(if self.ready { let a = self.value; a } else { 0 }) } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('&mut (|v| v)'), out);
  assert.ok(out.includes('let a = self.value;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves uninitialized typed locals and unit variants in Rattle let else', () => {
  const code =
    '#![dialect(Rust)]\nfn check(items: &[u8]) { let slot: Option<&u8>; let None = items.get(0) else { abort() }; slot = None; }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('let slot: Option<&u8>;'), out);
  assert.ok(out.includes('let None = items.get(0) else'), out);
  assert.ok(out.includes('slot = None;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains line and trailing comments between match arms', () => {
  const code =
    'fn check(a: u8) -> u8 { match a { 1 => 2, // first\n// fallback\n_ => 3, // end\n} }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('1 => 2, // first'), out);
  assert.ok(out.includes('// fallback'), out);
  assert.ok(out.includes('_ => 3, // end'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads unit iteration and unlabelled loop values', () => {
  const code =
    'fn count(items: Items) -> u8 { for () in items {} let result = loop { match next() { Some(n) => break n, None => continue } }; result }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('for () in items'), out);
  assert.ok(out.includes('loop {'), out);
  assert.ok(out.includes('break n'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains indexing after Rattle macro calls and negation under a borrow', () => {
  const code =
    'fn pick(started: &bool) -> u8 { use_flag(&!*started); choose!(a, b)[1] }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('choose!(a, b)[1]'), out);
  assert.ok(out.includes('!*started'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps a proof after a diverging let-else tail expression', () => {
  const code =
    'fn first(items: Items) -> u8 { let Some(first) = items.next() else { abort() }; prove! { valid first }; first }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('abort()\n'), out);
  assert.ok(out.includes('prove! { valid first };'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps derive selectors on Rattle macro rules', () => {
  const code =
    'macro_rules! Debug { derive() ($item:item) => { builtin # derive_debug $crate::fmt }; ($n:expr) => { $n }; }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('derive() ($item:item) =>'), out);
  assert.ok(out.includes('($n:expr) =>'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps indexed writes through a consumed Rattle slice', () => {
  const code =
    "impl<'a, T> MutSlice<'a, T> { fn fill(self, n: usize, x: T) { self[n] = x; } }";
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('self[n] = x;'), out);
  assert.throws(
    () =>
      translator.toMeta(code.replace('fill(self,', 'fill(&self,'), 'rattle'),
    /mutable receiver/
  );
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('binds functions declared later in a module as Rattle method arguments', () => {
  const code =
    'impl V { fn filter(&mut self) { retain(self, valid); } } fn valid(n: u8) -> bool { n > 0 }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('retain(self, valid);'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('diagnoses missing Rattle items after attributes and qualifiers', () => {
  for (const code of [
    '#[attr]',
    'fn main() {} pub unsafe',
    'impl X { #[cfg(test)] }',
    'mod m { pub }',
  ]) {
    assert.throws(
      () => translator.translate(code, 'rattle', 'rattle'),
      /expected item after attributes or qualifiers/u
    );
  }
});

it('preserves foreign declarations, safety qualifiers and contracts', () => {
  const code =
    'unsafe extern "Rattle" {\n/// Allocation state\npub type Held;\n#[total] pub safe fn get(n: usize) -> *mut u8 requires { valid n } ensures* { ok result };\npub static mut N: usize;\n}\nextern "C-unwind" { fn resume(); }\nextern { fn drop_it(); }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('unsafe extern "Rattle" {'), out);
  assert.ok(out.includes('/// Allocation state'), out);
  assert.ok(out.includes('pub type Held;'), out);
  assert.ok(out.includes('#[total] pub safe fn get'), out);
  assert.ok(out.includes('requires { valid n }'), out);
  assert.ok(out.includes('ensures* { ok result };'), out);
  assert.ok(out.includes('pub static mut N: usize;'), out);
  assert.ok(out.includes('extern "C-unwind" {'), out);
  assert.ok(out.includes('extern {'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('rejects definitions and receivers in Rattle extern blocks', () => {
  for (const member of [
    'fn get() {}',
    'fn get(self);',
    'static N: usize = 1;',
    'type X = u8;',
  ]) {
    assert.throws(
      () => translator.translate(`extern { ${member} }`, 'rattle', 'rattle'),
      /Rattle contract/u
    );
  }
});

it('retains the width of native arithmetic with inferred types', () => {
  const code =
    'pub fn test(x: Double, y: Real) -> bool { let rough = x.high * y; rough >= 800.0 }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('rough >= 800.0'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps comments on method statements, branches and tail expressions', () => {
  const code =
    'impl Test {\n    fn check(&self, n: usize) -> usize {\n        // Keep the first bound.\n        let low = self.0;\n        // Check the bound.\n        if n < low {\n            /* Use the minimum. */\n            return low;\n        }\n        // Already in bounds.\n        n\n    }\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('// Keep the first bound.\n        let low'), out);
  assert.ok(out.includes('// Check the bound.\n        if'), out);
  assert.ok(
    out.includes('/* Use the minimum. */\n            return low;'),
    out
  );
  assert.ok(out.includes('// Already in bounds.\n        n'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps field documentation in named and tuple structs and variants', () => {
  const code =
    'pub struct Slot {\n    /// Cursor\n    cursor: usize,\n    /* Spec */\n    ghost model: { Nat },\n}\nstruct Size(/// Width\n    pub usize);\nenum Shapes {\n    Pair(/// Left\n        u8, u8),\n    Named { /// Key\n        key: usize },\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('/// Cursor\n    cursor:'), out);
  assert.ok(out.includes('/* Spec */\n    ghost model:'), out);
  assert.ok(out.includes('/// Width\n    pub usize'), out);
  assert.ok(out.includes('/// Left\n        u8'), out);
  assert.ok(out.includes('/// Key\n        key:'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves macro matcher notes and the boundaries of documented array rows', () => {
  const code =
    'macro_rules! dimension {\n    // Select first\n    () => { 1 };\n    /* Keep selector. */\n    ($i:expr) => { $i };\n}\nconst TAB: &[u8; 3] = &[\n    1, // two\n    2, 3, // three\n];';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('// Select first\n    ()'), out);
  assert.ok(out.includes('/* Keep selector. */\n    ($i:expr)'), out);
  assert.ok(out.includes('1, // two\n'), out);
  assert.ok(out.includes('3, // three\n'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves native Rattle push_str calls, clones and assignment operators', () => {
  const code =
    'pub fn append(f: &mut Formatter, text: &str, mut pos: usize) {\n    let label = text.clone();\n    f.push_str(if pos == 0 { label } else { text });\n    pos += 1;\n    pos = pos + 2;\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('text.clone()'), out);
  assert.ok(out.includes('f.push_str(if'), out);
  assert.ok(out.includes('pos += 1;'), out);
  assert.ok(out.includes('pos = pos + 2;'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves layout-sensitive AnTT lines in native Rattle clauses and proof steps', () => {
  const code =
    'pub fn test(x: usize) -> usize\n    requires fits {\n        let a = x in\n        a ≡ x\n    }\n{\n    prove! {\n        let b = x in\n        b ≡ x\n    };\n    x\n}';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(
    out.includes('requires fits {\n        let a = x in\n        a ≡ x\n    }'),
    out
  );
  assert.ok(
    out.includes('prove! {\n        let b = x in\n        b ≡ x\n    };'),
    out
  );
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains separate logic binders outside Rattle where predicates', () => {
  const code =
    'pub fn test<level l>(x: usize) -> usize\n    logic l\n    ensures { result ≡ x }\n{ x }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('-> usize\n    logic l\n    ensures'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps local Rattle binding permissions separate from shadowing closure patterns', () => {
  const code =
    'pub fn test() -> usize { let work = || { let (mut lesser, i) = (0, 1); lesser += i; lesser }; let lesser = work(); lesser }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('let lesser = work();'), out);
  assert.ok(out.includes('(mut lesser, i)'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps decimal precision across the Rattle f32 rounding boundary', () => {
  const code =
    'pub fn test() -> f32 { let bound = 1152921504606846976.0; if bound > 0.0 { 1.000000059604644775390624f32 } else { -1.000000059604644775390624 } }';
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.includes('1152921504606846976.0'), out);
  assert.ok(out.includes('1.000000059604644775390624f32'), out);
  assert.ok(out.includes('-1.000000059604644775390624'), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps each native method branch value and explicit statement terminator', () => {
  const source = `pub struct Choice { value: u32 }
impl Choice {
    pub fn pick(a: u32) -> Option<u32> {
        let (x, y) = (a, 3);
        if x > y {
            log(x); // side effect
        }
        if x == 0 { None } else if x == y { Some(y) } else { Some(x) }
    }
}`;
  const out = translator.translate(source, 'rattle', 'rattle');
  assert.ok(out.includes('log(x);'));
  for (const value of ['None', 'Some(y)', 'Some(x)']) {
    assert.ok(out.includes(value) && !out.includes(`${value};`));
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads ordinary long Rattle decimals back through JavaScript', () => {
  const source =
    'fn main() { let pi = 3.141592653589793; let tiny = 0.0000000000000001; let scaled = 31415926535897930e-16; }';
  const check = checkEquivalence(translator, {
    source,
    from: 'rattle',
    to: 'javascript',
  });
  assert.ok(check.equivalent, JSON.stringify(check.differences));
});
