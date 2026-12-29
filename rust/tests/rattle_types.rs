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
