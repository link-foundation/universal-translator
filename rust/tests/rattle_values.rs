//! Round trips for Rattle values and typed function bodies.
use universal_translator::{Options, Translator};

#[test]
fn nested_lifetimes_and_raw_pointer_qualifiers() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Wrap<T>(T);
fn variant<'a>(long: Wrap<&'static u8>) -> Wrap<&'a u8> { long }
fn pass(p: *const u8) -> *const u8 { p }
fn nested(p: Wrap<&mut u8>) -> Wrap<&mut u8> { p }"#,
    );
    for part in [
        "long: Wrap<&'static u8>",
        "p: *const u8) -> *const u8",
        "p: Wrap<&mut u8>) -> Wrap<&mut u8>",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn unsafe_callable_types() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"type Step = unsafe fn(u8) -> u8;
struct Pair([unsafe fn(u8) -> u8; 2]);"#,
    );
    for part in [
        "type Step = unsafe fn(u8) -> u8;",
        "struct Pair([unsafe fn(u8) -> u8; 2]);",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn scoped_block_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn next(p: *mut u8, slots: &[u8]) -> u8 {
    let n = unsafe { p.read() };
    slots[{ let i = n as usize; i }]
}"#,
    );
    for part in [
        "unsafe {",
        "p.read()\n",
        "slots[{",
        "let i = (n as usize);",
        "i\n",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn explicit_receiver() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"trait Run { unsafe fn run(self: Box<Self>, next: u8); }
struct Job;
impl Run for Job { unsafe fn run(self: Box<Self>, next: u8) {} }"#,
    );
    for part in [
        "unsafe fn run(self: Box<Self>, next: u8);",
        "unsafe fn run(self: Box<Self>, next: u8) {",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn function_qualifiers_and_owned_receivers() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"pub const STEP: u8 = 1;
pub const fn step() -> u8 { STEP }
pub async fn wait() -> u8 { step() }
struct Job(u8);
impl Job {
   async fn run(mut self) -> u8 { self.0 += 1; self.0 }
}"#,
    );
    for part in [
        "pub const STEP: u8 = 1;",
        "pub const fn step()",
        "pub async fn wait()",
        "async fn run(mut self) -> u8",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn wildcard_args() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out =
        translate(r#"pub const fn size<T>(_: &T, __: u8) -> usize { std::mem::size_of::<T>() }"#);
    assert!(out.contains("fn size<T>(_: & T, __: u8)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn const_lengths() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Counts([u8; COUNTERS.len()]);
struct Room([u8; settings::WIDTH]);"#,
    );
    for part in ["[u8; COUNTERS.len()]", "[u8; settings::WIDTH]"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn reference_and_unsafe_function_casts() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn is_byte<T: Any>(value: &T) -> bool { (value as &dyn Any).is::<u8>() }
fn cast() { let f = run as unsafe fn(u8) -> u8; let erased = Box::new(1) as Box<dyn Any>; }
impl Scan { fn any(value: &u8) -> &dyn Any { value as &dyn Any } }"#,
    );
    for part in [
        "value as &dyn Any",
        "as Box<dyn Any>",
        ".is::<u8>()",
        "run as unsafe fn(u8) -> u8",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn indirect_trait_bounds() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"static ADD_TWO: &(dyn Fn(u16) -> u16 + Sync) = &adder(2);
struct Reader(*const (dyn Read + Send));"#,
    );
    for part in ["&(dyn Fn(u16) -> u16 + Sync)", "*const (dyn Read + Send)"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn wildcard_let_else() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn check(x: u8) {
    let _ = x;
    let run = move || { let _ = x else { return }; };
}"#,
    );
    for part in ["let _ = x;", "let _ = x else {", "return"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn unsafe_method_scope() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"trait Writer { unsafe fn send(&self, ptr: *mut u8, x: u8); }
impl Writer for Item {
    unsafe fn send(&self, ptr: *mut u8, x: u8) { unsafe { ptr.write(x) } }
    unsafe fn get(&self, ptr: *const u8) -> u8 { unsafe { *ptr } }
}"#,
    );
    for part in [
        "unsafe fn send",
        "unsafe { ptr.write(x) }",
        "unsafe { *ptr }",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn pointer_deref_chain() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"unsafe fn work(pointer: &*mut *mut u8) -> u8 {
    unsafe { ***pointer }
}
fn read(ptr: &*const u8) -> u8 { unsafe { 2 * **ptr } }"#,
    );
    for part in ["***pointer", "2 * **ptr"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn named_object_receivers() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"pub async fn goes(object: Box<dyn Go>) { unsafe { object.go() } }
fn step(namespace: &Space) { namespace.work(); }"#,
    );
    for part in ["object.go()", "namespace.work()"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn record_storage() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Pair { a: u8, b: u8 } static FIRST: Pair = Pair { a: 1, b: 2 }; const NEXT: Pair = Pair { b: 3, a: 4 };"#,
    );
    for part in ["static FIRST: Pair = Pair", "b: 3, a: 4"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn match_path_binding() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"enum Item { Pair(u8, u8), Empty } fn visit(x: Item) { if let Item::Pair(a, b) = x { show(a,b); } }"#,
    );
    assert!(out.contains("if let Item::Pair(a, b) = x"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn record_index_argument() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"enum Item { Pair(u8, u8), Empty } fn visit(x: Pair) { if let Item::Pair(a, b) = Item::Pair(x.a[1], x.b) { show(a,b); } }"#,
    );
    assert!(out.contains("x.a[1]"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn float_casts_in_storage() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"const N: [i8; 2.9 as usize] = [-128.9f32 as i8, 1e-46f64 as i8]; static A: f64 = 1.1e+20;"#,
    );
    for part in [
        "2.9 as usize",
        "-128.9f32 as i8",
        "1e-46f64 as i8",
        "1.1e+20",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn bit_updates() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn update(obj: &mut Flags) { let mut byte = 1u8; byte <<= 3; byte >>= 2; byte |= 1; obj.mask &= byte; *obj.raw ^= byte; }"#,
    );
    for part in [
        "byte <<= 3;",
        "byte >>= 2;",
        "byte |= 1;",
        "obj.mask &= byte;",
        "*obj.raw ^= byte;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn array_float_width() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"const SMALL: [f32; 1] = [0.1f32]; fn check() -> bool { SMALL[0] == 0.1 && (SMALL[0] as f64) != 0.1 }"#,
    );
    for part in ["SMALL[0] == 0.1", "SMALL[0] as f64"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn scoped_method_loops() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Reader { pos: u32 }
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
}"#,
    );
    for part in [
        "while self.pos < 2 {",
        "value += 2;",
        "loop {",
        "value |= ((byte & 0x7f) as u32) << self.pos;",
        "if byte < 0x80 {",
        "return value;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn scoped_method_updates_reject_immutable_or_out_of_scope_locals() {
    let t = Translator::new();
    for body in [
        "let mut x = 0; while x < 5 { let x = 1; x += 1; }",
        "while self.pos < 2 { let mut x = 0; } x += 1;",
    ] {
        let code = format!("impl State {{ fn work(&mut self) {{ {body} }} }}");
        assert!(
            t.translate_with(&code, "rattle", "rattle", Options::default())
                .is_err()
        );
    }
}

#[test]
fn labelled_for_loop() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn rows() { 'rows: for row in 0..4u8 { for col in row..8 { if col == 2 { continue 'rows; } break 'rows; } } }"#,
    );
    for part in [
        "'rows: for row in 0..4u8",
        "continue 'rows;",
        "break 'rows;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn closure_patterns() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn collect(items: &[u32]) { let out =
    items.iter().filter(|&&digit| digit < 4).enumerate().map(|(index, digit)| index as u32 * digit); }"#,
    );
    for part in ["|&&digit|", "|(index, digit)|"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn native_for_break() {
    let t = Translator::new();
    assert!(
        t.translate_with(
            "struct Sample(u32); fn stop() { for x in [1, 2] { let f = |y| { break; }; } }",
            "rattle",
            "rattle",
            Options::default()
        )
        .unwrap_err()
        .to_string()
        .contains("break requires an enclosing loop")
    );
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Sample(u32);
fn stop(items: &mut [u32]) { for digit in items.iter_mut() { if *digit == 1 { continue; } break; } }"#,
    );
    for part in ["continue;", "break;"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn const_parameters() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Buffer<T, const N: usize>([T; N]);
fn size<const N: usize>(data: &[u8; N]) -> usize { N }"#,
    );
    for part in [
        "Buffer<T, const N: usize>([T; N])",
        "size<const N: usize>",
        "return N;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn nested_module_imports() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"mod package { pub mod sibling; pub use super::foo::{A, B as C}; use crate::d::*; }"#,
    );
    for part in [
        "pub mod sibling;",
        "pub use super::foo::{A, B as C};",
        "use crate::d::*;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn external_module_paths() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#[path = "other_name.rs"] mod renamed;
mod nested { #[path = "parts/leaf.rs"] pub mod far; }"#,
    );
    for part in [
        "#[path = \"other_name.rs\"] mod renamed;",
        "#[path = \"parts/leaf.rs\"] pub mod far;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn module_docs() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"//! Crate docs
/// Item docs
#[path = "other.rs"] mod sibling;
mod plain;
fn main() {}"#,
    );
    for part in [
        "//! Crate docs\nmod plain;",
        "/// Item docs\n#[path = \"other.rs\"] mod sibling;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn higher_ranked_where() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out =
        translate(r#"fn compare<T>(x: T) where for<'a> &'a T: PartialEq, T: for<'b> Fn(&'b T) {}"#);
    for part in ["for<'a> &'a T: PartialEq", "T: for<'b> Fn(&'b T)"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn literal_const_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Tag<const D: i32, const E: bool>(i32);
struct Label(Tag<-1, true>);
fn show() { let y = Tag::<-2i32, false>(4); }"#,
    );
    for part in ["Tag<-1, true>", "Tag::<-2i32, false>(4)"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn character_const_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Mark<const C: char>;
type Both<'a> = (&'a str, &'a str);
struct Type(Mark<'É'>);
fn main() { let f = |x: Both<'_>| x; let y = Mark::<'>'>; let z = Mark::<'\n'>; }"#,
    );
    for part in ["Mark<'\\u{c9}'>", "Mark::<'\\u{3e}'>", "Mark::<'\\u{a}'>"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn text_and_nested_slice_signatures() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn show(text: String) { println!("{}", text); }
fn id<T>() -> &'static str { type_name::<T>() }
fn get(numbers: &mut [u32]) -> Option<&[u32]> { Some(numbers) }"#,
    );
    for part in [
        "show(text: String)",
        "id<T>() -> &'static str",
        "get(numbers: &mut [u32]) -> Option<&[u32]>",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn mutable_method_parameters() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"impl State {
    fn store(&self, dst: &mut State, slot: &mut u8, mut count: u8) {
        count += 1;
        *slot = count;
        dst.list[0] = *slot;
        while count > 0 { dst.total += count; count -= 1; }
    }
}"#,
    );
    for part in [
        "mut count: u8",
        "count += 1;",
        "*slot = count;",
        "dst.list[0] = *slot;",
        "dst.total += count;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn reject_shared_or_shadowed_method_places() {
    let t = Translator::new();
    for body in [
        "dst = dst;",
        "*src = 0;",
        "src.x = 0;",
        "let dst = src; dst.x = 0;",
    ] {
        let code =
            format!("impl State {{ fn f(&mut self, dst: &mut State, src: &State) {{ {body} }} }}");
        assert!(
            t.translate_with(&code, "rattle", "rattle", Options::default())
                .is_err()
        );
    }
}

#[test]
fn nominal_types_in_signatures() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r#"fn mark(unit: Unit, n: Int, flag: Bool) -> Unit { unit }"#);
    for part in ["unit: Unit", "n: Int", "flag: Bool", "-> Unit"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn trailing_method_separator() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r#"fn keep(pair: (u8,), flag: bool,) -> (u8,) { pair }"#);
    for part in ["pair: (u8,)", "flag: bool", "-> (u8,)"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn constructor_method_expressions() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Page { slice: Box<[u8]>, mark: Option<u8>, count: usize }
impl Page { fn start(byte: u8) -> Self { Self { slice: vec![byte, byte + 1].into_boxed_slice(), mark: None, count: 1 + 0 } } }
const EMPTY: Label = Label { text: None, width: 3 };"#,
    );
    for part in [
        "slice: vec![byte, byte + 1].into_boxed_slice()",
        "mark: None, count: 1 + 0",
        "text: None, width: 3",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn typed_local_vectors() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn collect() {
    let mut numbers = vec![1u8, 1, 2];
    let typed: Vec<u16> = vec![2, 3];
    let ratio: f32 = 0.5;
    numbers.push(3);
}"#,
    );
    for part in [
        "let mut numbers = vec![1u8, 1, 2];",
        "let typed: Vec<u16> = vec![2, 3];",
        "let ratio: f32 = 0.5;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn writes_to_computed_field_index() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Page { bytes: [u8; 2] }
fn store(page: &mut Page) {
    page.bytes[position()] = 9;
    page.bytes[page.bytes.len() - 1] += 1;
}"#,
    );
    for part in [
        "page.bytes[position()] = 9;",
        "page.bytes[page.bytes.len() - 1] += 1;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_nonliteral_array_lengths() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn init() {
    let bytes = [0u8; half(6) as usize];
    let mut items = vec![0u8; half(6) as usize];
    items[half(2) as usize] = bytes[half(4) as usize];
    let nested = [0u8; <Option<u16>>::BYTES];
}"#,
    );
    for part in [
        "[0u8; (half(6) as usize)]",
        "bytes[(half(4) as usize)]",
        "items[(half(2) as usize)]",
        "[0u8; <Option<u16>>::BYTES]",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn async_and_inline_const_blocks() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn make(value: u8) {
    let base = const { 2 + 3 };
    let future = async move { value + base };
    let result = run(async { future.await });
}"#,
    );
    for part in ["const {", "async move {", "run(async {", "future.await"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn pinned_by_value_receivers() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Job(u8);
impl Job {
    fn finish(pin self) {}
    fn new(pin: u8) -> Self { Self(pin) }
}"#,
    );
    for part in ["fn finish(pin self)", "fn new(pin: u8) -> Self"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn typed_loop_counter_scope() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Step(u8);
fn main() {
    let mut rounds: u8 = 0;
    while rounds < 5 {
        tick(Step(rounds));
        rounds += 1;
    }
}"#,
    );
    for part in [
        "let mut rounds: u8 = 0;",
        "while rounds < 5",
        "tick(Step(rounds))",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn reassigned_native_rattle_parameters() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Step(u8);
fn count(mut n: u8) -> u8 {
    let step = Step(n);
    n -= 1;
    n
}"#,
    );
    for part in [
        "fn count(mut n: u8) -> u8",
        "let step = Step(n);",
        "n -= 1;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn restricted_item_visibility() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"mod outer {
    pub struct Data {
        pub(in crate::outer) index: u8,
    }
    pub(super) struct Pair(pub(crate) u8, pub (u8, u8));
    impl Data {
        pub(in super::outer) fn read(&self) -> u8 { self.index }
    }
    pub(self) fn own() -> u8 { 7 }
}"#,
    );
    for part in [
        "pub(in crate::outer) index: u8",
        "pub(super) struct Pair(pub(crate) u8, pub (u8, u8));",
        "pub(in super::outer) fn read",
        "pub(self) fn own()",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn generic_projection_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"trait Exhibit { type Piece<C>; }
struct Museum;
impl Exhibit for Museum { type Piece<C> = C; }
fn main() {
    let item: <Museum as Exhibit>::Piece<Option<u8>> = Some(7);
    assert!(item == Some(7));
}"#,
    );
    for part in [
        "let item: <Museum as Exhibit>::Piece<Option<u8>>",
        "type Piece<C> = C;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn calls_on_struct_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Tile { edge: usize }
impl Tile {
    const fn area(&self) -> usize { self.edge * self.edge }
    fn unit() -> usize { Tile { edge: 1 }.area() }
}
const SIZE: usize = Tile { edge: 3 }.area();"#,
    );
    for part in ["Tile { edge: 1 }.area()", "Tile { edge: 3 }.area()"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn standalone_restricted_routine() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r#"pub(crate) fn unit() -> u8 { 1 }"#);
    assert!(out.contains("pub(crate) fn unit() -> u8"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn restricted_modules_and_imports() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"pub(crate) mod storage;
pub(in crate) use storage::{Value, Item as Named};
mod exports {
    pub(super) use crate::storage::Item;
}"#,
    );
    for part in [
        "pub(crate) mod storage;",
        "pub(in crate) use storage::{Value, Item as Named};",
        "pub(super) use crate::storage::Item;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn multiline_empty_macro_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"macro_rules! check { () => { fn value() -> u8 { 3 } }; }
fn main() {
    check! /* It writes an item. */
    ();
    assert!(value() == 3);
}"#,
    );
    for part in ["check!();", "It writes an item."] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn portable_subscripts_translate_back_to_javascript() {
    let t = Translator::new();
    let source = "const data = [2, 3]; const i = 1; console.log(data[i]);";
    let out = t
        .translate_with(source, "javascript", "rattle", Options::default())
        .unwrap();
    assert!(out.contains("data[i as usize]"), "{out}");
    let back = t
        .translate_with(&out, "rattle", "javascript", Options::default())
        .unwrap();
    assert!(back.contains("console.log(data[i])"), "{back}");
}

#[test]
fn indexed_fields_after_a_subscript() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Page { slice: Box<[u8]> }
fn fill(pages: &mut [Page], p: usize) {
    pages[p].slice[next()] = pages[0].slice[p];
}"##,
    );
    assert!(
        out.contains("pages[p].slice[next()] = pages[0].slice[p]"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn generic_struct_and_enum_literals() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Baton<T> { lap: T }
enum Trail<U> { End(U), Step { distance: U } }
fn main() {
    let first = Baton::<u8> { lap: 1 };
    let last = Trail::<u8>::End(7);
    let next = Trail::<u8>::Step { distance: 4 };
}"##,
    );
    assert!(out.contains("Baton::<u8> { lap: 1 }"), "{out}");
    assert!(out.contains("Trail::<u8>::End(7)"), "{out}");
    assert!(out.contains("Trail::<u8>::Step { distance: 4 }"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn iterator_and_match_method_bodies() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"enum Choice { No, Some(u8) }
impl Choice {
    fn score(&self, data: &[u8]) -> u8 {
        let mut total = 0;
        for &item in data {
            total += item;
        }
        match self {
            Choice::No => total,
            Choice::Some(n) => *n,
        }
    }
}"##,
    );
    assert!(out.contains("for &item in data {"), "{out}");
    assert!(out.contains("match self {"), "{out}");
    assert!(out.contains("Choice::Some(n) => *n"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_byte_literals() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn test() {
    let bytes = b"m\x00\xff";
    let last = b'\xff';
    let raw = br#"a\b"#;
    assert!(bytes.starts_with(b"m"));
}"##,
    );
    assert!(out.contains("b\"m\\x00\\xff\""), "{out}");
    assert!(out.contains("b'\\xff'"), "{out}");
    assert!(out.contains("b\"a\\\\b\""), "{out}");
    assert!(out.contains("starts_with(b\"m\")"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn malformed_rattle_byte_literals() {
    let t = Translator::new();
    for literal in [
        r#"b"é""#,
        "b'ab'",
        r##"br#"é"#"##,
        r#"b"\u{41}""#,
        r#"b"\x0""#,
    ] {
        assert!(
            t.translate_with(
                &format!("fn test() {{ let x = {literal}; }}"),
                "rattle",
                "rattle",
                Options::default()
            )
            .is_err(),
            "{literal}"
        );
    }
}

#[test]
fn text_and_character_match_patterns() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn check(text: &str, ch: char) -> bool {
    matches!(text, "a" | "b") && matches!(ch, 'a' | '\n')
}"##,
    );
    assert!(out.contains("matches!(text, \"a\" | \"b\")"), "{out}");
    assert!(out.contains("matches!(ch, '\\u{61}' | '\\u{a}')"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn subscripts_on_slices_and_arrays() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn first(values: &[u8]) -> u8 {
    let x = values[1..3][0];
    let y = [x, values[0]][1];
    [y; 2][0]
}"##,
    );
    assert!(out.contains("values[1..3][0]"), "{out}");
    assert!(out.contains("[x, values[0]][1]"), "{out}");
    assert!(out.contains("[y; 2][0]"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn standalone_byte_literals() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn byte() -> u8 {
    b'A'
}"##,
    );
    assert!(out.contains("b'A'"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn assignment_expressions_in_tuples_and_matches() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn adjust(values: &mut [u8], state: Option<&mut u8>) {
    let ((), next) = (values[0] += 1, values[0]);
    match state {
        Some(found) => *found = next,
        None => values[1] += next,
    }
}"##,
    );
    assert!(out.contains("(values[0] += 1, values[0])"), "{out}");
    assert!(out.contains("Some(found) => *found = next"), "{out}");
    assert!(out.contains("None => values[1] += next"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn native_destructuring_and_indexed_updates() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn adjust() {
    let (mut first, mut count) = (1, 2);
    let assign = move || (first, count) = (count, first);
    let (mut values, mut index) = ([1, 2], 0);
    values[index] += { index = 1; 5 };
}"##,
    );
    assert!(out.contains("(first, count) = (count, first)"), "{out}");
    assert!(out.contains("values[index] += {"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_labelled_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn choose(leaves: bool) -> u8 {
    let mut value = 'found: {
        if leaves { break 'found 2u8; }
        7u8
    };
    'outer: loop {
        value += 1;
        if value > 8 { break 'outer; }
        continue 'outer;
    }
    value
}"##,
    );
    assert!(out.contains("'found: {"), "{out}");
    assert!(out.contains("break 'found 2u8;"), "{out}");
    assert!(out.contains("'outer: loop {"), "{out}");
    assert!(out.contains("break 'outer;"), "{out}");
    assert!(out.contains("continue 'outer;"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn retains_block_closures_in_methods() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Store { items: Vec<u8> }
impl Store {
    fn append(&mut self) {
        let mut add = |value| {
            self.items.push(value);
            println!("{value}");
        };
        add(1);
        add(2);
    }
}"##,
    );
    assert!(out.contains("let mut add = |value| {"), "{out}");
    assert!(out.contains("self.items.push(value);"), "{out}");
    assert!(out.contains("println!(\"{value}\");"), "{out}");
    assert!(out.contains("add(2);"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn qualified_rattle_main_return() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn main() -> std::process::ExitCode {
    std::process::ExitCode::from(3u8)
}"##,
    );
    assert!(
        out.contains("fn main() -> std::process::ExitCode {"),
        "{out}"
    );
    assert!(out.contains("std::process::ExitCode::from(3u8)"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn tuple_assignment_places() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn write(pair: &mut (u8, u8), other: &mut u8, row: &mut [u8]) {
    (*other, pair.0) = (3, 4);
    (pair.1, row[0]) = (5, 6);
}"##,
    );
    assert!(out.contains("(*other, pair.0) = (3, 4);"), "{out}");
    assert!(out.contains("(pair.1, row[0]) = (5, 6);"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_c_string_bytes() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"fn run() {
    let normal = c"é\u{20ac}\xff";
    let raw = cr#"x\n"#;
    let text = c"ok";
}"##,
    );
    assert!(out.contains("c\"\\xc3\\xa9\\xe2\\x82\\xac\\xff\""), "{out}");
    assert!(out.contains("c\"x\\\\n\""), "{out}");
    assert!(out.contains("c\"ok\""), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rejects_nul_inside_c_strings() {
    let t = Translator::new();
    for value in [r"\0", r"\x00", r"\u{0}"] {
        let src = format!(r#"fn run() {{ let v = c"{value}"; }}"#);
        let error = t
            .translate_with(&src, "rattle", "rattle", Options::default())
            .unwrap_err();
        assert!(
            error.to_string().contains("NUL in Rattle C string"),
            "{error}"
        );
    }
}

#[test]
fn rattle_inferred_casts() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"enum Level { Low = 3, High = 9 }
impl Level { fn narrow(self) -> u8 { self as _ } }
pub fn level() -> u16 { Level::High as _ }"##,
    );
    assert!(out.contains("self as _"), "{out}");
    assert!(out.contains("Level::High as _"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_fallible_method_statements() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Wrap(u8); impl Wrap { fn show(&self, out: &mut fmt::Formatter<'_>) -> fmt::Result { Display::fmt(self.0, out)?; <u8 as Debug>::fmt(self.0, out) } } struct Inner { value: u8 } struct Outer(Inner); impl Outer { fn new(value: u8) -> Self { Outer(Inner { value }) } }"##,
    );
    assert!(out.contains("Display::fmt(self.0, out)?;"), "{out}");
    assert!(out.contains("Outer(Inner"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn gen_is_rattle_identifier() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(r##"pub fn gen(seed: u8) -> u8 { seed / 2 }"##);
    assert!(out.contains("fn gen("), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_raw_names() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"struct Age(u8); impl Age { fn r#gen(&self) -> u8 { self.0 } } fn main() { let r#gen = Age(3).r#gen(); assert_eq!(r#gen, 3); }"##,
    );
    assert!(out.contains("fn r#gen("), "{out}");
    assert!(out.contains("let r#gen"), "{out}");
    assert!(out.contains(".r#gen()"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn foreign_declarations_preserve_abi_and_contracts() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"unsafe extern "Rattle" {
/// Allocation state
pub type Held;
#[total] pub safe fn get(n: usize) -> *mut u8 requires { valid n } ensures* { ok result };
pub static mut N: usize;
}
extern "C-unwind" { fn resume(); }
extern { fn drop_it(); }"##,
    );
    assert!(out.contains("unsafe extern \"Rattle\" {"), "{out}");
    assert!(out.contains("/// Allocation state"), "{out}");
    assert!(out.contains("pub type Held;"), "{out}");
    assert!(out.contains("#[total] pub safe fn get"), "{out}");
    assert!(out.contains("requires { valid n }"), "{out}");
    assert!(out.contains("ensures* { ok result };"), "{out}");
    assert!(out.contains("pub static mut N: usize;"), "{out}");
    assert!(out.contains("extern \"C-unwind\" {"), "{out}");
    assert!(out.contains("extern {"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn rejects_definitions_and_receivers_in_foreign_declarations() {
    let t = Translator::new();
    let rejects = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .is_err()
    };
    for member in [
        "fn get() {}",
        "fn get(self);",
        "static N: usize = 1;",
        "type X = u8;",
    ] {
        assert!(rejects(&format!("extern {{ {member} }}")));
    }
}
