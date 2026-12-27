//! Scoped C++ predicates and boolean branch guards.
use universal_translator::{Mode, Options, Translator, check_equivalence};

const SOURCE: &str = include_str!("../../examples/programs/library/cpp-scoped-library.cpp");

#[test]
fn preserves_the_search_and_its_outer_guard() {
    let t = Translator::new();
    for to in ["python", "javascript", "c", "rust", "llvm"] {
        let check = check_equivalence(&t, (SOURCE, "cpp"), (None, to), Options::default()).unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
        let changed = t
            .translate(
                &SOURCE.replace("if (true)", "if (false)"),
                "cpp",
                to,
                Mode::default(),
            )
            .unwrap();
        let mismatch = check_equivalence(
            &t,
            (SOURCE, "cpp"),
            (Some(&changed), to),
            Options::default(),
        )
        .unwrap();
        assert!(!mismatch.equivalent, "{to}");
    }
    let original = t.translate(SOURCE, "cpp", "cpp", Mode::default()).unwrap();
    assert!(original.contains("using std::endl;"));
    assert!(original.contains("text.find(needle)"));
}

#[test]
fn derives_reversed_comparisons_names_and_results_from_the_function() {
    let inverse = SOURCE
        .replace("contains", "search")
        .replace("text", "phrase")
        .replace("needle", "pattern")
        .replace("!=", "==")
        .replace("return 1;", "return 8;")
        .replace(r#""universal", "versal""#, r#""β🐦a", "🐦""#);
    let python = Translator::new()
        .translate(&inverse, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains("def search(phrase, pattern):"));
    assert!(python.contains("ut_scalar_slice(phrase,"));
    assert!(python.contains("ut_scalar_length(pattern)"));
    assert!(python.contains("return 0\n        utposition += 1\n    return 8"));
}

#[test]
fn refuses_unresolved_imports_overloads_and_nul_truncation() {
    let t = Translator::new();
    for unsupported in [
        SOURCE.replace("std::endl;", "std::flush;"),
        SOURCE.replace("find(needle)", "find(needle, 1)"),
        SOURCE.replace(r#""versal""#, r#""ver\0sal""#),
        SOURCE.replace("const char*", "char*"),
        SOURCE.replace("std::string::npos", "0"),
    ] {
        assert!(
            t.translate(&unsupported, "cpp", "python", Mode::default())
                .unwrap_err()
                .message
                .contains("cpp-scoped-using")
        );
    }
}
