//! Translation regressions from the pinned Rattle libraries.
use universal_translator::{Options, Translator};

#[test]
fn native_real_arithmetic() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub fn test(x: Double, y: Real) -> bool { let rough = x.high * y; rough >= 800.0 }"##,
    );
    assert!(out.contains("rough >= 800.0"), "{out}");
    assert_eq!(translate(&out), out);
}
