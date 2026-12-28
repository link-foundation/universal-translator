//! C preprocessing and configurable X-macro conversions.
use universal_translator::{CppMacros, Options, Translator};
const CONDITIONS: &str = include_str!("../../examples/translation/c-macros/conditions.h");

fn translate(source: &str, cpp_macros: CppMacros) -> String {
    Translator::new()
        .translate_with(
            source,
            "c",
            "cpp",
            Options {
                cpp_macros,
                ..Options::default()
            },
        )
        .unwrap()
}

#[test]
fn reads_the_conditions_table_through_meta_and_fragments() {
    let t = Translator::new();
    let meta = t.to_meta(CONDITIONS, "c").unwrap();
    assert_eq!(meta.nodes("definitions")[0].str("parameters"), Some("(a)"));
    let options = Options {
        cpp_macros: CppMacros::Constexpr,
        ..Options::default()
    };
    let table = t.from_meta_with(&meta, "cpp", Some("c"), options).unwrap();
    assert!(table.contains("std::array<std::array<std::string_view, 3>, 3>"));
    for key in ["READ", "WRITE", "EXEC"] {
        assert!(table.contains(&format!(
            r#""CS_MEMPROT_{key}", "cs_arg_bitop", "Extra(num = PROT_{key})""#
        )));
    }
    assert_eq!(
        t.translate_fragment(CONDITIONS, "c", "cpp", options)
            .unwrap(),
        table
    );
    assert_eq!(
        translate(&CONDITIONS.replace('\n', "\r\n"), CppMacros::Auto),
        table
    );
    assert!(
        translate(CONDITIONS, CppMacros::Preserve).starts_with("#define CS_TABLE_CONDITIONS(a) a(")
    );
    assert!(
        t.translate_partial(CONDITIONS, "c", "cpp", options, false)
            .unwrap()
            .complete
    );
}

#[test]
fn recognizes_nested_and_quoted_fields_without_losing_unmatched_tokens() {
    let text = r#"#define ROWS(X) X("a,b", ')', f(1,2)) /* (, */ X("(", ',', f(3,4))"#;
    assert!(translate(text, CppMacros::Values).contains(r#"std::make_tuple("(", ',', f(3,4))"#));
    assert!(translate(text, CppMacros::Visitor).contains(r#"visit("a,b", ')', f(1,2));"#));
    assert!(
        translate("#define A (1)\n#define S(x) ((x)*(x))", CppMacros::Inline)
            .contains("A = ((1));\ninline constexpr auto S = [](auto x)")
    );
    let t = Translator::new();
    for text in [
        "#define T(X) X(1) X(2,3)",
        "#define T(X) X(1) other()",
        "#define T(X) X(X)",
        "#define T(X) X(1",
        "#define T(X) X(#X)",
        "#define T(X) X(1) ## X(2)",
    ] {
        assert_eq!(translate(text, CppMacros::Auto), format!("{text}\n"));
        assert!(
            t.translate_with(
                text,
                "c",
                "cpp",
                Options {
                    cpp_macros: CppMacros::Constexpr,
                    ..Options::default()
                }
            )
            .is_err()
        );
    }
    for text in [
        CONDITIONS,
        "#define D(x,x) x",
        "#define S(x) do { x; } while(0)",
    ] {
        assert!(
            t.translate_with(
                text,
                "c",
                "cpp",
                Options {
                    cpp_macros: CppMacros::Inline,
                    ..Options::default()
                }
            )
            .is_err()
        );
    }
    assert!("other".parse::<CppMacros>().is_err());
}
