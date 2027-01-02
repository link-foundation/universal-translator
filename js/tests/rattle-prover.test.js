import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { signatureKey } from '../src/formal/rattle-blocks.js';
import { createTranslator } from '../src/index.js';

const translator = createTranslator();

function stable(code) {
  const output = translator.translate(code, 'rattle', 'rattle');
  assert.equal(translator.translate(output, 'rattle', 'rattle'), output);
  return output;
}

it('keeps AnTT imports inside the module and impl where each name is bound', () => {
  const code = `mod low {
    ghost { from A use Fits };
    impl Row {
        ghost { from B {1} use Fits };
        member!(first);
        member!(second);
    }
    fn good(n: u8) requires { Fits n } {}
}`;
  const output = stable(code);
  const { ghosts, structures } = translator.toMeta(output, 'rattle').rattle;
  assert.deepEqual(ghosts, []);
  const [local, impl, method] = structures[0].members;
  assert.equal(local.term, 'from A use Fits');
  assert.equal(impl.members[0].term, 'from B {1} use Fits');
  assert.deepEqual(
    impl.members
      .slice(1)
      .map((item) => [item.kind, item.name, item.tokens.join('')]),
    [
      ['RattleMacroItem', 'member', '(first)'],
      ['RattleMacroItem', 'member', '(second)'],
    ]
  );
  assert.equal(method.conditions[0].term, 'Fits n');
  assert.throws(
    () => translator.translate(code, 'rattle', 'rust'),
    /cannot preserve AnTT/u
  );
  for (const invalid of ['ghost {};', 'ghost { use A }', 'member!(broken;']) {
    assert.throws(() => translator.toMeta(`mod m { ${invalid} }`, 'rattle'));
  }
});

it('preserves the qualifiers of nested functions without rewriting them as closures', () => {
  for (const qualifier of ['async', 'const', 'unsafe']) {
    const output = stable(`fn outer() { ${qualifier} fn one() -> u8 { 1 } }`);
    assert.ok(output.includes(`${qualifier} fn one() -> u8`));
  }
});

it('distinguishes lower-case record shorthand from a control-flow body', () => {
  const code = `struct row { item: u8 }
fn row(item: u8) -> row ensures { result.item ≡ item } { row { item } }
fn choose(ok: bool) -> u8 { if ok { 1 } else { 0 } }`;
  const output = stable(code);
  assert.ok(output.includes('\n    row { item }\n}'));
  assert.match(output, /if ok \{\s*1\s*\} else \{\s*0\s*\}/u);
});

it('preserves the single return goal and local slots of proved tail blocks', () => {
  const output = stable(`fn select(ok: bool) -> u8 ensures { result ≤ 2 } {
    if ok { 1 } else if ready() { return 2; } else { 0 }
}
fn read(p: *const u8) -> u8 ensures { result ≤ 255 } {
    unsafe { let x = *p; x }
}`);
  assert.match(output, /if ok \{\s*1\s*\} else if ready\(\) \{\s*return 2;/u);
  assert.match(output, /else \{\s*0\s*\}/u);
  assert.match(output, /\{\s*unsafe \{\s*let x = \*p;\s*x\s*\}\s*\}/u);
  assert.equal(output.match(/\breturn\b/gu)?.length, 1);
});

it('keeps implicit slice coercions in the return place used by AnTT', () => {
  const output = stable(`pub const fn from_ref<T>(item: &T) -> &[T]
    ensures { result.now ≡ [ item.now ] }
{
    RefSlice { start: unsafe { intrinsics::retype(item) }, len: 1 }
}
pub const fn from_mut<T>(item: &mut T) -> &mut [T]
    ensures before { result.old ≡ [ item.old ] }
    ensures after { result.new ≡ [ item.new ] }
{
    array_of_one(item)
}`);
  assert.match(output, /\{\s*RefSlice \{ start: unsafe \{/u);
  assert.match(output, /\{\s*array_of_one\(item\)\s*\}/u);
  assert.doesNotMatch(output, /\breturn\b/u);
});

it('preserves defaults and shift operators in generic array types', () => {
  const code = `struct Clock<const HOURS: u32 = 12>(u32);
type Board<const ROWS: usize = { 2 * 4 }, const COLS: usize = ROWS> = [[u8; COLS]; ROWS];
`;
  assert.equal(stable(code), code);
  for (const length of ['16 << 20', '32 >> 1']) {
    const header = `pub fn keep(x: Box<[u8; ${length}]>) -> Box<[u8; ${length}]>`;
    assert.ok(stable(`${header} { x }`).startsWith(header));
  }
});

it('leaves the result of strict mixed-sign arithmetic discarded', () => {
  const statement = 'let _ = u8::MAX.strict_add_signed(1);';
  assert.ok(stable(`fn main() { ${statement} }`).includes(statement));
});

it('keeps the preamble, type macros and associated type bindings', () => {
  const preamble = '\uFEFF#!/usr/bin/env run "/*\n// header\n\n';
  const output = stable(`${preamble}type List = [u8; count!()];
fn check(f: &dyn Family<Of<u8> = u8>) {}`);
  assert.ok(output.startsWith(preamble));
  assert.ok(output.includes('[u8; count!()]'));
  assert.ok(output.includes('Family<Of<u8> = u8>'));
});

it('keeps async closures, finalizers and numbered tuple fields', () => {
  const output = stable(`#![dialect(Rust)]
struct Pair(u8, u8);
fn run(p: Pair) {
    let Pair { 0: x, 1: y } = p;
    let f = async move |n: u8| n;
    do { work(); } finally { done(); }
    let _ = Pair { 1: x, 0: y };
}`);
  assert.ok(output.includes('Pair { 0: x, 1: y }'));
  assert.ok(output.includes('Pair { 1: x, 0: y }'));
  assert.ok(output.includes('async move |n: u8| n'));
  assert.match(output, /do \{\s*work\(\);\s*\} finally \{\s*done\(\);/u);
});

it('allows field updates through a pinned mutable receiver only', () => {
  const code = 'impl Counter { fn step(self: Pin<&mut Self>) { self.0 = 1; } }';
  assert.ok(stable(code).includes('self.0 = 1;'));
  assert.throws(() => stable(code.replace('&mut', '&')), /mutable receiver/u);
});

it('preserves empty crate argument lists and assigned string values', () => {
  const prefix = '#![edition = "2026"]\n#![targets()]\n';
  const output = stable(`${prefix}fn main() -> u8 { 0 }`);
  assert.ok(output.startsWith(prefix));
  for (const bad of ['#![edition = 2026]', '#![targets(,)]']) {
    assert.throws(() => translator.toMeta(`${bad}\nfn main() {}`, 'rattle'));
  }
});

it('keeps macro calls in parameter, let, tuple and match patterns', () => {
  for (const fragment of [
    'fn f(bind!(): u8) {}',
    'fn f(n: u8) { let bind!() = n; }',
    'fn f(pair: (u8, u8)) { let (rest!(), last) = pair; }',
    'fn f(n: u8) -> u8 { match n { pat!() => 1, _ => 0 } }',
  ]) {
    const output = stable(`#![dialect(Rust)]\n${fragment}`);
    assert.ok(output.includes(fragment.match(/\w+!\(\)/u)[0]));
  }
});

it('keeps macro arguments separate from local bindings and proof obligations', () => {
  const output = stable(
    'fn run() { ignore! { let x = 2; prove! { true }; } let y = 3; prove! { True }; }'
  );
  assert.ok(output.includes('ignore!{ let x = 2; prove! { true }; }'));
  const [routine] = translator.toMeta(output, 'rattle').rattle.routines;
  assert.deepEqual(
    routine.locals.map(({ name }) => name),
    ['y']
  );
  assert.deepEqual(
    routine.proofs.map(({ term }) => term),
    ['True']
  );
});

it('preserves shift assignments in a method with a precondition', () => {
  const code =
    'struct Bits { value: u8 } impl Bits { fn step(&mut self, n: u8) requires { True } { self.value <<= n; self.value >>= n; } }';
  const output = stable(code);
  assert.ok(output.includes('requires { True }'));
  assert.ok(output.includes('self.value <<= n;\n        self.value >>= n;'));
  for (const invalid of [
    code.replace('&mut self', '&self'),
    code.replace('<<=', '< <='),
    code.replace('>>=', '>> ='),
  ]) {
    assert.throws(() => translator.translate(invalid, 'rattle', 'rattle'));
  }
});

it('checks direct writes through shared receivers in methods with inline proofs', () => {
  for (const update of [
    'self.value <<= n',
    'self.0 = n',
    'self.bytes[0] = n',
    '(self.a, self.b) = (n, n)',
  ]) {
    const code = `impl Bits { fn step(&self, n: u8) { prove! { True }; if true { ${update}; } } }`;
    assert.throws(
      () => translator.translate(code, 'rattle', 'rattle'),
      /mutable receiver place/u
    );
    assert.ok(stable(code.replace('&self', '&mut self')).includes(update));
  }
  for (const receiver of ['self: &Self', 'self: Pin<&Self>']) {
    const code = `impl Bits { fn step(${receiver}) { prove! { True }; self.value = 1; } }`;
    assert.throws(
      () => translator.translate(code, 'rattle', 'rattle'),
      /mutable receiver place/u
    );
    assert.ok(
      stable(code.replace('&Self', '&mut Self')).includes('self.value = 1;')
    );
  }
  const output = stable(
    'impl Bits { fn copy(&self, out: &mut u8) { prove! { True }; *out = self.value; } }'
  );
  assert.ok(output.includes('*out = self.value;'));
});

it('rejects comments alone in clauses, invariants and inline proof goals', () => {
  for (const code of [
    'fn f(x: i64) -> i64 ensures { /* no claim */ } { x }',
    'struct Data { x: u8, ghost proof: { {- } -} -- missing\n } }',
    'fn f(x: i64) -> i64 { prove! { -- missing\n }; x }',
    'impl Data { fn check(&self) { prove! { {- missing -} }; } }',
  ]) {
    assert.throws(
      () => translator.toMeta(code, 'rattle'),
      /empty AnTT proposition/u,
      code
    );
  }
  const clause = 'ensures { {- } -} result ≡ x }';
  assert.ok(stable(`fn f(x: i64) -> i64 ${clause} { x }`).includes(clause));
});

it('preserves nested Rattle comments around declarations and executable bodies', () => {
  const note = '/* outer /* λ */ } /* inner */ end */';
  assert.equal(stable(note).trim(), note);
  for (const code of [
    `${note} pub struct Data { x: u8 }`,
    `pub struct Data { x: u8 } ${note}`,
    `fn f(x: i64) -> i64 ensures { result ≡ x } { ${note} x }`,
  ]) {
    assert.ok(stable(code).includes(note));
  }
  assert.throws(
    () =>
      translator.toMeta(
        '/* open /* inner */ pub struct Data { x: u8 }',
        'rattle'
      ),
    /unclosed block comment/u
  );
});

it('distinguishes nested AnTT comments and quoted delimiters from executable tokens', () => {
  const note = '{- λ {- nested -} } -}';
  const clause = `ensures {\n    -- }\n    ${note} result ≡ x\n}`;
  assert.ok(stable(`fn f(x: i64) -> i64 ${clause} { x }`).includes(clause));
  for (const code of [
    `impl Data { ghost value = { ${note} x }; }`,
    `trait A { ghost value: { Nat } = { ${note} x }; }`,
  ]) {
    assert.ok(stable(code).includes(note));
  }
  for (const term of [`${note} x`, '"{-" ≡ «}»', 'x--y ≡ x']) {
    const proof = `prove! { ${term} };`;
    assert.ok(stable(`impl Data { fn f(&self) { ${proof} } }`).includes(proof));
  }
  for (const code of [
    `fn f(x: i64) -> i64 ensures { ${note} } { x }`,
    `fn f(x: i64) -> i64 { prove! { ${note} }; x }`,
    `struct Data { x: u8, ghost proof: { ${note} } }`,
  ]) {
    assert.throws(
      () => translator.toMeta(code, 'rattle'),
      /empty AnTT proposition/u
    );
  }
  assert.throws(
    () =>
      translator.toMeta(
        'fn f() requires { {- open {- closed -} } {}',
        'rattle'
      ),
    /unclosed block comment/u
  );
});

it('preserves the declared exit alias and never type on Rattle main', () => {
  for (const [code, signature] of [
    ['type Status = u8; fn main() -> Status { 7 }', 'Status'],
    ['type A = B; type B = u8; fn main() -> A { 0 }', 'A'],
    ['fn main() -> ! { abort() }', '!'],
  ]) {
    const out = stable(code);
    assert.ok(out.includes(`fn main() -> ${signature}`));
    assert.equal(
      translator.toMeta(out, 'rattle').main.returnType,
      `source:${signature}`
    );
  }
  assert.throws(
    () => translator.translate('fn main() -> ! { abort() }', 'rattle', 'rust'),
    /cannot preserve/u
  );
  assert.throws(
    () =>
      translator.toMeta(
        'type ExitCode = ExitCode; fn main() -> ExitCode { 7 }',
        'rattle'
      ),
    /main must return u8/u
  );
  for (const definitions of [
    'type Status = i64;',
    'type Status = Other; type Other = Status;',
    'mod nested { type Status = u8; }',
    'use another::Status;',
  ]) {
    assert.throws(
      () =>
        translator.toMeta(`${definitions} fn main() -> Status { 7 }`, 'rattle'),
      /main must return u8/u
    );
  }
});

it('checks writes through a by-value reference receiver against its impl', () => {
  const code =
    'impl Bump for &mut u8 { fn step(self) -> u8 { *self += 1; *self } }';
  const out = stable(code);
  assert.ok(out.includes('fn step(self) -> u8'));
  assert.ok(out.includes('*self += 1;'));
  for (const invalid of [
    code.replace('&mut u8', '&u8'),
    code.replace('&mut u8', 'u8'),
    code.replace('*self += 1', 'self = 1'),
    code.replace('step(self)', 'step(&self)'),
    'impl Set for &u8 { fn step(self) { prove! { True }; *self = 1; } }',
    'impl Set for &u8 { fn step(mut self) { *self = 1; } }',
    'impl Set for &[u8] { fn step(self) { self[0] = 1; } }',
  ]) {
    assert.throws(
      () => translator.toMeta(invalid, 'rattle'),
      /mutable receiver place/u
    );
  }
});

it('accepts an assignment as the unit result of a Rattle method', () => {
  const code = 'impl Item { fn set(&mut self, x: u8) { self.key = x } }';
  assert.ok(stable(code).includes('self.key = x;'));
  for (const invalid of [
    code.replace('&mut self', '&self'),
    code.replace('x: u8)', 'x: u8) -> u8'),
    code.replace('= x }', '= x self.key = 1 }'),
  ]) {
    assert.throws(() => translator.toMeta(invalid, 'rattle'));
  }
});

it('keeps native move closures without injecting Rust reference counting', () => {
  const code =
    'fn keep() { let mut slot = None; slot = Some(move || { let _held = slot; }); }';
  const out = stable(code);
  assert.ok(out.includes('Some(move || {'));
  assert.ok(!out.includes('std::rc::Rc'));
});

it('keeps function pointer parameters distinct from singleton tuple types', () => {
  const code = 'async fn pick<T>() -> fn(T,) -> T { |it| it }';
  assert.ok(stable(code).includes('-> fn(T) -> T'));
  assert.notEqual(signatureKey('fn((T,))'), signatureKey('fn((T))'));
});

it('preserves case and underscores shared by Rattle proofs and executable names', () => {
  const code =
    'fn keepID_5(inputID: u8) -> u8 ensures { result ≡ inputID } { inputID } fn run() -> u8 { keepID_5(1) }';
  const out = stable(code);
  assert.ok(out.includes('fn keepID_5(inputID: u8)'));
  assert.ok(out.includes('keepID_5(1)'));
  assert.ok(out.includes('\n    inputID\n}'));
});

it('preserves local imports, mutable parameters and labeled constant blocks', () => {
  const code = `const CODE: u8 = 'done: { break 'done 7 };
mod demo { fn go() { use m::{foo, bar}; foo(); } }
fn show(name: String, mut text: String) -> String {
    let lent = &mut text;
    format!("{} {}", name, lent)
}`;
  const out = stable(code);
  for (const part of [
    "break 'done 7;",
    'fn go() {\n        use m::{foo, bar};',
    'name: String, mut text: String',
    'let lent = &mut text;',
  ]) {
    assert.ok(out.includes(part), out);
  }
});

it('keeps open Rattle iterator bounds distinct from the loop body', () => {
  for (const range of ['..3', '..=3', '2..', '..', '2..5']) {
    const code = `fn go() { for _ in ${range} { break; } }`;
    assert.ok(stable(code).includes(`for _ in ${range} {`));
  }
  assert.throws(() =>
    translator.toMeta('fn go() { for _ in ..= {} }', 'rattle')
  );
});

it('uses only levels in scope when reading a method bound', () => {
  const code = 'impl<level m> Held<m> { fn check<level n>() where n >= m {} }';
  assert.ok(stable(code).includes('n >= m,'));
  assert.throws(
    () =>
      translator.toMeta(
        code.replace('impl<level m> Held<m>', 'impl Held'),
        'rattle'
      ),
    /unknown method value/u
  );
});
