//! Observed read-only C++ integer optionals.
use universal_translator::{Mode, Options, Translator, check_equivalence};

const SOURCE: &str =
    include_str!("../../examples/programs/library/cpp-container-initialization.cpp");
const BOUND: &str = include_str!("../../examples/programs/library/cpp-bound-initializer.cpp");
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
        ("std::optional<int> count(-8);", -8),
        ("std::optional<int> count(+9);", 9),
        ("std::optional<int> count((-10));", -10),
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
        "std::optional<int> count(std::nullopt);",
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
fn still_skips_prototypes_containing_signed_default_arguments() {
    let t = Translator::new();
    let source = SOURCE.replace(
        "int main()",
        "std::optional<int> make(int n = -1);\nint main()",
    );
    assert_eq!(
        t.translate(&source, "cpp", "python", Mode::default())
            .unwrap(),
        t.translate(SOURCE, "cpp", "python", Mode::default())
            .unwrap()
    );
}

#[test]
fn keeps_immutable_copies_and_parameter_reads_local_to_each_invocation() {
    let t = Translator::new();
    for to in ["python", "javascript", "c", "rust", "llvm", "arm64"] {
        let check = check_equivalence(&t, (BOUND, "cpp"), (None, to), Options::default()).unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
    }
    let source = BOUND
        .replace("displaySize(dimension)", "displaySize((dimension))")
        .replace("report(copy, 3);", "report(copy, -9); report(copy, 0);");
    let python = t
        .translate(&source, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains("copy = input\n    display_size = dimension"));
    assert!(python.contains(r#"print(f"{copy} {display_size}")"#));
    assert!(python.contains("copy = original\nreport(copy, -9)\nreport(copy, 0)"));
    assert!(
        t.translate(BOUND, "cpp", "cpp", Mode::default())
            .unwrap()
            .contains("std::optional<int> display_size(dimension)")
    );
}

#[test]
fn resolves_repeated_reads_inside_a_guard_after_an_integer_copy() {
    let source = r#"#include <iostream>
#include <optional>
void show(int n) {
    int width(n);
    std::optional<int> payload{width};
    if (payload.has_value()) {
        std::cout << payload.value_or(-1) << ":" << payload.value() << std::endl;
    }
}
int main() { show(5); }"#;
    let python = Translator::new()
        .translate(source, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains("width = n\n    payload = width"));
    assert!(python.contains("if True:\n        print(f\"{payload}:{payload}\")"));
}

#[test]
fn rejects_conversions_mutation_and_side_effects_in_functions() {
    let t = Translator::new();
    for (before, after) in [
        ("int dimension", "long dimension"),
        ("<int>", "<unsigned>"),
        (
            "displaySize(dimension)",
            "displaySize(dimension); dimension = 3",
        ),
        (
            "displaySize(dimension)",
            "displaySize(dimension); leak(displaySize)",
        ),
        ("displaySize.value()", "displaySize.value_or(side_effect())"),
        ("report(copy, 3);", "unsigned n = -1; report(copy, n);"),
    ] {
        let source = BOUND.replace(before, after);
        let message = t
            .translate(&source, "cpp", "python", Mode::default())
            .unwrap_err()
            .message;
        assert!(
            message.contains("cpp-direct-initialization") || message.contains("cpp-template-type"),
            "{after}: {message}"
        );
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
