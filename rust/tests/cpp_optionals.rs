//! Observed read-only C++ integer optionals.
use universal_translator::{Mode, Options, Translator, check_equivalence};

const SOURCE: &str =
    include_str!("../../examples/programs/library/cpp-container-initialization.cpp");
const COUNT: &str = "std::optional<unsigned> count = 7;";

#[test]
fn preserves_presence_and_payload_as_distinct_operations() {
    let t = Translator::new();
    for to in ["python", "javascript", "c", "rust", "llvm", "arm64"] {
        let check = check_equivalence(&t, (SOURCE, "cpp"), (None, to), Options::default()).unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
    }
    let original = t.translate(SOURCE, "cpp", "cpp", Mode::default()).unwrap();
    assert!(original.contains(COUNT));
    assert!(original.contains("count.value()"));
}

#[test]
fn accepts_direct_braced_and_disengaged_bindings() {
    let t = Translator::new();
    for (declaration, expected) in [
        ("std::optional<int> count(12);", 12),
        ("std::optional<int> count{-7};", -7),
        ("const std::optional<int> count = 0;", 0),
    ] {
        let source = SOURCE
            .replace(COUNT, declaration)
            .replace("count.value()", "count.value_or(22)")
            .replace("count", "amount");
        let python = t
            .translate(&source, "cpp", "python", Mode::default())
            .unwrap();
        assert!(python.contains(&format!("amount = {expected}")));
        assert!(python.contains("if True:\n    print(amount)"));
    }
    for declaration in [
        "std::optional<int> count{};",
        "std::optional<int> count = std::nullopt;",
    ] {
        let source = SOURCE
            .replace(COUNT, declaration)
            .replace("count.has_value()", "!count.has_value()")
            .replace("count.value()", "count.value_or(-4)");
        let python = t
            .translate(&source, "cpp", "python", Mode::default())
            .unwrap();
        assert!(python.contains("if True:\n    print(-4)"));
    }
}

#[test]
fn rejects_unsafe_or_unobserved_optionals_as_a_unit() {
    let t = Translator::new();
    for alternative in [
        "std::optional<unsigned> count = -1;",
        "std::optional<unsigned> count = 65536;",
        "std::optional<unsigned> count = 7; count.reset();",
        "std::optional<unsigned> count = 7; count = 1;",
        "std::optional<unsigned> count = 7; leak(count);",
        "std::optional<unsigned> count = 7; std::optional<int> other;",
        "std::optional<unsigned> count = std::nullopt;",
        "std::optional<int> count = 7; std::cout << count.value_or(side_effect()) << std::endl;",
    ] {
        let source = SOURCE.replace(COUNT, alternative);
        assert!(
            t.translate(&source, "cpp", "python", Mode::default())
                .unwrap_err()
                .message
                .contains("cpp-template-type"),
            "{alternative}"
        );
    }
}
