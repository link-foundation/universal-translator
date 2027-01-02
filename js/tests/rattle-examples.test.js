import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { signatureKey } from '../src/formal/rattle-blocks.js';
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
    'fn store(&self) { let own = Arc::make_mut(&mut self.shared); own.header.value = 1; }',
    'fn store(&mut self) { let own = Arc::make_mut(&self.shared); own.header.value = 1; }',
    'fn store(&self) { let item = self.map.entry(1).or_default(); *item = 1; }',
    'fn store(&self) { *self.latest.lock(1) = 1; }',
    'fn store(&self, Path(a): Path, a: u8) {}',
    'fn store(&mut self) { let item = self.map.entry(1).or_default(); item = 1; }',
    'fn store(&self, a: u8, a: u8) {}',
    'fn store(&self, (a, a): (u8, u8)) {}',
    'fn store(&self, (a, b): (u8, u8), b: u8) {}',
    'fn store(&self, (a, _): (u8, u8)) { a = 1; }',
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

it('keeps multiline rest patterns and closure destructuring', () => {
  stable(
    `fn camera(scene: Scene, point: Point, data: [u8; 2]) {
    let Scene {
        width,
        ..
    } = scene;
    let at = |Point { x, y }: Point| x + y;
    let pair = |[a, b]| a + b;
    draw(width, at(point), pair(data));
  }`,
    ['Scene { width, .. }', '|Point { x, y }: Point|', '|[a, b]|']
  );
});

it('keeps foreign function definitions separate from foreign declaration blocks', () => {
  stable(
    `extern "C" { fn input() -> u8; }
#[no_mangle]
unsafe extern "C" fn get() -> u8 { input() }
extern fn send(x: u8) { save(x); }`,
    ['extern "C" {', 'unsafe extern "C" fn get()', 'extern fn send(']
  );
});

it('retains comments between vector elements', () => {
  stable(
    `fn palette() {
    let mut colors = vec![
        red(),
        // Two blues
        blue(),
        /* and cyan */
        cyan(),
    ];
}`,
    ['red(),', '// Two blues', 'blue(),', '/* and cyan */', 'cyan()']
  );
});

it('keeps slice patterns in typed routine parameters', () => {
  stable('fn point([x, y, z]: [i16; 3]) -> Point { Point { x, y, z } }', [
    'fn point([x, y, z]: [i16; 3])',
    'Point { x, y, z }',
  ]);
});

it('retains nested conditions in a method with an else-if branch', () => {
  stable(
    `impl View {
    fn update(&mut self, x: bool, y: bool) {
      if x { self.start(); if y { self.end(); } } else if y { self.end(); }
    }
  }`,
    ['if x', 'self.start()', 'if y', 'self.end()', 'else']
  );
});

it('preserves pinned borrows', () => {
  stable(
    `pub fn tick(mut value: Task) {
    let mut done = false;
    done =
        poll(&pin mut value);
    show(&pin const value, done);
}`,
    ['poll(&pin mut value)', 'show(&pin const value, done)']
  );
});

it('preserves associated imports', () => {
  stable(
    `impl<const N: u8> Shelf<N> {
    ghost { from Room N use capacity, left };
    ghost { use Room N as current };
    fn spare(used: u8) -> u8
        requires { used ≤ capacity }
        ensures { result ≡ left used }
    { N - used }
}`,
    [
      'ghost { from Room N use capacity, left };',
      'ghost { use Room N as current };',
      'requires { used ≤ capacity }',
    ]
  );
});

it('preserves variant obligations', () => {
  stable(
    `pub enum Small<K: Key> {
    Known { value: K, ghost small: { K-Key.key_of value < 10 } },
    Other,
}`,
    ['Known { value: K, ghost small: { K-Key.key_of value < 10 } }', 'Other,']
  );
});

it('preserves standalone pinned borrow', () => {
  stable(`fn tick(mut task: Task) { poll(&pin mut task); }`, [
    'poll(&pin mut task)',
  ]);
});

it('preserves level parameter bounds', () => {
  stable(
    `pub struct Handler<level l, level m> where l >= m + 1, logic l { pub pointer: fn<m>(u8), }`,
    ['l >= m + 1', 'fn<m>(u8)']
  );
});

it('preserves braced level bounds', () => {
  stable(
    `pub fn check<level l, level m>(value: u8) -> u8 where l >= { m + 1 }, logic l { value }`,
    ['l >= {', 'm + 1']
  );
});

it('preserves leveled callables', () => {
  stable(
    `pub fn apply<level m, F: FnOnce<m>(u8) -> u8>(step: F, x: u8) -> u8 { step(x) }`,
    ['FnOnce<m>(u8) -> u8']
  );
});

it('preserves generic associated bindings', () => {
  stable(`struct Reader(Box<dyn for<'a> Lend<Item<'a> = Held<'a>> + Drop>);`, [
    "Lend<Item<'a> = Held<'a>>",
  ]);
});

it('preserves computed level arguments', () => {
  stable(
    `pub fn at_either<level a, level b>(handler: &Handler<{ max(a, b) }>) { let pointer = handler.pointer; pointer(1); }`,
    ['max(a, b)']
  );
});

it('keeps level names local to the declaration', () => {
  assert.throws(
    () =>
      translator.toMeta(
        'struct A<level l, level m> where l >= m, logic l {} struct B<level l> where l >= m, logic l {}',
        'rattle'
      ),
    /unknown method value/u
  );
});

it('preserves async method blocks', () => {
  stable(
    `impl Byte { fn get(&self) -> impl Future<Output = u8> { async move { *self } } }`,
    ['async move {', '*self']
  );
});

it('preserves guarded updates', () => {
  stable(
    `impl Sender { fn send(self, message: Message) { self.0.lock().message = Some(message); } }`,
    ['self.0.lock().message = Some(message);']
  );
});

it('preserves native string order', () => {
  stable(
    `#[inline(never)] fn is_less(left: &str, right: &str) -> bool { left < right }`,
    ['left < right']
  );
});

it('preserves closure contracts in methods', () => {
  stable(
    `impl Worker { fn work(&self) { thread::join(|| requires { self.ready } ensures { self.done } panics_only_if { ⊥ } { self.run() }, || requires { self.ready } { self.run() }, ); } }`,
    ['requires { self.ready }', 'panics_only_if { ⊥ }']
  );
});

it('preserves async block contracts', () => {
  stable(
    `#[partial] fn run_task(half: u8) -> u8 { run(async move
 requires { half + half < 2 ^ 8 }
 ensures { result ≡ half + half }
 { nothing().await; half + half }) }`,
    [
      'async move',
      'requires { half + half < 2 ^ 8 }',
      'ensures { result ≡ half + half }',
    ]
  );
});

it('preserves borrowing async contracts', () => {
  stable(
    `#[partial] fn run_task(half: u8) -> u8 { run(async ensures { result ≡ half } { half }) }`,
    ['async', 'ensures { result ≡ half }']
  );
});

it('rejects writes through arbitrary methods on an immutable receiver', () => {
  for (const call of ['get()', 'lock(message)', 'item_mut(1)', 'get_mut(1)?']) {
    const code = `impl Sender { fn send(self, message: Message) { self.0.${call}.message = Some(message); } }`;
    assert.throws(
      () => translator.translate(code, 'rattle', 'rattle'),
      /mutable receiver place/u
    );
  }
});

it('reads multiline match arms and let else', () => {
  stable(
    `fn select(x: Option<u8>) -> u8 {
    let Some(n) = x
    else { return 0; };
    match n
    {
        1
        | 2
        | 3
        => 4,
        _ => n,
    }
}`,
    ['let Some(n) = x else', '1 | 2 | 3 => 4']
  );
});

it('keeps nested tuple and borrowed record loop patterns', () => {
  stable(
    `fn visit(items: Entries, pairs: Pairs) {
    for &Entry { name, value } in items { use_entry(name, value); }
    for (index, (_, part)) in pairs { save(index, part); }
}`,
    ['for &Entry { name, value } in items', 'for (index, (_, part)) in pairs']
  );
});

it('retains integer widths after digit separators', () => {
  stable(
    `fn sizes(n: usize) -> Vec<usize> {
    let count = 1__2_3__usize;
    vec![0_usize; n + count]
}`,
    ['123usize', '0usize']
  );
});

it('escapes zero separately from Rust format braces', () => {
  stable(
    `pub fn head(prefix: String) -> Vec<u8> {
    (prefix + "\\0").into_bytes()
}`,
    ['\\u{0}']
  );
});

it('binds destructured method parameters', () => {
  stable(
    `impl Mapper {
    fn add(&self, (a, b): (u32, u32)) -> u32 { a + b }
    fn first(&self, [a, _]: [u32; 2]) -> u32 { a }
}`,
    ['(a, b): (u32, u32)', '[a, _]: [u32; 2]', 'a + b']
  );
});

it('retains record and rest closure patterns', () => {
  stable(
    `impl Mapper {
    fn visit(&self) {
        self.items().filter(|(first, ..)| first == self.key);
        self.entries().map(|Entry { id, .. }| id);
    }
}`,
    ['|(first, ..)|', '|Entry { id, .. }|']
  );
});

it('read import as a Rattle receiver', () => {
  stable(
    `pub fn name_of(import: &Import) -> &str { import.function().name().as_str() }`,
    ['import.function().name().as_str()']
  );
});

it('keep borrowed records and record valued closures inside methods', () => {
  stable(
    `impl Mapper {
  fn spawn(&mut self, x: u32) { stack::run(&mut Searching { value: x }, x); }
  fn start(&self, x: u32) -> Option<Listings> { self.ready().then(|| Listings { value: x }) }
}`,
    ['&mut Searching', '|| Listings']
  );
});

it('keep local statics and discard assignments inside methods', () => {
  stable(
    `impl Log {
  fn note(&self, name: &str) -> String { _ = self.changed.set(name.to_string()); has_changed(name) }
  fn missing(&self) -> &Term { static MISSING: Term = Term::Missing; &MISSING }
}`,
    ['_ = self.changed.set', 'static MISSING: Term', '&MISSING']
  );
});

it('preserve continue inside an ordinary method loop', () => {
  stable(
    `impl Index {
  fn insert(&mut self, n: u32) {
    let mut pos: u32 = 0;
    while pos < n {
      pos += 1;
      if pos % 2 == 0 { continue; }
      self.add(pos);
    }
  }
}`,
    ['continue;', 'self.add(pos)']
  );
});

it('keep unlabelled break values inside loop blocks', () => {
  stable(
    `fn next(values: &mut Values) -> u8 {
  let result = loop { match values.pop() {
    Some(v) => { tick(); break v; }
    None => break 0,
  } };
  result
}`,
    ['break v;', 'break 0']
  );
});

it('keep statements after standalone lexical scopes', () => {
  stable(
    `fn apply(data: &mut Data) { { let value = data.first(); read(value); } data.clear(); }`,
    ['let value = data.first();', 'data.clear();']
  );
});

it('retain aliases in let patterns', () => {
  stable(
    `fn pair(data: (u8, u8)) { let both @ (a, b) = data; log(both, a, b); }`,
    ['both @ (a, b)', 'log(both, a, b)']
  );
});

it('keep tuple struct patterns in method and closure arguments', () => {
  stable(
    `impl Reader {
    fn names(&self, Path(names): &Path) -> String { names.join(".") }
    fn head(&self, paths: &[Path]) -> usize { paths.iter().map(|Path(parts)| parts.len()).sum() }
}`,
    ['Path(names): &Path', 'names.join', '|Path(parts)| parts.len()']
  );
});

it('retain pattern guards inside method record initializers', () => {
  stable(
    `impl Context {
    fn new(id: usize) -> Context {
      let local = find(id);
      Context { ready: matches!(local, Some(it) if it.ready()) }
    }
}`,
    ['matches!', 'Some(it) if it.ready()']
  );
});

it('trace mutable results through map entries and shared pointer copies', () => {
  stable(
    `impl Map {
    fn note(&mut self, key: usize, value: usize) { let place = self.counts.entry(key).or_default(); *place = value.max(*place); }
    fn replace(&mut self, value: usize) { let own = Arc::make_mut(&mut self.shared); own.header.value = value; }
}`,
    ['*place = value.max(*place);', 'own.header.value = value;']
  );
});

it('allow stores through a freshly locked guard', () => {
  stable(
    `impl Log { fn mark(&self, value: usize) { *self.latest.kept.lock() = value; } }`,
    ['*self.latest.kept.lock() = value;']
  );
});

it('preserve comments before and between proof clauses', () => {
  stable(
    `impl Queue {
    fn next(&mut self) -> usize
        // Pending
        requires { true }
        // Index
        ensures ok { result < 4 }
    { 1 }
}
fn first() -> usize
    /* total */
    requires { true }
    // Returned value
    ensures { result < 2 }
{ 1 }`,
    [
      '// Pending\n        requires',
      '// Index\n        ensures',
      '/* total */\n    requires',
      '// Returned value\n    ensures',
    ]
  );
});

it('read associated generic calls after explicit type arguments', () => {
  stable(
    `fn call<'a>(x: &'a u8) {
    Holder::<'a>::take::<'_>(Holder(x), x);
    Held::<3>::more::<4, _>(0u8);
}`,
    ["Holder::<'a>::take::<'_>(Holder(x), x)", 'Held::<3>::more::<4, _>(0u8)']
  );
});

it('read projected types at the start of call arguments', () => {
  stable(`fn check<T: Deep>() { lasts::<<Far<T> as Deep>::Kept>() }`, [
    'lasts::<<Far<T> as Deep>::Kept>()',
  ]);
});

it('preserve generic path segments inside methods', () => {
  stable(
    `impl Holder {
    fn check(&self) {
        Held::<3>::more::<4, _>(self, 0u8);
        Held::<3>::take(self);
    }
}`,
    ['Held::<3>::more::<4, _>(self, 0u8);', 'Held::<3>::take(self);']
  );
});

it('preserve trailing comments in associated blocks', () => {
  stable(
    `impl Meter {
    fn read(&self) -> u8 { 1 } //
}
trait Empty { /* held */ }
fn next() {}`,
    ['    //\n}', '    /* held */\n}']
  );
});

it('preserve closing comments of modules and foreign declarations', () => {
  stable(
    `mod first {
    extern "C" { fn test(); // bound
    }
    /* end */
}`,
    ['    // bound\n}', '/* end */\n}']
  );
});

it('keep conjunctions grouped inside disjunctions on method readback', () => {
  stable(
    `impl Buffer {
    fn check(&self, bytes: &[Byte]) -> Result<(), Fault> {
        if !self.is_computing || bytes.len() == 8 && read_provenance(bytes) != Provenance::None {
            return Ok(());
        }
        self.check_numbers(bytes)
    }
}`,
    [
      '!self.is_computing || (bytes.len() == 8 && read_provenance(bytes) != Provenance::None)',
    ]
  );
});

it('preserve comments on fields and record updates', () => {
  stable(
    `fn make(x: u8, old: Point) -> Point {
    Point {
        // Horizontal
        x,
        /* vertical */ y: 2,
        // Others
        ..old
    }
}
fn origin() -> Point {
    Point { x: 0, // Axis
        y: 0, // Complete
    }
}`,
    [
      '// Horizontal\nx,',
      'vertical',
      '// Others\n..old',
      '// Axis\ny: 0',
      '// Complete\n',
    ]
  );
});

it('keep comments on nested conditional values', () => {
  stable(
    `impl Select {
    fn read(&self) -> u8 {
        let x = if self.a { 1 } else if self.b {
            // Next
            self.next()
        } else { 3 };
        x
    }
}`,
    ['// Next\n']
  );
});

it('retain comments around logical operators', () => {
  stable(
    `pub(super) fn check(a: bool, b: bool, c: bool) -> bool {
    if a
        // second condition
        && b || /* alternative */ c {
        return true;
    }
    // fallback
    false
}`,
    ['// second condition', '&& b', '||', '/* alternative */', '// fallback']
  );
});

it('preserve comments across operator precedence levels', () => {
  stable(
    `pub(super) fn change(x: i32, y: i32) -> i32 {
    let sum = x
        // add
        + y *
        // double
        2;
    // keep this separate
    sum
}`,
    ['// add', '+ y *', '// double', '// keep this separate']
  );
});

it('retain absolute paths to external calls and constants', () => {
  stable(
    `pub(super) fn bound(core: u8) -> u8 {
    let hi = ::core::u8::MAX;
    ::core::cmp::min(core, hi)
}`,
    ['::core::u8::MAX', '::core::cmp::min(core, hi)']
  );
});

it('distinguish path punctuation from string values', () => {
  stable(
    `pub(super) fn names() -> (&'static str, &'static str) {
    ("::", "<")
}`,
    ['"::"', '"<"']
  );
});

it('preserve lifetime and reference arguments in destructuring patterns', () => {
  stable(
    `pub(super) fn first<'a>(t: Two<'a, 'a>, other: Option<&'a u8>) -> &'a u8 {
    let Two::<'a, 'a>(x, _) = t;
    match other {
        Some::<&u8>(y) => y,
        None => x,
    }
}`,
    ["Two::<'a, 'a>(x, _)", 'Some::<&u8>(y)']
  );
});

it('keep type arguments on record patterns', () => {
  stable(
    `pub(super) fn item(t: Wrapped<u8>) -> u8 {
    let Wrapped::<u8> { item } = t;
    item
}`,
    ['Wrapped::<u8> { item }']
  );
});

it('distinguish generic enum paths from new bindings', () => {
  stable(
    `pub(super) fn some(x: Option<u8>) -> u8 {
    match x {
        Option::<u8>::Some(value) => value,
        Option::<u8>::None => 0,
    }
}`,
    ['Option::<u8>::Some(value)', 'Option::<u8>::None']
  );
});

it('requires a member between generic argument lists in a pattern', () => {
  assert.throws(
    () =>
      translator.toMeta(
        'pub(super) fn item(t: Wrapped<u8>) { let Wrapped::<u8>::<u8>(_) = t; }',
        'rattle'
      ),
    /expected pattern member/u
  );
});

it('retain higher ranked lifetimes on function pointers', () => {
  stable(
    `type Callback<'x> = for<'a, 'b> fn(&'a &'x u8, &'b u8) -> &'a u8;
struct Holder(for<'k> unsafe fn(&'k mut u8));
fn keep<'x>(f: Callback<'x>) -> for<'a, 'b> fn(&'a &'x u8, &'b u8) -> &'a u8 {
    let copy: for<'m> fn(&'m u8) -> &'m u8 = identity;
    f
}`,
    [
      "for<'a, 'b> fn(&'a &'x u8, &'b u8) -> &'a u8",
      "for<'k> unsafe fn(&'k mut u8)",
      "for<'m> fn(&'m u8) -> &'m u8",
    ]
  );
});

it('retain calling conventions on foreign function pointer types', () => {
  stable(
    `extern "C" fn double(x: u64) -> u64 { x + x }
pub static DOUBLE: extern "C" fn(u64) -> u64 = double;
type Release = unsafe extern "C-unwind" fn(*mut u8);
fn call(f: extern fn(u64) -> u64) -> u64 {
    let also: extern "C" fn(u64) -> u64 = f;
    also(1)
}`,
    [
      'extern "C" fn(u64) -> u64 = double',
      'unsafe extern "C-unwind" fn(*mut u8)',
      'f: extern fn(u64) -> u64',
      'also: extern "C" fn(u64) -> u64 = f',
    ]
  );
});

it('preserve pin placement on named and positional fields', () => {
  stable(
    `struct Holder<T> { pub pin contents: T, pin: u8 }
struct Wrapper<T>(pub pin T, pin);
enum Future<T> { Ready(pin T), Waiting { pin task: T } }`,
    [
      'pub pin contents: T',
      'pin: u8',
      '(pub pin T, pin)',
      'Ready(pin T)',
      'Waiting { pin task: T }',
    ]
  );
});

it('preserve trait bounds on opaque foreign types', () => {
  stable(`unsafe extern "Rust" { pub type Parts: Send + Sync; type Empty; }`, [
    'pub type Parts: Send + Sync;',
    'type Empty;',
  ]);
});

it('keep qualified variants in constant initializers', () => {
  stable(
    `enum Head { Function { binds: u8, is_unsafe: bool } }
const ANY: Head = Head::Function { binds: 0, is_unsafe: false };`,
    ['Head::Function { binds: 0, is_unsafe: false }']
  );
});

it('keep unsafe storage initialization blocks', () => {
  stable(`const VALUE: u8 = unsafe { dep::read() };`, [
    'unsafe {',
    'dep::read()',
  ]);
});

it('retain const blocks inside repeated static arrays', () => {
  stable(`static FLAGS: [Cell; N] = [const { Cell::new(0) }; N];`, [
    '[const {',
    'Cell::new(0)',
    '}; N]',
  ]);
});

it('keep scoped function declarations in storage closures', () => {
  stable(`const _: fn() = || { fn valid<T: Send>() {} valid::<Data>(); };`, [
    '|| {',
    'fn valid<T: Send>()',
    'valid::<Data>();',
  ]);
});

it('keep conditional returns inside match guards', () => {
  stable(
    `fn check(c: bool) -> u8 { match c { true if c || return 0 => 1, _ => 2 } }`,
    ['c || (return 0) => 1']
  );
});

it('preserve unit conditionals as closure bodies', () => {
  stable(
    `fn capture(p: (u8, u8)) { let _check = || if let (x, _) = p { use_it(x); }; }`,
    ['|| if let (x, _) = p {', 'use_it(x);']
  );
});

it('read conditional tests with nested branch expressions', () => {
  stable(
    `impl Control { fn check(&self, a: bool, b: bool) { if a && if b { a } else { !a } { self.visit(); } } }`,
    ['if a && (if b {', 'self.visit();']
  );
});

it('keep quoted control tokens in match arms', () => {
  stable(
    `fn choose(i: u8) -> &'static str { match i { 1 => return ")", 2 => "return", _ => "continue" } }`,
    ['return ")"', '2 => "return"', '_ => "continue"']
  );
});

it('preserve tuple and record constructor patterns in function inputs', () => {
  stable(
    `struct Pair(u8, u8);
struct Point { x: u8, y: u8 }
fn first(Pair(a, _): Pair, Point { x, .. }: Point) -> u8 { a + x }`,
    ['fn first(Pair(a, _): Pair, Point { x, .. }: Point)']
  );
});

it('preserve casts to locally declared aliases across closures', () => {
  stable(
    `type Shown<'a> = Box<dyn Show + 'a>;
fn project(x: u8) -> Shown<'static> { (|| Box::new(x) as Shown)() }`,
    ['Box::new(x) as Shown']
  );
});

it('keep contextual pin bindings distinct from parameters named pin', () => {
  stable(`fn hold(pin digit: u8, pin: u8) -> u8 { digit + pin }`, [
    'fn hold(pin digit: u8, pin: u8)',
  ]);
});

it('parse tuple variants without local item declarations', () => {
  stable(`fn payload(Pair(x, _): Pair) -> u8 { x }`, [
    'fn payload(Pair(x, _): Pair)',
  ]);
});

it('keep a match statement followed by another call on the same line', () => {
  stable(
    `fn guard(flag: bool) { match flag { true => say(1), _ => {} } say(2); }`,
    ['match flag', 'say(2);']
  );
});

it('retain identity casts of fixed length arrays', () => {
  stable(
    `fn same(lock: fn() -> (u8, [u8; 1]), f: fn([u8; 1])) { f(lock().1 as [u8; 1]); }`,
    ['lock().1 as [u8; 1]']
  );
});

it('keeps record literals grouped inside conditions', () => {
  stable(
    `fn run(x: Flag) { if x == (Flag::Here { ready: true }) { note(); } }`,
    ['(Flag::Here { ready: true })']
  );
});

it('keeps a parameter list after multiline generic bounds', () => {
  stable(
    `fn run<
    T: Drop,
>(x: T) -> T requires { Valid x } { x }`,
    ['fn run<T: Drop>(x: T)']
  );
});

it('preserves the case of mutable pattern names', () => {
  stable(
    `fn save(value: u8) requires { Valid value } { let mut VALUE = value; use_one(VALUE); }`,
    ['let mut VALUE = value;', 'use_one(VALUE)']
  );
});

it('retains the else block of an untyped binding', () => {
  stable(`fn check() { let item = 0u8 else { return }; }`, [
    'let item = 0u8 else',
  ]);
});

it('protects proof terms in a nested method function', () => {
  stable(
    `impl Term { fn act(&mut self) { fn take(x: u8) ensures { result ≤ x } { finish(x); } take(2); } }`,
    ['ensures { result ≤ x }']
  );
});

it('keeps standalone proof terms inside methods', () => {
  stable(
    `impl Term { fn act(&self) { prove! { (count ≡ 1) × (count ≡ 1) }; finish(); } }`,
    ['prove! { (count ≡ 1) × (count ≡ 1) };']
  );
});

it('checks nested proof boundaries in method bodies', () => {
  stable(
    'impl Term { fn act(&self) { if active() { prove! { valid { x } }; send(); } } }',
    ['prove! { valid { x } };', 'send();']
  );
  for (const proof of ['prove! {};', 'prove! { x }', 'let y = prove! { x };']) {
    assert.throws(() =>
      translator.toMeta(`impl Term { fn check(&self) { ${proof} } }`, 'rattle')
    );
  }
});

it('resolves only aliases declared in the current unit', () => {
  const code = 'type Listed = u8;\nfn project(x: u16) -> u8 { x as Listed }';
  translator.toMeta(code, 'rattle');
  assert.throws(() =>
    translator.toMeta(code.replace('type Listed', 'type Other'), 'rattle')
  );
});

it('does not resolve casts through renamed, nested or wildcard imports', () => {
  for (const clause of [
    'use mir::{Local as Renamed, Other};',
    'use mir::*;',
    'mod hidden { use mir::Local; }',
    '// use mir::Local;',
  ]) {
    assert.throws(
      () =>
        translator.toMeta(
          `${clause}\npub fn number(n: usize) -> usize requires { n < 32 } { n as Local }`,
          'rattle'
        ),
      /Unsupported Rattle conversion/u
    );
  }
});

it('updates a named field through an indexed mutable view', () => {
  stable(
    `impl Tables { fn set(&mut self, n: usize) { self.row(n).flag = true; let cell = self.cells.item_mut(n); cell.value += 2; } }`,
    ['self.row(n).flag = true;', 'cell.value += 2;']
  );
});

it('follows a fallible mutable lookup', () => {
  stable(
    `impl Tables { fn set(&mut self, n: usize) -> Option<()> { self.rows.get_mut(n)?.flag = true; Some(()) } }`,
    ['self.rows.get_mut(n)?.flag = true;']
  );
});

it('projects either of two mutable references', () => {
  stable(
    `impl Tables { fn choose(&mut self, first: bool) { let cell = if first { &mut self.left } else { &mut self.right }; cell.flag = true; } }`,
    ['cell.flag = true;']
  );
});

it('accepts an awaited call as a statement', () => {
  stable(
    `impl Task { async fn turn(&mut self) { pause().await; self.done = true; } }`,
    ['pause().await;']
  );
});

it('keeps forward function pointers in constants', () => {
  stable(`const STEP: Option<fn()> = Some(step); fn step() {}`, ['Some(step)']);
});

it('uses grouped and renamed function imports in methods', () => {
  stable(
    `use crate::ops::{convert, reset as clear}; impl Table { fn setup(&mut self) { self.set(convert, clear); } }`,
    ['self.set(convert, clear);']
  );
});

it('reads borrowed closures in static arrays', () => {
  stable(
    `fn double(n: u8) -> u8 { n * 2 } static F: [&(dyn Fn(u8) -> u8 + Sync); 2] = [&|n| n + 1, &double];`,
    ['&double']
  );
});

it('reads inline const repeat values in methods', () => {
  stable(`impl T { fn new() -> [u8; 4] { [const { 1 }; 4] } }`, ['const {']);
});

it('reads a record pattern on a new line after a colon', () => {
  stable(
    `fn look(value: Entry) -> u8 { if let Entry { head:
 Item::Byte { n }, .. } = value { return n; } 0 }`,
    ['head: Item::Byte']
  );
});

it('keeps separators in array type lengths', () => {
  stable(
    `struct Page { data: [u8; 10_001] } static TABLE: [u8; 10_001] = [0; 10_001];`,
    ['[u8; 10_001]']
  );
});

it('preserves closing comments after a trailing array comma', () => {
  stable(
    `pub fn bytes() -> Vec<u8> { vec![1, // first
2, // last
] }`,
    ['// first', '// last']
  );
});

it('keeps comments in otherwise empty arrays', () => {
  stable(
    `pub fn empty() -> Vec<u8> { vec![ // empty
] }`,
    ['// empty']
  );
});

it('retains borrowed vectors in contracts', () => {
  stable(
    `pub fn size(values: &Vec<i64>) -> usize ensures { result ≡ values.len } { values.len() }`,
    ['& Vec<i64>']
  );
});

it('keeps entry validation for recursion, qualified calls and quoted names', () => {
  for (const body of ['other::main()', 'task.main()', '"main()"']) {
    assert.throws(
      () =>
        translator.toMeta(
          `fn f() { ${body}; } fn main() -> i64 { main() }`,
          'rattle'
        ),
      /main must return u8/u
    );
  }
});

it('preserves module calls to a helper named main', () => {
  stable(
    `pub fn build() -> Job { main() }
fn main() -> Job { Job::new() }`,
    ['fn main() -> Job', 'main()']
  );
});

it('keeps a builder named main with inputs', () => {
  stable(
    `fn main(n: usize) -> Jobs { Jobs::new(n) }
pub fn build() -> Jobs { main(4) }`,
    ['fn main(n: usize) -> Jobs', 'main(4)']
  );
});

it('keeps calls before the final value of a conditional branch', () => {
  stable(
    `impl Encoder {
 fn word(&mut self, n: u64) -> Source {
  if n < 10 { Imm(n) } else { self.emit(n); Reg(n) }
 }
}`,
    ['self.emit(n);', 'Reg(n)']
  );
});

it('preserves nested statements inside returning branches', () => {
  stable(
    `impl Slots {
 fn next(self, bit: u32, end: &mut End) -> u32 {
  if bit < 32 {
   let n = self.start + bit;
   if n == end.idx { end.idx += 1; }
   n
  } else { 0 }
 }
}`,
    ['end.idx += 1;']
  );
});

it('accepts a trailing await for an async unit method', () => {
  stable(`impl Sink { async fn flush(&self) { self.0.flush().await } }`, [
    'self.0.flush().await',
  ]);
});

it('emits generic calls on qualified trait methods', () => {
  stable(`pub fn read<T, U>() { <T as Right>::with::<U>(); }`, [
    '<T as Right>::with::<U>()',
  ]);
});

it('emits const arguments after qualified array methods', () => {
  stable(`pub fn size() -> usize { <[u8; 3] as Measure>::width::<7>() }`, [
    '<[u8; 3] as Measure>::width::<7>()',
  ]);
});

it('distinguishes singleton tuples and array sizes in contract signatures', () => {
  assert.notEqual(signatureKey('fnf()->(T,)'), signatureKey('fnf()->(T)'));
  assert.notEqual(
    signatureKey('fnf()->(Pair<T,U>,)'),
    signatureKey('fnf()->(Pair<T,U>)')
  );
  assert.notEqual(signatureKey('fnf(xs:[T;2])'), signatureKey('fnf(xs:[T;3])'));
});

it('keeps multi element tuple return types with a final comma', () => {
  stable(`pub fn pair(x: T, y: U) -> (T, U,) ensures { true } { (x,y) }`, [
    '-> (T, U)',
  ]);
});

it('preserves trait object names in array parameters', () => {
  stable(
    'pub fn each_pass(parents: [&dyn Parent; 2], flag: bool) -> u32 { 0 }',
    ['parents: [&dyn Parent; 2]']
  );
  stable('pub fn borrow(parents: &mut [&dyn Parent]) {}', [
    'parents: &mut [&dyn Parent]',
  ]);
});

it('preserves array arguments with wide separated extents', () => {
  stable(
    `pub fn as_slice(array: &[(); 5_000_000_000]) -> &[()] ensures { true } { array }`,
    ['5000000000']
  );
});

it('converts a named array extent to usize', () => {
  stable(`struct Links { data: [u8; MAX_LINKS as usize] }`, [
    '[u8; MAX_LINKS as usize]',
  ]);
});

it('retains comments before constructor fields', () => {
  stable(
    `impl Config { fn new(flag: bool) -> Config { Config {
 // stored flag
 flag,
 /* default size */ size: 0
} } }`,
    ['// stored flag', '/* default size */']
  );
});

it('preserves comments before intermediate boolean operators', () => {
  stable(
    `impl Choice { fn ok(&self) -> bool { self.ready
 // another condition
 && self.live && self.allowed } }`,
    ['// another condition']
  );
});

it('keeps higher ranked lifetimes on function casts', () => {
  stable(`pub fn send() { call(copied as for<'b> fn(&'b u8) -> &'b u8); }`, [
    "for<'b> fn(",
  ]);
});

it('preserves pinned local patterns and plain variables named pin', () => {
  stable(
    `pub fn hold(value: u8) {
    let pin = value;
    let pin mut kept = pin;
    consume(&pin mut kept);
}
pub struct Rack;
impl Rack {
    pub fn store(self, value: u8) {
        let pin mut next = value;
        consume(&pin mut next);
    }
}`,
    ['let pin = value;', 'let pin mut kept = pin;', 'let pin mut next = value;']
  );
});

it('separates a labelled block from a following dereference', () => {
  stable(
    `fn put(target: &mut u8, value: u8) {
    'raw: { observe(value); }
    *target = value;
}
pub struct Lock;
impl Lock {
    pub fn check(&self) {
        'block: { self.read(); }
    }
}`,
    ["'raw: {", '*target = value;', "'block: {", 'self.read();']
  );
});

it('keeps trailing unit calls inside a guarded method', () => {
  stable(
    `trait Step { fn step(&self); }
impl Step for u8 {
    fn step(&self) {
        if *self > 0 { stride(&(*self - 1)) }
    }
}`,
    ['stride(&(*self - 1))']
  );
});

it('writes through a projected mutable reference after a move', () => {
  stable(
    `pub struct Task;
impl Task {
    pub fn take(mut number: u8) {
        let pair = (&mut number, String::new());
        drop(pair.1);
        *pair.0 = 1;
    }
}`,
    ['*pair.0 = 1;']
  );
});

it('limits tuple write permission to dereferencing the borrowed element', () => {
  for (const target of ['*pair.1', 'pair.0', '*pair.2']) {
    const code = `impl Task { fn take(mut n: u8, m: u8) {
        let pair = (&mut n, &m);
        ${target} = 1;
    } }`;
    assert.throws(() => translator.toMeta(code, 'rattle'), /mutable receiver/u);
  }
});

it('allows an ordinary Rattle function named echo with const arguments', () => {
  stable(`pub fn call(x: u8) { echo::<2>(&x); }`, ['echo::<2>(&x);']);
});

it('accepts signed integers in match alternatives and range bounds', () => {
  stable(
    `pub fn is_failure(x: isize) -> u8 {
    match x {
        -1 | -2 => 1,
        -4..=-3 => 2,
        _ => 0,
    }
}`,
    ['-1 | -2', '-4..=-3']
  );
});

it('keeps associated constants after generic arguments in aggregate initializers', () => {
  stable(
    `pub const PAIR: (u8, u8) = NonZero::<u8>::PAIR;
pub const LIMITS: [usize; 2] = [NonZero::<usize>::MIN, NonZero::<usize>::MAX];`,
    ['NonZero::<u8>::PAIR', 'NonZero::<usize>::MIN', 'NonZero::<usize>::MAX']
  );
});

it('keeps tuple storage containing branch and unsafe block expressions', () => {
  stable(
    `pub const BOTH: (u8, u8) = (1, if X { 1 } else { 2 });
pub static FLAGS: (Cell, Code) = (Cell::new(0), unsafe { Code::new(2) });`,
    ['if X', 'unsafe {', 'Code::new(2)']
  );
});

it('ignores Unicode escape braces when choosing the constructor grammar', () => {
  stable(
    `impl Peer {
    pub const fn local() -> Peer {
        Peer { marks: Some((['a'], 0xd800)) }
    }
}`,
    ['0xd800']
  );
});

it('keeps local foreign declarations scoped to their Rattle routine', () => {
  stable(
    `pub fn f() -> u8 {
    unsafe extern "Rattle" {
        #[total]
        safe fn never() -> !;
    }
    never()
}`,
    ['unsafe extern "Rattle" {', 'safe fn never() -> !;', 'never()']
  );
});

it('parenthesizes a record receiver in an if let condition', () => {
  stable(
    `pub fn read(test: u8) -> u8 {
    if let Way::When { test: other } = (Way::When { test }).not() {
        return other;
    }
    0
}`,
    ['(Way::When { test }).not()']
  );
});

it('keeps casts to types imported from a group', () => {
  stable(
    `use mir::{FunctionRef, Local, Statement};
pub fn number(n: usize) -> Local requires { n < 32 } { n as Local }`,
    ['n as Local']
  );
});

it('keeps casts to the local name of a renamed import', () => {
  stable(
    `use mir::Local as Index;
fn number(n: usize) -> Index { n as Index }`,
    ['n as Index']
  );
});

it('keeps mutable owned values returned by builder methods', () => {
  stable(
    `impl Report { fn record(&self) { let mut result = Failure::new(self.span).counted_from(self.start); result.bodies = self.bodies.clone(); } }`,
    [
      'let mut result = Failure::new(self.span).counted_from(self.start);',
      'result.bodies = self.bodies.clone();',
    ]
  );
});
