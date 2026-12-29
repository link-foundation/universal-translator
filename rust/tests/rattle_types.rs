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
