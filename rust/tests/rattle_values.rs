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
