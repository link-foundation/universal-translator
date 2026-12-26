use universal_translator::meta::same_meaning;
use universal_translator::{Mode, Translator};
fn verify(source: &str, targets: &[&str]) {
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    for &id in targets {
        let code = t
            .from_meta(&meta, id, Some("javascript"), Mode::default())
            .unwrap();
        let back = t.to_meta(&code, id).unwrap();
        assert!(same_meaning(&meta, &back), "{id}: {code}");
    }
}
#[test]
fn unicode_scalar_runtime_operations() {
    for source in [
        include_str!("../../examples/programs/string-length.js"),
        include_str!("../../examples/programs/substring.js"),
        include_str!("../../examples/programs/string-comparison.js"),
    ] {
        verify(source, &["crystal", "elixir"]);
    }
    for source in [
        include_str!("../../examples/programs/palindrome-detection.js"),
        include_str!("../../examples/programs/count-occurrences-of-a-substring.js"),
    ] {
        verify(source, &["crystal", "elixir"]);
    }
}

#[test]
fn early_returns_exit_one_function() {
    for source in [
        include_str!("../../examples/programs/factorial.js"),
        include_str!("../../examples/programs/ackermann-function.js"),
        include_str!("../../examples/programs/mutual-recursion.js"),
        include_str!("../../examples/programs/primality-by-trial-division.js"),
    ] {
        verify(source, &["elixir"]);
    }
}
