//! Round trips for Rattle type expressions in native declarations.
use universal_translator::{Options, Translator};

#[test]
fn callable_arguments_results_and_object_bounds() {
    let t = Translator::new();
    let code = "pub struct Handler(Box<dyn FnMut(&mut u8) + Send + 'static>);
pub trait Work: FnOnce() {
    fn run(&self, test: fn(u8, u8) -> bool) -> impl Fn() -> u8;
}
pub fn apply<T, F: FnOnce(T) -> T + Send>(call: F, value: T) -> T {
    return call(value);
}
";
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    for bad in ["Fn(,)", "Fn(u8 u8)", "Fn() ->", "fn()"] {
        assert!(
            t.to_meta(&code.replace("FnOnce()", bad), "rattle").is_err(),
            "{bad}"
        );
    }
}

#[test]
fn method_values_respect_binary_precedence_and_branch_structure() {
    let t = Translator::new();
    let code = "trait Shape {
    fn count(&self, copies: u8) -> u8 {
        if self.round() || copies == 0 { 0 } else { self.sides() + count(self, copies - 1) }
    }
    fn mask(&self, n: u8) -> u8 {
        (n + 1) * (n - (n - 2)) & *self.bits >> 1
    }
}
";
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    for bad in ["copies = = 0", "copies == 0 == 1", "copies +"] {
        assert!(
            t.to_meta(&code.replace("copies == 0", bad), "rattle")
                .is_err(),
            "{bad}"
        );
    }
}

#[test]
fn retain_tuple_values_and_simultaneous_bindings() {
    let t = Translator::new();
    let code = "#![dialect(Rust)]
fn reorder(x: u8, y: u8) -> u8 {
    let (mut x, _, y) = (y, (x,), x);
    let (z,) = (x,);
    x = y;
    return z;
}
";
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    for bad in [
        code.replace("(z,)", "(z,,)"),
        code.replace("y, (x,)", "y, ,"),
    ] {
        assert!(
            t.translate_with(&bad, "rattle", "rattle", Options::default())
                .is_err()
        );
    }
}

#[test]
fn projected_defaults_and_nested_associated_type_bounds() {
    let t = Translator::new();
    let code = "pub struct Peek<S: Source, T = <S as Source>::Item>(S, T);
trait Nested: Source<Item: Source<Item: Clone + Weigh>> {
}
";
    assert_eq!(
        t.translate_with(code, "rattle", "rattle", Options::default())
            .unwrap(),
        code
    );
    for bad in ["<S Source>::Item", "<S as Source>Item", "<S as [u8]>::Item"] {
        assert!(
            t.translate_with(
                &code.replace("<S as Source>::Item", bad),
                "rattle",
                "rattle",
                Options::default()
            )
            .is_err()
        );
    }
}

#[test]
fn where_predicates_precede_contracts_and_survive_associated_members() {
    let t = Translator::new();
    let source = "fn repeated<S: Scale>(x: u8) -> u8
where
    S::Item: Weigh,
    <S as Scale>::Item: Clone + Copy,
    ensures { result ≡ x }
{
    x
}";
    let items = "trait Rows {
    type Row<'a>: Clone
    where
        Self: 'a;
    fn head<'a>(&self, other: &'a u8) -> &'a u8
    where
        Self: 'a;
}
impl<I> Shipped for Parcel<I>
where
    Self: Weighed,
    I: Iterator,
{
}
struct Bound<T>(T)
where
    T: Copy;
";
    let translate = |text: &str| t.translate_with(text, "rattle", "rattle", Options::default());
    let meta = t.to_meta(source, "rattle").unwrap();
    let predicates = meta.node("rattle").unwrap().nodes("routines")[0].nodes("predicates");
    assert_eq!(
        predicates[0].node("subject").unwrap().str("name"),
        Some("S::Item")
    );
    assert!(
        predicates[1]
            .node("subject")
            .unwrap()
            .is("RattleProjectedType")
    );
    let out = translate(source).unwrap();
    assert!(out.contains("Clone + Copy,\n    ensures"));
    assert_eq!(translate(&out).unwrap(), out);
    assert_eq!(translate(items).unwrap(), items);
    for bad in ["where", "where T", "where T:", "where T: A,,"] {
        assert!(translate(&format!("fn f<T>(x: u8) -> u8 {bad} {{ x }}")).is_err());
    }
}

#[test]
fn negative_rattle_receivers_and_float_widths() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        "fn check() -> bool {
    let first = (-0.5f32).floor();
    let second = 2_f64.powi(-2);
    let third = (-128i8).checked_sub(1).is_none();
    first == -1.0f32 && second == 25e-2f64 && third
}",
    );
    for part in [
        "(-0.5f32).floor()",
        "2.0f64.powi(-2)",
        "(-128i8).checked_sub(1)",
        "first == -1.0f32",
        "second == 0.25f64",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_tuples_unary_and_callable_fields() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        "impl Runner {
    fn pair(&self) -> (i32, (bool,)) {
        (-self.0, (!(self.1 && self.2),))
    }
    fn run(&self) { (self.3)(()); (self.4)() }
    fn one(&self) -> () { () }
}",
    );
    for part in [
        "(-self.0, (!(self.1 && self.2),))",
        "(self.3)(());",
        "(self.4)()",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_format_macro_returns_an_owned_string() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out =
        translate(r#"fn describe<T: ?Sized>(value: &T) -> String { format!("{:?}", value) }"#);
    assert!(out.contains("-> String"), "{out}");
    assert!(out.contains("\n    format!(\"{:?}\", value)\n}"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn nested_rattle_closures() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn work(data: &mut [u8]) {
    thread::scope(|scope| {
        data.iter_mut().for_each(|value| {
            scope.spawn(move || change(value));
        });
    });
    apply(&|x: &mut u8| *x *= 2);
    set(|i: usize, value: u8| data[i] = value);
    check(|mut n: u8| -> u8 { n += 1; n });
}"#,
    );
    for part in [
        "thread::scope(|scope| {",
        "scope.spawn(move || change(value));",
        "|x: &mut u8| *x *= 2",
        "|i: usize, value: u8| data[i] = value",
        "|mut n: u8| -> u8 {",
        "\n        n\n    }",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_loop_patterns() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn visit(items: &[u8], end: u8) {
    for _ in 0..end {
        let items = items.clone();
        for item in items { consume(*item); }
    }
    for mut i in 0..=255u8 { consume(i); }
    for (index, item) in items.iter().enumerate() { send(index, *item); }
    for &value in items { consume(value); }
}"#,
    );
    for part in [
        "for _ in 0..end {",
        "let items = items.clone();",
        "for item in items {",
        "for mut i in 0..=255u8 {",
        "for (index, item) in items.iter().enumerate() {",
        "for &value in items {",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn enum_payloads_and_generic_aliases() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"type Pair<S, I = <S as Source>::Item> = (S, I);
#[derive(PartialEq)]
pub enum State<T> {
    /// Waiting
    Empty,
    Pair(T, Option<T>),
    Record { first: T, count: usize },
}"#,
    );
    for part in [
        "type Pair<S, I = <S as Source>::Item> = (S, I);",
        "#[derive(PartialEq)]\npub enum State<T> {",
        "/// Waiting\n    Empty,",
        "Pair(T, Option<T>),",
        "Record { first: T, count: usize },",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_projected_members() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn pick() -> bool {
    <() as Holder>::Held::Left != Side::Right
}
fn run() -> u8 {
    <Option<()> as Holder>::Held::count() + by_bound::<()>()
}"#,
    );
    for part in [
        "<() as Holder>::Held::Left != Side::Right",
        "<Option<()> as Holder>::Held::count() + by_bound::<()>()",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_typed_statics() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"pub static TOTAL: AtomicU8 = AtomicU8::new(28);
static mut USED: bool = false;
const NAME: &str = "sum";
trait Kind { const LABEL: &'static str; const WIDTH: usize = 1; }
impl Kind for Stats { const LABEL: &'static str = NAME; }
fn main() {}"#,
    );
    for part in [
        "pub static TOTAL: AtomicU8 = AtomicU8::new(28);",
        "static mut USED: bool = false;",
        "const LABEL: &'static str;",
        "const WIDTH: usize = 1;",
        "const LABEL: &'static str = NAME;",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_deref_compound() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"static CALLS: Mutex<u8> = Mutex::new(0);
fn work() { *CALLS.lock() += 1; *CALLS.lock() %= 5; }"#,
    );
    for part in ["*CALLS.lock() += 1;", "*CALLS.lock() %= 5;"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_native_exit_code() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
use std::process::ExitCode;
fn main() -> ExitCode { ExitCode::from(0u8) }"#,
    );
    for part in ["fn main() -> ExitCode {", "ExitCode::from(0u8)"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_closure_owned_strings() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn work() { let name = NAME.get_or_init(|| String::from("three")); let other = || String::new(); }"#,
    );
    for part in ["|| String::from(\"three\")", "|| String::new()"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_chars() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"impl Words for str { fn first_word(&self) -> &Self { self.split(' ').next().unwrap_or(self) } }
const QUOTE: char = '\x27';
const LAMBDA: char = '\u{3bb}';"#,
    );
    for part in ["self.split('\\u{20}')", "'\\u{27}'", "'\\u{3bb}'"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_conditional_arguments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn pick(stop: bool) -> u8 {
    consume(if stop { return 0 } else if ready() { let n = get(); n + 1 } else { 16 })
}"#,
    );
    for part in [
        "consume(if stop {",
        "return 0;",
        "} else if ready() {",
        "let n = get();",
        "n + 1\n",
        "16\n",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_routine_types() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn call(step: fn(u8, u8) -> u8, pair: (u8, u8)) -> u8 {step(pair.0,pair.1)}
fn both() -> (usize, usize) { (1, 2) }"#,
    );
    for part in [
        "fn call(step: fn(u8, u8) -> u8, pair: (u8, u8)) -> u8",
        "fn both() -> (usize, usize)",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_typed_tuple_binding() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn inc(x: u8) -> u8 {x + 1}
fn both() -> u8 {
    let (value, pointer): (u8, fn(u8) -> u8) = (1, inc);
    pointer(value)
}"#,
    );
    assert!(
        out.contains("let (value, pointer): (u8, fn(u8) -> u8) = (1, inc);"),
        "{out}"
    );
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_generic_function_items() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn width<T>() -> usize {core::mem::size_of::<T>()}
fn first() -> usize {
    let (small, large) = (width::<u8>, width::<u32>);
    small() + large()
}"#,
    );
    for part in [
        "let (small, large) = (width::<u8>, width::<u32>);",
        "core::mem::size_of::<T>()",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_function_pointer_cast() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn one() -> u8 { 1 }
fn call() -> u8 {
    let pointer = one as fn() -> u8;
    pointer()
}
fn size() -> usize { core::mem::size_of_val(&(one as fn() -> u8)) }"#,
    );
    for part in ["(one as fn() -> u8)", "size_of_val(&(one as fn() -> u8))"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_leading_underscores() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn keep(_arg: u8, arg: u8) -> u8 {
    let _local = _arg;
    arg + _local
}
fn read(_item: u8) -> u8 { _item }"#,
    );
    for part in [
        "fn keep(_arg: u8, arg: u8)",
        "let _local = _arg;",
        "arg + _local",
        "fn read(_item: u8)",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_reference_receivers() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn borrowed(value: u8) -> bool { (&value).is_pointer() }
fn deref(value: &u8) -> u8 { (*value).wrapping_add(1) }
fn get(value: &[u8; 2]) -> u8 { (*value)[1] }"#,
    );
    for part in [
        "(&value).is_pointer()",
        "(*value).wrapping_add(1)",
        "(*value)[1]",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_bound_callback() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn use_both() {
 let ptr: fn(u8) -> u8 = double;
 let same: Box<dyn for<'a> FnOnce(&'a u8) -> &'a u8> = Box::new(|x| x);
 let copied: (u8, u8) = pair();
 drop(same);
}"#,
    );
    for part in [
        "ptr: fn(u8) -> u8 = double",
        "same: Box<dyn for<'a> FnOnce(&'a u8) -> &'a u8> = Box::new",
        "copied: (u8, u8) = pair()",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_mut_params() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn twice<F: FnMut(u8) -> u8>(mut function: F) -> u8 { let n = function(1); function(n) }
fn write(mut n: u8, value: &mut u8) -> u8 { n = 3; n }"#,
    );
    for part in ["(mut function: F)", "(mut n: u8, value: &mut u8)"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_optional_trait_path() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn value() -> u8 { <&str>::KIND }
fn clone(items: &[u8]) { let owned = Some(items).map(<[_]>::to_vec); drop(owned); }"#,
    );
    for part in ["<&str>::KIND", "Some(items).map(<[_]>::to_vec)"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_owned_nested() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
struct Label(String);
fn value() -> Label { Label(String::from("ok")) }
fn empty() -> Label { Label(String::new()) }"#,
    );
    for part in ["Label(String::from(\"ok\"))", "Label(String::new())"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_named_impl() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
trait Source { type Item; }
impl<T> Source for [T; 0] as Empty { type Item = T; }"#,
    );
    for part in ["impl<T> Source for [T; 0] as Empty {", "type Item = T;"] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_pattern_matches() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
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
}"#,
    );
    for part in [
        "match items {",
        "[] | [None, ..] => 0",
        "[Some(first), ..] if *first > 0 => *first",
        "(0, _) | (_, 0) => 3",
    ] {
        assert!(out.contains(part), "{out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn invalid_rattle_matches() {
    let t = Translator::new();
    for arm in ["[a b] => 1", "0 @ _ => 1", "Some(x) => 0 _ => 1", "_ = 0"] {
        let source = format!("#![dialect(Rust)]\nfn f(n: u8) -> u8 {{ match n {{ {arm} }} }}");
        assert!(t.to_meta(&source, "rattle").is_err(), "{arm}");
    }
}

#[test]
fn rattle_pattern_bindings() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn unwrap(x: u8, triple: (u8, &u8, u8)) -> u8 {
    let (first, &second, ref third) = &triple;
    let [mut x, rest @ ..] = [*first, second, *third];
    x = rest[0];
    x
}"#,
    );
    for part in [
        "let (first, &second, ref third) = &triple;",
        "let [mut x, rest @ ..] = [*first, second, *third];",
        "    x = rest[0];",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_let_guards() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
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
}"#,
    );
    for part in [
        "if let [ref mut first, ref rest @ ..] = *items {",
        "Some(x) if let Some(y) = Some(x) && y == 2 => x",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_native_lengths() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn count(items: &[u8]) -> usize {
    match *items {
        [_, ref middle @ .., _] if middle.len() > 1 => middle.len(),
        _ => items.len(),
    }
}
fn signed(items: &[u8]) -> i64 {
    items.len() as i64
}"#,
    );
    for part in [
        "if middle.len() > 1 => middle.len(),",
        "_ => items.len() }",
        "items.len() as i64",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_projection_stores() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn change(pair: &mut ((u8, u8), u8)) {
    pair.0.0 += pair.1;
    pair.0.1 = pair.1;
}"#,
    );
    for part in ["pair.0.0 += pair.1;", "pair.0.1 = pair.1;"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_record_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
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
}"#,
    );
    for part in [
        "Pair { left, right: left + 1 }",
        "Pair { left: 2, ..base }",
        "Box::new(Pair { left: n, right: 2 })",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_field_writes_and_reference_bindings() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn refill(mut boxed: Box<Three>, pair: &(u8, u8)) {
    let &(ref value, _) = pair;
    boxed.first = Noisy(*value);
    boxed.count += 1;
}"#,
    );
    for part in [
        "let &(ref value, _) = pair;",
        "boxed.first = Noisy(*value);",
        "boxed.count += 1;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_repeated_borrows() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn collect() {
    let refs = [&guard(); 1];
    let strings = ["sample"; 3];
}"#,
    );
    for part in [
        "let refs = [&guard(); 1];",
        "let strings = [\"sample\"; 3];",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_fields_of_calls() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn check() {
    let refs = guard().pair;
    access().count += 1;
}"#,
    );
    for part in ["let refs = guard().pair;", "access().count += 1;"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_deferred_patterns() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn pick(input: Option<u8>) -> u8 {
    let (low, mut high);
    let Some(number) = input else { return 0; };
    low = number;
    high = 3;
    high += low;
    high
}"#,
    );
    for part in [
        "let (low, mut high);",
        "let Some(number) = input else {",
        "return 0;",
        "low = number;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_pattern_assignment() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn run() {
    let (a, mut b, c);
    Triple(a, .., b) = Triple(1, 2, 3);
    [b, _] = [4, 5];
    Parts { value: b, c } = parts();
    let Parts { value: other, .. } = parts();
    consume(a, b, c, other);
}"#,
    );
    for part in [
        "Triple(a, .., b) = Triple(1, 2, 3);",
        "[b, _] = [4, 5];",
        "Parts { value: b, c } = parts();",
        "let Parts { value: other, .. } = parts();",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_deferred_local_and_discard() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn update() {
    let mut pair;
    let other;
    pair = [Loud(1), Loud(2)];
    other = Loud(3);
    _ = pair;
    _ = other;
}"#,
    );
    for part in [
        "let mut pair;",
        "let other;",
        "pair = [Loud(1), Loud(2)];",
        "_ = pair;",
        "_ = other;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_range_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn range(end: u8) {
    let xs = (0..end).map(|n| n + 1);
    take(1..=end, xs);
    for n in 0..end { take(n..end, xs); }
}"#,
    );
    for part in ["(0..end).map(", "take(1..=end, xs);", "for n in 0..end {"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_locals() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
struct Ring { slots: Vec<u8> }
impl Ring {
    fn at(&self, index: usize) -> &u8 {
        let size: usize = self.slots.len();
        let pos = index % size;
        &self.slots[pos]
    }
}"#,
    );
    for part in [
        "let size: usize = self.slots.len();",
        "let pos = index % size;",
        "&self.slots[pos]",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_slices() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
impl Chunks for [u8] {
    fn prefix(&self, n: usize) -> &[u8] { &self[..=n] }
    fn suffix(&self, start: usize) -> &[u8] {
        let len = self.len();
        &self[start % len..]
    }
    fn center(&self) -> &[u8] { &self[1..self.len() - 1] }
}"#,
    );
    for part in [
        "&self[..=n]",
        "&self[start % len..]",
        "&self[1..self.len() - 1]",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_ranges() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
impl Steps for u8 {
    fn span(&self) -> (u8, impl Iterator<Item = u8>) {
        (0, 0..*self)
    }
    fn backwards(&self) -> impl Iterator<Item = u8> {
        (1..=*self).rev()
    }
}"#,
    );
    for part in ["(0, 0..*self)", "(1..=*self).rev()"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_try_suffixes() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
struct Values { item: Option<u8> }
impl Values {
 fn first(&self) -> Option<u8> {
  let n = self.item?;
  Some(n)
 }
}
fn span(end: Option<u8>) -> Option<(u8, impl Iterator<Item = u8>)> {
 Some((end?, 0..end?))
}"#,
    );
    for part in ["self.item?", "end?", "0..end?"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_matches_guards() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
fn check(x: Option<(u8, u8)>) -> bool {
    matches!(x, Some((a, b)) if a < b,) || matches!(x, None)
}"#,
    );
    for part in ["matches!(x, Some((a, b)) if a < b)", "matches!(x, None)"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_capture_bounds() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
trait Factory {
  fn twice(n: &u8) -> impl Iterator<Item = u8> + use<>;
  fn one<'a, T>(n: &'a T) -> impl Fn() -> &'a T + use<'a, T>;
}"#,
    );
    for part in ["Iterator<Item = u8> + use<>", "use<'a, T>"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_generics() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
struct Pair<T>(T);
impl<T> Pair<T> {
    fn apply(&self) -> usize {
        let bits = core::mem::size_of::<Option<T>>();
        twice::<T>(&self.0, bits) + self.items().sum::<usize>()
    }
}"#,
    );
    for part in [
        "core::mem::size_of::<Option<T>>()",
        "twice::<T>(&self.0, bits)",
        "self.items().sum::<usize>()",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_closures() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
const STEPS: &[(&str, fn(u8) -> u8)] = &[("up", |n| n + 1), ("down", |n| n - 1)];
struct List;
impl List {
 fn above(&self, limit: u8) -> impl Iterator<Item = u8> {
   self.items().filter(move |n: &u8| *n > limit)
 }
 fn count(&self) -> u8 { (|| self.first())() }
}"#,
    );
    for part in [
        "|n| n + 1",
        "|n| n - 1",
        "move |n: &u8| *n > limit",
        "(|| self.first())()",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn rattle_method_arrays() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"#![dialect(Rust)]
struct Size(u8);
impl Size {
 fn items(&self) -> Vec<u8> { vec![self.0, 2] }
 fn rows(&self) -> impl Iterator<Item = Vec<u8>> { (0..self.0).map(|i| vec![i]) }
 fn fill(&self, n: usize) -> Vec<u8> { vec![self.0; n] }
 fn pair(&self) -> [u8; 2] { [self.0; 2] }
}"#,
    );
    for part in [
        "vec![self.0, 2]",
        "map(|i| vec![i])",
        "vec![self.0; n]",
        "[self.0; 2]",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn named_receiver_lifetime() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Counter { n: u8 }
impl Counter {
    fn get<'a>(&'a self) -> &'a u8 { &self.n }
    fn advance<'a>(&'a mut self) { self.n += 1; }
}"#,
    );
    for part in ["&'a self", "&'a mut self", "self.n += 1;"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn casts_in_associated_values() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"const BYTE: u8 = 300u32 as u8;
struct Width(u8);
impl Width {
    fn offset(&self, x: &u8) -> usize { *x as usize * (self.0 as usize + 1) }
    fn count(&self) -> u32 { (self.0 as u16 as u32).count_ones() }
    fn test(&self) -> bool { (self.0 as u32) < 255 }
}"#,
    );
    for part in [
        "300u32 as u8",
        "*x as usize * (self.0 as usize + 1)",
        "(self.0 as u16 as u32).count_ones()",
        "(self.0 as u32) < 255",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn borrowed_vector_storage() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn main() {
    take(&vec![1u8, 5, 9]);
    take(&vec![7u8; 3]);
    take(&[1u8, 5, 9]);
    take(&[7u8; 3]);
}"#,
    );
    for part in [
        "take(&vec![1u8, 5, 9])",
        "take(&vec![7u8; 3])",
        "take(&[1u8, 5, 9])",
        "take(&[7u8; 3])",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn raw_pointer_casts() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Address { ptr: *const u8 }
impl Address {
    fn check(&mut self) -> bool { self as *mut Address as usize == self.ptr as usize }
}
fn addr(x: &u8) -> usize { x as *const u8 as usize }"#,
    );
    for part in [
        "ptr: *const u8",
        "self as *mut Address as usize == self.ptr as usize",
        "x as *const u8",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn routine_character_literals() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"fn letter<'a>(x: &'a char) -> char {
    let v = 'é';
    let other = '\n';
    v
}"#,
    );
    for part in ["'\\u{e9}'", "'\\u{a}'"] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn raw_addresses_and_nested_references() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"struct Holder { field: u8 }
impl Holder {
    fn address(&self) -> *const u8 { &raw const self.field }
}
fn main() {
    let mut v = [1u8; 2];
    let a = &raw const v[0] as usize;
    let b = &raw mut v[1];
    take(&&1, &&mut v[0]);
}"#,
    );
    for part in [
        "&raw const self.field",
        "&raw const v[0] as usize",
        "&raw mut v[1]",
        "take(&&1, &&mut v[0])",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn unsafe_items_and_local_imports() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r#"unsafe trait Tag {}
unsafe impl Tag for &u8 {}
pub unsafe fn value(x: u8) -> u8 { x }
fn main() {
    use core::ops::Deref;
    take(1);
}"#,
    );
    for part in [
        "unsafe trait Tag",
        "unsafe impl Tag for &u8",
        "pub unsafe fn value",
        "fn main() {\n    use core::ops::Deref;",
    ] {
        assert!(out.contains(part), "{part} in {out}");
    }
    assert_eq!(translate(&out), out);
}

#[test]
fn missing_items_after_attributes_or_qualifiers() {
    let t = Translator::new();
    for code in [
        "#[attr]",
        "fn main() {} pub unsafe",
        "impl X { #[cfg(test)] }",
        "mod m { pub }",
    ] {
        let err = t
            .translate_with(code, "rattle", "rattle", Options::default())
            .unwrap_err();
        assert!(
            err.to_string()
                .contains("expected item after attributes or qualifiers"),
            "{err}"
        );
    }
}

#[test]
fn keeps_named_union_fields_separate_from_structs() {
    let t = Translator::new();
    let translate = |s: &str| t.translate_with(s, "rattle", "rattle", Options::default());
    let code = "pub union Bits<T> {
    /// Overlapping fields
    pub whole: u16,
    other: T,
}
fn main() {}";
    let out = translate(code).unwrap();
    assert!(out.contains("pub union Bits<T> {"), "{out}");
    assert!(out.contains("Overlapping fields\n    pub whole: u16,"));
    assert_eq!(translate(&out).unwrap(), out);
    for bad in ["union Byte;", "union Byte(u8);", "union Byte {}"] {
        assert!(translate(bad).is_err(), "{bad}");
    }
}
