import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

it('round trips Rattle enum payloads and generic aliases', () => {
  const code = `type Pair<S, I = <S as Source>::Item> = (S, I);
#[derive(PartialEq)]
pub enum State<T> {
    /// Waiting
    Empty,
    Pair(T, Option<T>),
    Record { first: T, count: usize },
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'type Pair<S, I = <S as Source>::Item> = (S, I);',
    '#[derive(PartialEq)]\npub enum State<T> {',
    '/// Waiting\n    Empty,',
    'Pair(T, Option<T>),',
    'Record { first: T, count: usize },',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps variant payloads editable and rejects duplicate names', () => {
  const meta = translator.toMeta('enum Packet { Data(u8), End }', 'rattle');
  const packet = meta.rattle.structures[0];
  assert.equal(packet.kind, 'RattleEnum');
  packet.variants[0].fields[0].spelling = 'u16';
  assert.match(translator.fromMeta(meta, 'rattle'), /Data\(u16\)/u);
  assert.throws(
    () => translator.toMeta('enum Packet { End, End }', 'rattle'),
    /duplicate variant/u
  );
});

it('keeps qualified associated values distinct from calls', () => {
  const code = `fn pick() -> bool {
    <() as Holder>::Held::Left != Side::Right
}
fn run() -> u8 {
    <Option<()> as Holder>::Held::count() + by_bound::<()>()
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '<() as Holder>::Held::Left != Side::Right',
    '<Option<()> as Holder>::Held::count() + by_bound::<()>()',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle statics and associated constants', () => {
  const code = `pub static TOTAL: AtomicU8 = AtomicU8::new(28);
static mut USED: bool = false;
const NAME: &str = "sum";
trait Kind { const LABEL: &'static str; const WIDTH: usize = 1; }
impl Kind for Stats { const LABEL: &'static str = NAME; }
fn main() {}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'pub static TOTAL: AtomicU8 = AtomicU8::new(28);',
    'static mut USED: bool = false;',
    "const LABEL: &'static str;",
    'const WIDTH: usize = 1;',
    "const LABEL: &'static str = NAME;",
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('updates a dereferenced Rattle call exactly once', () => {
  const code = `static CALLS: Mutex<u8> = Mutex::new(0);
fn work() { *CALLS.lock() += 1; *CALLS.lock() %= 5; }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['*CALLS.lock() += 1;', '*CALLS.lock() %= 5;']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps a native ExitCode result on the Rattle entry point', () => {
  const code = `#![dialect(Rust)]
use std::process::ExitCode;
fn main() -> ExitCode { ExitCode::from(0u8) }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['fn main() -> ExitCode {', 'ExitCode::from(0u8)']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves native owned strings returned by Rattle closures', () => {
  const code = `#![dialect(Rust)]
fn work() { let name = NAME.get_or_init(|| String::from("three")); let other = || String::new(); }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['|| String::from("three")', '|| String::new()']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes Rattle character literals from lifetimes in methods', () => {
  const code = `impl Words for str { fn first_word(&self) -> &Self { self.split(' ').next().unwrap_or(self) } }
const QUOTE: char = '\\x27';
const LAMBDA: char = '\\u{3bb}';`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ["self.split('\\u{20}')", "'\\u{27}'", "'\\u{3bb}'"]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps branch values distinct from early returns inside Rattle calls', () => {
  const code = `#![dialect(Rust)]
fn pick(stop: bool) -> u8 {
    consume(if stop { return 0 } else if ready() { let n = get(); n + 1 } else { 16 })
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'consume(if stop {',
    'return 0;',
    '} else if ready() {',
    'let n = get();',
    'n + 1\n',
    '16\n',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves callable and tuple types in Rattle signatures', () => {
  const code = `#![dialect(Rust)]
fn call(step: fn(u8, u8) -> u8, pair: (u8, u8)) -> u8 {step(pair.0,pair.1)}
fn both() -> (usize, usize) { (1, 2) }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'fn call(step: fn(u8, u8) -> u8, pair: (u8, u8)) -> u8',
    'fn both() -> (usize, usize)',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains callable annotations in Rattle tuple bindings', () => {
  const code = `#![dialect(Rust)]
fn inc(x: u8) -> u8 {x + 1}
fn both() -> u8 {
    let (value, pointer): (u8, fn(u8) -> u8) = (1, inc);
    pointer(value)
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['let (value, pointer): (u8, fn(u8) -> u8) = (1, inc);']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes generic Rattle function items from calls with no arguments', () => {
  const code = `#![dialect(Rust)]
fn width<T>() -> usize {core::mem::size_of::<T>()}
fn first() -> usize {
    let (small, large) = (width::<u8>, width::<u32>);
    small() + large()
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let (small, large) = (width::<u8>, width::<u32>);',
    'core::mem::size_of::<T>()',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves function pointer coercions in Rattle', () => {
  const code = `#![dialect(Rust)]
fn one() -> u8 { 1 }
fn call() -> u8 {
    let pointer = one as fn() -> u8;
    pointer()
}
fn size() -> usize { core::mem::size_of_val(&(one as fn() -> u8)) }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '(one as fn() -> u8)',
    'size_of_val(&(one as fn() -> u8))',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps leading underscores on Rattle local and parameter names', () => {
  const code = `#![dialect(Rust)]
fn keep(_arg: u8, arg: u8) -> u8 {
    let _local = _arg;
    arg + _local
}
fn read(_item: u8) -> u8 { _item }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'fn keep(_arg: u8, arg: u8)',
    'let _local = _arg;',
    'arg + _local',
    'fn read(_item: u8)',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('groups Rattle borrow and dereference receivers before postfix operations', () => {
  const code = `#![dialect(Rust)]
fn borrowed(value: u8) -> bool { (&value).is_pointer() }
fn deref(value: &u8) -> u8 { (*value).wrapping_add(1) }
fn get(value: &[u8; 2]) -> u8 { (*value)[1] }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '(&value).is_pointer()',
    '(*value).wrapping_add(1)',
    '(*value)[1]',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps typed Rattle local callbacks and higher-ranked borrows', () => {
  const code = `#![dialect(Rust)]
fn use_both() {
 let ptr: fn(u8) -> u8 = double;
 let same: Box<dyn for<'a> FnOnce(&'a u8) -> &'a u8> = Box::new(|x| x);
 let copied: (u8, u8) = pair();
 drop(same);
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'ptr: fn(u8) -> u8 = double',
    "same: Box<dyn for<'a> FnOnce(&'a u8) -> &'a u8> = Box::new",
    'copied: (u8, u8) = pair()',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle mutable parameter bindings independently of mutable borrows', () => {
  const code = `#![dialect(Rust)]
fn twice<F: FnMut(u8) -> u8>(mut function: F) -> u8 { let n = function(1); function(n) }
fn write(mut n: u8, value: &mut u8) -> u8 { n = 3; n }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['(mut function: F)', '(mut n: u8, value: &mut u8)']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps inferred Rattle projections and slice method references', () => {
  const code = `#![dialect(Rust)]
fn value() -> u8 { <&str>::KIND }
fn clone(items: &[u8]) { let owned = Some(items).map(<[_]>::to_vec); drop(owned); }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['<&str>::KIND', 'Some(items).map(<[_]>::to_vec)']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains native Rattle ownership inside constructor arguments', () => {
  const code = `#![dialect(Rust)]
struct Label(String);
fn value() -> Label { Label(String::from("ok")) }
fn empty() -> Label { Label(String::new()) }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['Label(String::from("ok"))', 'Label(String::new())']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains Rattle implementation names after the owner type', () => {
  const code = `#![dialect(Rust)]
trait Source { type Item; }
impl<T> Source for [T; 0] as Empty { type Item = T; }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'impl<T> Source for [T; 0] as Empty {',
    'type Item = T;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle tuple and slice alternatives with guards and owned arms', () => {
  const code = `#![dialect(Rust)]
fn select(items: &[Option<u8>]) -> u8 {
    match items {
        [] | [None, ..] => 0,
        [Some(first), ..] if *first > 0 => *first,
        _ => { 1 },
    }
}
fn size(pair: (u8, u8)) -> usize {
    match pair {
        (0, _) | (_, 0) => 3,
        _ => 0,
    }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'match items {',
    '[] | [None, ..] => 0',
    '[Some(first), ..] if *first > 0 => *first',
    '(0, _) | (_, 0) => 3',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('rejects invalid Rattle match patterns and missing arm delimiters', () => {
  for (const arm of [
    '[a b] => 1',
    '0 @ _ => 1',
    'Some(x) => 0 _ => 1',
    '_ = 0',
  ]) {
    const source = `#![dialect(Rust)]\nfn f(n: u8) -> u8 { match n { ${arm} } }`;
    assert.throws(() => translator.toMeta(source, 'rattle'), arm);
  }
});

it('keeps nested Rattle bindings and assignments to shadowed locals', () => {
  const code = `#![dialect(Rust)]
fn unwrap(x: u8, triple: (u8, &u8, u8)) -> u8 {
    let (first, &second, ref third) = &triple;
    let [mut x, rest @ ..] = [*first, second, *third];
    x = rest[0];
    x
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let (first, &second, ref third) = &triple;',
    'let [mut x, rest @ ..] = [*first, second, *third];',
    '    x = rest[0];',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle conditional patterns and chained guards', () => {
  const code = `#![dialect(Rust)]
fn update(items: &mut [u8]) {
    if let [ref mut first, ref rest @ ..] = *items {
        *first += 1;
    }
}
fn size(n: Option<u8>) -> u8 {
    match n {
        Some(x) if let Some(y) = Some(x) && y == 2 => x,
        _ => 0,
    }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'if let [ref mut first, ref rest @ ..] = *items {',
    'Some(x) if let Some(y) = Some(x) && y == 2 => x',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains the native Rattle length type and explicit signed conversions', () => {
  const code = `#![dialect(Rust)]
fn count(items: &[u8]) -> usize {
    match *items {
        [_, ref middle @ .., _] if middle.len() > 1 => middle.len(),
        _ => items.len(),
    }
}
fn signed(items: &[u8]) -> i64 {
    items.len() as i64
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'if middle.len() > 1 => middle.len(),',
    '_ => items.len() }',
    'items.len() as i64',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves writes to nested Rattle tuple fields', () => {
  const code = `#![dialect(Rust)]
fn change(pair: &mut ((u8, u8), u8)) {
    pair.0.0 += pair.1;
    pair.0.1 = pair.1;
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['pair.0.0 += pair.1;', 'pair.0.1 = pair.1;']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle record fields, shorthand and update expressions', () => {
  const code = `#![dialect(Rust)]
struct Pair { left: u8, right: u8 }
fn make(left: u8) -> Pair {
    Pair { left, right: left + 1 }
}
fn change(base: Pair) -> Pair {
    Pair { left: 2, ..base }
}
fn wrap(n: u8) -> Box<Pair> {
    Box::new(Pair {
        left: n,
        right: 2,
    })
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'Pair { left, right: left + 1 }',
    'Pair { left: 2, ..base }',
    'Box::new(Pair { left: n, right: 2 })',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('edits record values through Meta and preserves blocks after conditions', () => {
  const src = `#![dialect(Rust)]
struct Pair { left: u8, right: u8 }
fn pair(left: u8, other: u8) -> Pair { Pair { left, right: 1 } }
fn choose(flag: bool) -> u8 { if flag { return 1; } 2 }`;
  const tree = translator.toMeta(src, 'rattle');
  const record = tree.functions[0].body.statements[0].value;
  assert.equal(record.kind, 'RattleRecord');
  record.fields[0].value.name = 'other';
  assert.match(
    translator.fromMeta(tree, 'rattle', { from: 'rattle' }),
    /Pair \{ left: other, right: 1 \}/u
  );
  assert.throws(
    () => translator.toMeta(src.replace('right: 1', 'left: 2'), 'rattle'),
    /Duplicate record field/u
  );
});

it('retains borrowed bindings and writes to named Rattle fields', () => {
  const code = `#![dialect(Rust)]
fn refill(mut boxed: Box<Three>, pair: &(u8, u8)) {
    let &(ref value, _) = pair;
    boxed.first = Noisy(*value);
    boxed.count += 1;
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let &(ref value, _) = pair;',
    'boxed.first = Noisy(*value);',
    'boxed.count += 1;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps borrowed Rattle temporaries inside fixed array repetitions', () => {
  const code = `#![dialect(Rust)]
fn collect() {
    let refs = [&guard(); 1];
    let strings = ["sample"; 3];
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let refs = [&guard(); 1];',
    'let strings = ["sample"; 3];',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps named fields selected from Rattle calls', () => {
  const code = `#![dialect(Rust)]
fn check() {
    let refs = guard().pair;
    access().count += 1;
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['let refs = guard().pair;', 'access().count += 1;']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps uninitialized tuple patterns and refutable let else bindings', () => {
  const code = `#![dialect(Rust)]
fn pick(input: Option<u8>) -> u8 {
    let (low, mut high);
    let Some(number) = input else { return 0; };
    low = number;
    high = 3;
    high += low;
    high
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let (low, mut high);',
    'let Some(number) = input else {',
    'return 0;',
    'low = number;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes Rattle destructuring writes from declaration patterns and calls', () => {
  const code = `#![dialect(Rust)]
fn run() {
    let (a, mut b, c);
    Triple(a, .., b) = Triple(1, 2, 3);
    [b, _] = [4, 5];
    Parts { value: b, c } = parts();
    let Parts { value: other, .. } = parts();
    consume(a, b, c, other);
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'Triple(a, .., b) = Triple(1, 2, 3);',
    '[b, _] = [4, 5];',
    'Parts { value: b, c } = parts();',
    'let Parts { value: other, .. } = parts();',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains Rattle uninitialized names and discarding assignments', () => {
  const code = `#![dialect(Rust)]
fn update() {
    let mut pair;
    let other;
    pair = [Loud(1), Loud(2)];
    other = Loud(3);
    _ = pair;
    _ = other;
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let mut pair;',
    'let other;',
    'pair = [Loud(1), Loud(2)];',
    '_ = pair;',
    '_ = other;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle ranges as argument and method receiver values', () => {
  const code = `#![dialect(Rust)]
fn range(end: u8) {
    let xs = (0..end).map(|n| n + 1);
    take(1..=end, xs);
    for n in 0..end { take(n..end, xs); }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '(0..end).map(',
    'take(1..=end, xs);',
    'for n in 0..end {',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves scoped local bindings in Rattle methods', () => {
  const code = `#![dialect(Rust)]
struct Ring { slots: Vec<u8> }
impl Ring {
    fn at(&self, index: usize) -> &u8 {
        let size: usize = self.slots.len();
        let pos = index % size;
        &self.slots[pos]
    }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let size: usize = self.slots.len();',
    'let pos = index % size;',
    '&self.slots[pos]',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle method slices with optional endpoints', () => {
  const code = `#![dialect(Rust)]
impl Chunks for [u8] {
    fn prefix(&self, n: usize) -> &[u8] { &self[..=n] }
    fn suffix(&self, start: usize) -> &[u8] {
        let len = self.len();
        &self[start % len..]
    }
    fn center(&self) -> &[u8] { &self[1..self.len() - 1] }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '&self[..=n]',
    '&self[start % len..]',
    '&self[1..self.len() - 1]',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('round trips range bounds in Rattle method results', () => {
  const code = `#![dialect(Rust)]
impl Steps for u8 {
    fn span(&self) -> (u8, impl Iterator<Item = u8>) {
        (0, 0..*self)
    }
    fn backwards(&self) -> impl Iterator<Item = u8> {
        (1..=*self).rev()
    }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['(0, 0..*self)', '(1..=*self).rev()']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle try suffixes in methods and range bounds', () => {
  const code = `#![dialect(Rust)]
struct Values { item: Option<u8> }
impl Values {
 fn first(&self) -> Option<u8> {
  let n = self.item?;
  Some(n)
 }
}
fn span(end: Option<u8>) -> Option<(u8, impl Iterator<Item = u8>)> {
 Some((end?, 0..end?))
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['self.item?', 'end?', '0..end?']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps nested patterns and guards in Rattle matches macros', () => {
  const code = `#![dialect(Rust)]
fn check(x: Option<(u8, u8)>) -> bool {
    matches!(x, Some((a, b)) if a < b,) || matches!(x, None)
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'matches!(x, Some((a, b)) if a < b)',
    'matches!(x, None)',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains empty and named capture bounds on opaque Rattle return types', () => {
  const code = `#![dialect(Rust)]
trait Factory {
  fn twice(n: &u8) -> impl Iterator<Item = u8> + use<>;
  fn one<'a, T>(n: &'a T) -> impl Fn() -> &'a T + use<'a, T>;
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['Iterator<Item = u8> + use<>', "use<'a, T>"]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle generic arguments on qualified and receiver calls in methods', () => {
  const code = `#![dialect(Rust)]
struct Pair<T>(T);
impl<T> Pair<T> {
    fn apply(&self) -> usize {
        let bits = core::mem::size_of::<Option<T>>();
        twice::<T>(&self.0, bits) + self.items().sum::<usize>()
    }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'core::mem::size_of::<Option<T>>()',
    'twice::<T>(&self.0, bits)',
    'self.items().sum::<usize>()',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves scoped Rattle closures in constants and associated methods', () => {
  const code = `#![dialect(Rust)]
const STEPS: &[(&str, fn(u8) -> u8)] = &[("up", |n| n + 1), ("down", |n| n - 1)];
struct List;
impl List {
 fn above(&self, limit: u8) -> impl Iterator<Item = u8> {
   self.items().filter(move |n: &u8| *n > limit)
 }
 fn count(&self) -> u8 { (|| self.first())() }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '|n| n + 1',
    '|n| n - 1',
    'move |n: &u8| *n > limit',
    '(|| self.first())()',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes fixed arrays and vectors in Rattle methods and closures', () => {
  const code = `#![dialect(Rust)]
struct Size(u8);
impl Size {
 fn items(&self) -> Vec<u8> { vec![self.0, 2] }
 fn rows(&self) -> impl Iterator<Item = Vec<u8>> { (0..self.0).map(|i| vec![i]) }
 fn fill(&self, n: usize) -> Vec<u8> { vec![self.0; n] }
 fn pair(&self) -> [u8; 2] { [self.0; 2] }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'vec![self.0, 2]',
    'map(|i| vec![i])',
    'vec![self.0; n]',
    '[self.0; 2]',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves named lifetimes on method receivers and mutable updates', () => {
  const code = `struct Counter { n: u8 }
impl Counter {
    fn get<'a>(&'a self) -> &'a u8 { &self.n }
    fn advance<'a>(&'a mut self) { self.n += 1; }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ["&'a self", "&'a mut self", 'self.n += 1;']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains widths and cast precedence in Rattle method and constant values', () => {
  const code = `const BYTE: u8 = 300u32 as u8;
struct Width(u8);
impl Width {
    fn offset(&self, x: &u8) -> usize { *x as usize * (self.0 as usize + 1) }
    fn count(&self) -> u32 { (self.0 as u16 as u32).count_ones() }
    fn test(&self) -> bool { (self.0 as u32) < 255 }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '300u32 as u8',
    '*x as usize * (self.0 as usize + 1)',
    '(self.0 as u16 as u32).count_ones()',
    '(self.0 as u32) < 255',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes borrowed vectors from fixed array arguments', () => {
  const code = `fn main() {
    take(&vec![1u8, 5, 9]);
    take(&vec![7u8; 3]);
    take(&[1u8, 5, 9]);
    take(&[7u8; 3]);
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'take(&vec![1u8, 5, 9])',
    'take(&vec![7u8; 3])',
    'take(&[1u8, 5, 9])',
    'take(&[7u8; 3])',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains raw pointer types and pointer casts in Rattle routines and methods', () => {
  const code = `struct Address { ptr: *const u8 }
impl Address {
    fn check(&mut self) -> bool { self as *mut Address as usize == self.ptr as usize }
}
fn addr(x: &u8) -> usize { x as *const u8 as usize }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'ptr: *const u8',
    'self as *mut Address as usize == self.ptr as usize',
    'x as *const u8',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('decodes Rattle character literals beside lifetimes in routine bodies', () => {
  const code = String.raw`fn letter<'a>(x: &'a char) -> char {
    let v = 'é';
    let other = '\n';
    v
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ["'\\u{e9}'", "'\\u{a}'"]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes raw addresses from nested Rattle references', () => {
  const code = `struct Holder { field: u8 }
impl Holder {
    fn address(&self) -> *const u8 { &raw const self.field }
}
fn main() {
    let mut v = [1u8; 2];
    let a = &raw const v[0] as usize;
    let b = &raw mut v[1];
    take(&&1, &&mut v[0]);
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '&raw const self.field',
    '&raw const v[0] as usize',
    '&raw mut v[1]',
    'take(&&1, &&mut v[0])',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps unsafe on the declared Rattle item and uses inside the declaring block', () => {
  const code = `unsafe trait Tag {}
unsafe impl Tag for &u8 {}
pub unsafe fn value(x: u8) -> u8 { x }
fn main() {
    use core::ops::Deref;
    take(1);
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'unsafe trait Tag',
    'unsafe impl Tag for &u8',
    'pub unsafe fn value',
    'fn main() {\n    use core::ops::Deref;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps nested lifetimes and raw pointer qualifiers on functions', () => {
  const code = `struct Wrap<T>(T);
fn variant<'a>(long: Wrap<&'static u8>) -> Wrap<&'a u8> { long }
fn pass(p: *const u8) -> *const u8 { p }
fn nested(p: Wrap<&mut u8>) -> Wrap<&mut u8> { p }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    "long: Wrap<&'static u8>",
    'p: *const u8) -> *const u8',
    'p: Wrap<&mut u8>) -> Wrap<&mut u8>',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains unsafe on array elements and pointer type aliases', () => {
  const code = `type Step = unsafe fn(u8) -> u8;
struct Pair([unsafe fn(u8) -> u8; 2]);`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'type Step = unsafe fn(u8) -> u8;',
    'struct Pair([unsafe fn(u8) -> u8; 2]);',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves unsafe blocks and plain index blocks with a tail value', () => {
  const code = `fn next(p: *mut u8, slots: &[u8]) -> u8 {
    let n = unsafe { p.read() };
    slots[{ let i = n as usize; i }]
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'unsafe {',
    'p.read()\n',
    'slots[{',
    'let i = (n as usize);',
    'i\n',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle typed self parameters on method declarations and implementations', () => {
  const code = `trait Run { unsafe fn run(self: Box<Self>, next: u8); }
struct Job;
impl Run for Job { unsafe fn run(self: Box<Self>, next: u8) {} }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'unsafe fn run(self: Box<Self>, next: u8);',
    'unsafe fn run(self: Box<Self>, next: u8) {',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves const and async functions and mutable owned receivers', () => {
  const code = `pub const STEP: u8 = 1;
pub const fn step() -> u8 { STEP }
pub async fn wait() -> u8 { step() }
struct Job(u8);
impl Job {
   async fn run(mut self) -> u8 { self.0 += 1; self.0 }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'pub const STEP: u8 = 1;',
    'pub const fn step()',
    'pub async fn wait()',
    'async fn run(mut self) -> u8',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves discarded function arguments and identifiers starting with underscores', () => {
  const code = `pub const fn size<T>(_: &T, __: u8) -> usize { std::mem::size_of::<T>() }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['fn size<T>(_: & T, __: u8)']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('uses named constants and const length calls as Rattle array sizes', () => {
  const code = `struct Counts([u8; COUNTERS.len()]);
struct Room([u8; settings::WIDTH]);`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['[u8; COUNTERS.len()]', '[u8; settings::WIDTH]']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle reference casts to trait objects and unsafe function casts', () => {
  const code = `fn is_byte<T: Any>(value: &T) -> bool { (value as &dyn Any).is::<u8>() }
fn cast() { let f = run as unsafe fn(u8) -> u8; let erased = Box::new(1) as Box<dyn Any>; }
impl Scan { fn any(value: &u8) -> &dyn Any { value as &dyn Any } }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'value as &dyn Any',
    'as Box<dyn Any>',
    '.is::<u8>()',
    'run as unsafe fn(u8) -> u8',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('disambiguates compound trait bounds behind references and pointers', () => {
  const code = `static ADD_TWO: &(dyn Fn(u16) -> u16 + Sync) = &adder(2);
struct Reader(*const (dyn Read + Send));`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '&(dyn Fn(u16) -> u16 + Sync)',
    '*const (dyn Read + Send)',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains let else on wildcard discards inside closures', () => {
  const code = `fn check(x: u8) {
    let _ = x;
    let run = move || { let _ = x else { return }; };
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['let _ = x;', 'let _ = x else {', 'return']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps unsafe scopes inside Rattle methods', () => {
  const code = `trait Writer { unsafe fn send(&self, ptr: *mut u8, x: u8); }
impl Writer for Item {
    unsafe fn send(&self, ptr: *mut u8, x: u8) { unsafe { ptr.write(x) } }
    unsafe fn get(&self, ptr: *const u8) -> u8 { unsafe { *ptr } }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'unsafe fn send',
    'unsafe { ptr.write(x) }',
    'unsafe { *ptr }',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('reads chained Rattle pointer dereferences as separate operators', () => {
  const code = `unsafe fn work(pointer: &*mut *mut u8) -> u8 {
    unsafe { ***pointer }
}
fn read(ptr: &*const u8) -> u8 { unsafe { 2 * **ptr } }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['***pointer', '2 * **ptr']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('allows object and namespace as receiver names in Rattle', () => {
  const code = `pub async fn goes(object: Box<dyn Go>) { unsafe { object.go() } }
fn step(namespace: &Space) { namespace.work(); }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['object.go()', 'namespace.work()']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains record constructors in Rattle constant and static storage', () => {
  const code = `struct Pair { a: u8, b: u8 } static FIRST: Pair = Pair { a: 1, b: 2 }; const NEXT: Pair = Pair { b: 3, a: 4 };`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['static FIRST: Pair = Pair', 'b: 3, a: 4']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes enum match paths from type annotations', () => {
  const code = `enum Item { Pair(u8, u8), Empty } fn visit(x: Item) { if let Item::Pair(a, b) = x { show(a,b); } }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['if let Item::Pair(a, b) = x']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps indexing on fields used as variant arguments', () => {
  const code = `enum Item { Pair(u8, u8), Empty } fn visit(x: Pair) { if let Item::Pair(a, b) = Item::Pair(x.a[1], x.b) { show(a,b); } }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['x.a[1]']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle float cast precision and exponent signs in constants', () => {
  const code = `const N: [i8; 2.9 as usize] = [-128.9f32 as i8, 1e-46f64 as i8]; static A: f64 = 1.1e+20;`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '2.9 as usize',
    '-128.9f32 as i8',
    '1e-46f64 as i8',
    '1.1e+20',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains shift and bit assignments to Rattle locals and fields', () => {
  const code = `fn update(obj: &mut Flags) { let mut byte = 1u8; byte <<= 3; byte >>= 2; byte |= 1; obj.mask &= byte; *obj.raw ^= byte; }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'byte <<= 3;',
    'byte >>= 2;',
    'byte |= 1;',
    'obj.mask &= byte;',
    '*obj.raw ^= byte;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle comparison literals at their array element precision', () => {
  const code = `const SMALL: [f32; 1] = [0.1f32]; fn check() -> bool { SMALL[0] == 0.1 && (SMALL[0] as f64) != 0.1 }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['SMALL[0] == 0.1', 'SMALL[0] as f64']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('round trips scoped Rattle method loops, mutable locals and early returns', () => {
  const code = `struct Reader { pos: u32 }
impl Reader {
 fn read(&mut self) -> u32 {
    let mut value = 0;
    while self.pos < 2 { self.pos += 1; value += 2; }
    loop {
        let byte = self.next();
        value |= ((byte & 0x7f) as u32) << self.pos;
        if byte < 0x80 { return value; }
        self.pos += 7;
    }
 }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'while self.pos < 2 {',
    'value += 2;',
    'loop {',
    'value |= ((byte & 0x7f) as u32) << self.pos;',
    'if byte < 0x80 {',
    'return value;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('respects method block scope when a local shadows a mutable binding', () => {
  for (const body of [
    'let mut x = 0; while x < 5 { let x = 1; x += 1; }',
    'while self.pos < 2 { let mut x = 0; } x += 1;',
  ]) {
    const code = `impl State { fn work(&mut self) { ${body} } }`;
    assert.throws(
      () => translator.toMeta(code, 'rattle'),
      /mutable receiver|unknown method value/u
    );
  }
});

it('keeps a Rattle jump bound to the labelled outer loop', () => {
  const code = `fn rows() { 'rows: for row in 0..4u8 { for col in row..8 { if col == 2 { continue 'rows; } break 'rows; } } }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    "'rows: for row in 0..4u8",
    "continue 'rows;",
    "break 'rows;",
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps reference and tuple patterns on iterator closures', () => {
  const code = `fn collect(items: &[u32]) { let out =
    items.iter().filter(|&&digit| digit < 4).enumerate().map(|(index, digit)| index as u32 * digit); }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['|&&digit|', '|(index, digit)|']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('checks unlabelled jumps in native Rattle loops', () => {
  assert.throws(
    () =>
      translator.toMeta(
        'struct Sample(u32); fn stop() { for x in [1, 2] { let f = |y| { break; }; } }',
        'rattle'
      ),
    /break requires an enclosing loop/u
  );
  const code = `struct Sample(u32);
fn stop(items: &mut [u32]) { for digit in items.iter_mut() { if *digit == 1 { continue; } break; } }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['continue;', 'break;']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps const parameters distinct from trait constraints', () => {
  const code = `struct Buffer<T, const N: usize>([T; N]);
fn size<const N: usize>(data: &[u8; N]) -> usize { N }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'Buffer<T, const N: usize>([T; N])',
    'size<const N: usize>',
    '\n    N\n}',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves imports and external modules in Rattle inline modules', () => {
  const code = `mod package { pub mod sibling; pub use super::foo::{A, B as C}; use crate::d::*; }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'pub mod sibling;',
    'pub use super::foo::{A, B as C};',
    'use crate::d::*;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains path attributes for out of line Rattle modules', () => {
  const code = `#[path = "other_name.rs"] mod renamed;
mod nested { #[path = "parts/leaf.rs"] pub mod far; }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '#[path = "other_name.rs"] mod renamed;',
    '#[path = "parts/leaf.rs"] pub mod far;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps crate documentation before external module imports', () => {
  const code = `//! Crate docs
/// Item docs
#[path = "other.rs"] mod sibling;
mod plain;
fn main() {}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  assert.ok(out.startsWith(code.split('fn main')[0]), out);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('binds lifetimes on Rattle where clause subjects', () => {
  const code = `fn compare<T>(x: T) where for<'a> &'a T: PartialEq, T: for<'b> Fn(&'b T) {}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ["for<'a> &'a T: PartialEq", "T: for<'b> Fn(&'b T)"]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes signed and typed const arguments from Rattle field types', () => {
  const code = `struct Tag<const D: i32, const E: bool>(i32);
struct Label(Tag<-1, true>);
fn show() { let y = Tag::<-2i32, false>(4); }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['Tag<-1, true>', 'Tag::<-2i32, false>(4)']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains characters as scalar const arguments even when they look like delimiters', () => {
  const code = `struct Mark<const C: char>;
type Both<'a> = (&'a str, &'a str);
struct Type(Mark<'É'>);
fn main() { let f = |x: Both<'_>| x; let y = Mark::<'>'>; let z = Mark::<'\\n'>; }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    "Mark<'\\u{c9}'>",
    "Mark::<'\\u{3e}'>",
    "Mark::<'\\u{a}'>",
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps Rattle ownership and nested slice types in function signatures', () => {
  const code = `fn show(text: String) { println!("{}", text); }
fn id<T>() -> &'static str { type_name::<T>() }
fn get(numbers: &mut [u32]) -> Option<&[u32]> { Some(numbers) }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'show(text: String)',
    "id<T>() -> &'static str",
    'get(numbers: &mut [u32]) -> Option<&[u32]>',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('distinguishes assignment to a method parameter from writing through its borrow', () => {
  const code = `impl State {
    fn store(&self, dst: &mut State, slot: &mut u8, mut count: u8) {
        count += 1;
        *slot = count;
        dst.list[0] = *slot;
        while count > 0 { dst.total += count; count -= 1; }
    }
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'mut count: u8',
    'count += 1;',
    '*slot = count;',
    'dst.list[0] = *slot;',
    'dst.total += count;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('checks the root binding of each method update after shadowing', () => {
  for (const body of [
    'dst = dst;',
    '*src = 0;',
    'src.x = 0;',
    'let dst = src; dst.x = 0;',
  ]) {
    const code = `impl State { fn f(&mut self, dst: &mut State, src: &State) { ${body} } }`;
    assert.throws(() => translator.toMeta(code, 'rattle'), /mutable receiver/u);
  }
});

it('keeps named Rattle types distinct from other languages builtin type names', () => {
  const code = `fn mark(unit: Unit, n: Int, flag: Bool) -> Unit { unit }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['unit: Unit', 'n: Int', 'flag: Bool', '-> Unit']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('accepts trailing parameter separators without altering tuple arity', () => {
  const code = `fn keep(pair: (u8,), flag: bool,) -> (u8,) { pair }`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of ['pair: (u8,)', 'flag: bool', '-> (u8,)']) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('round trips constructor expressions and constants in field order', () => {
  const code = `struct Page { slice: Box<[u8]>, mark: Option<u8>, count: usize }
impl Page { fn start(byte: u8) -> Self { Self { slice: vec![byte, byte + 1].into_boxed_slice(), mark: None, count: 1 + 0 } } }
const EMPTY: Label = Label { text: None, width: 3 };`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'slice: vec![byte, byte + 1].into_boxed_slice()',
    'mark: None, count: 1 + 0',
    'text: None, width: 3',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('keeps vector element inference and explicit local types in native Rattle', () => {
  const code = `#![dialect(Rust)]
fn collect() {
    let mut numbers = vec![1u8, 1, 2];
    let typed: Vec<u16> = vec![2, 3];
    let ratio: f32 = 0.5;
    numbers.push(3);
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'let mut numbers = vec![1u8, 1, 2];',
    'let typed: Vec<u16> = vec![2, 3];',
    'let ratio: f32 = 0.5;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('retains one evaluation of computed indexes on Rattle field writes', () => {
  const code = `struct Page { bytes: [u8; 2] }
fn store(page: &mut Page) {
    page.bytes[position()] = 9;
    page.bytes[page.bytes.len() - 1] += 1;
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    'page.bytes[position()] = 9;',
    'page.bytes[page.bytes.len() - 1] += 1;',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves Rattle array repeats with calls and associated lengths', () => {
  const code = `#![dialect(Rust)]
fn init() {
    let bytes = [0u8; half(6) as usize];
    let mut items = vec![0u8; half(6) as usize];
    items[half(2) as usize] = bytes[half(4) as usize];
    let nested = [0u8; <Option<u16>>::BYTES];
}`;
  const out = translator.translate(code, 'rattle', 'rattle');
  for (const part of [
    '[0u8; (half(6) as usize)]',
    'bytes[(half(4) as usize)]',
    'items[(half(2) as usize)]',
    '[0u8; <Option<u16>>::BYTES]',
  ]) {
    assert.ok(out.includes(part), out);
  }
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
});

it('preserves named union fields without converting them to sequential storage', () => {
  const source = `pub union Bits<T> {
    /// Interpret the same storage as a word
    pub whole: u16,
    other: T,
}
fn main() {}`;
  const meta = translator.toMeta(source, 'rattle');
  const item = meta.rattle.structures[0];
  assert.equal(item.kind, 'RattleUnion');
  assert.deepEqual(
    item.fields.map((field) => field.name),
    ['whole', 'other']
  );
  item.fields[0].spelling = 'u32';
  const out = translator.fromMeta(meta, 'rattle');
  assert.match(out, /pub union Bits<T> \{/u);
  assert.match(out, /same storage as a word\n {4}pub whole: u32,/u);
  assert.equal(translator.translate(out, 'rattle', 'rattle'), out);
  for (const bad of ['union Byte;', 'union Byte(u8);', 'union Byte {}']) {
    assert.throws(() => translator.toMeta(bad, 'rattle'), /union/u);
  }
});
