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

#[test]
fn method_step_comments() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"impl Test {
    fn check(&self, n: usize) -> usize {
        // Keep the first bound.
        let low = self.0;
        // Check the bound.
        if n < low {
            /* Use the minimum. */
            return low;
        }
        // Already in bounds.
        n
    }
}"##,
    );
    assert!(
        out.contains("// Keep the first bound.\n        let low"),
        "{out}"
    );
    assert!(out.contains("// Check the bound.\n        if"), "{out}");
    assert!(
        out.contains("/* Use the minimum. */\n            return low;"),
        "{out}"
    );
    assert!(out.contains("// Already in bounds.\n        n"), "{out}");
    assert_eq!(translate(&out), out);
}

#[test]
fn field_documentation() {
    let t = Translator::new();
    let translate = |s: &str| {
        t.translate_with(s, "rattle", "rattle", Options::default())
            .unwrap()
    };
    let out = translate(
        r##"pub struct Slot {
    /// Cursor
    cursor: usize,
    /* Spec */
    ghost model: { Nat },
}
struct Size(/// Width
    pub usize);
enum Shapes {
    Pair(/// Left
        u8, u8),
    Named { /// Key
        key: usize },
}"##,
    );
    assert!(out.contains("/// Cursor\n    cursor:"), "{out}");
    assert!(out.contains("/* Spec */\n    ghost model:"), "{out}");
    assert!(out.contains("/// Width\n    pub usize"), "{out}");
    assert!(out.contains("/// Left\n        u8"), "{out}");
    assert!(out.contains("/// Key\n        key:"), "{out}");
    assert_eq!(translate(&out), out);
}
