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
fn handles_multiline_comments_and_quoted_delimiters() {
    let license = "/* License\n   #define OLD 0\n */";
    let note = "/* unit\n  note */";
    let text = format!("{license}\n#define LIST(X) X(\"/*\", {note} 2) X(\"//\", 4) // end\n");
    let tree = Translator::new().to_meta(&text, "c").unwrap();
    assert_eq!(tree.nodes("definitions").len(), 2);
    assert_eq!(tree.nodes("definitions")[0].str("spelling"), Some(license));
    assert_eq!(translate(&text, CppMacros::Preserve), text);
    let output = translate(&text, CppMacros::Values);
    assert!(output.starts_with(license));
    assert!(output.contains(&format!("{note}\n// end\ninline constexpr auto LIST")));
    assert!(output.contains(r#"std::make_tuple("/*", 2)"#));
    assert!(output.contains(r#"std::make_tuple("//", 4)"#));
    assert_eq!(
        translate("#define HALF(x) ((x)/2) /* half */", CppMacros::Inline),
        "/* half */\ninline constexpr auto HALF = [](auto x) { return (((x)/2)); };\n"
    );
}

#[test]
fn changes_one_field_in_both_the_preserved_and_converted_table() {
    let t = Translator::new();
    let text = "#define LIST(X) /* a */ X (1, f(2, 3)) /* b */ X(4, /* id */ 5) // end\n";
    let mut meta = t.to_meta(text, "c").unwrap();
    let mut definitions = meta.node_list("definitions");
    let mut rows = definitions[0].node_list("rows");
    assert!(rows[0].is("CMacroRow"));
    assert_eq!(rows[1].str("before"), Some(" /* b */ "));
    let mut fields = rows[0].node_list("fields");
    assert!(fields[1].is("CMacroField"));
    let mut tokens = fields[1].texts("tokens");
    assert_eq!(tokens.concat(), " f(2, 3)");
    assert_eq!(translate(text, CppMacros::Preserve), text);
    tokens[3] = "7".to_owned();
    fields[1].set("tokens", tokens);
    rows[0].set("fields", fields);
    definitions[0].set("rows", rows);
    meta.set("definitions", definitions);
    let emit = |cpp_macros| {
        t.from_meta_with(
            &meta,
            "cpp",
            Some("c"),
            Options {
                cpp_macros,
                ..Options::default()
            },
        )
        .unwrap()
    };
    assert_eq!(emit(CppMacros::Preserve), text.replace("f(2", "f(7"));
    assert!(emit(CppMacros::Visitor).contains("visit(1, f(7, 3));\n  visit(4, 5);"));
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
        "#define T(X) X(/* no argument */)",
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

#[test]
fn conditional_table_headers_are_available_to_all_branches() {
    let text = "#ifndef ROWS_H\n#define ROWS_H\n#if defined(FAST)\n#ifdef WIDE\n#define ROWS(X) X(1) X(2)\n#else // narrow\n#define ROWS(X) X(3)\n#endif\n#elif SLOW\n#define ROWS(X) X(4)\n#else\n#ifndef CUSTOM\n#define ROWS(X) X(5)\n#endif /* CUSTOM */\n#endif\n#endif // ROWS_H\n";
    let t = Translator::new();
    let mut meta = t.to_meta(text, "c").unwrap();
    let mut definitions = meta.node_list("definitions");
    assert!(definitions[1].is("CHeaderConditional"));
    assert_eq!(definitions[1].str("directive"), Some("if"));
    let mut tokens = definitions[1].texts("tokens");
    assert_eq!(tokens.concat(), "defined(FAST)");
    tokens[2] = "QUICK".to_owned();
    definitions[1].set("tokens", tokens);
    meta.set("definitions", definitions);
    assert_eq!(
        t.from_meta_with(&meta, "cpp", Some("c"), Options::default())
            .unwrap(),
        text.replace("FAST", "QUICK")
    );
    assert_eq!(translate(text, CppMacros::Preserve), text);
    let output = translate(text, CppMacros::Values);
    assert!(
        output.contains("#define ROWS_H\n#include <array>\n#include <tuple>\n#if defined(FAST)")
    );
    assert_eq!(output.matches("inline constexpr auto ROWS").count(), 4);
    assert_eq!(output.matches("#include <array>").count(), 1);
    assert!(output.contains("#else // narrow"));
    for bad in [
        "#if",
        "#ifdef ONE TWO",
        "#if X\n#else\n#else",
        "#if X\n#else\n#elif Y",
        "#else",
        "#elif TEST",
        "#if X\n#endif unexpected",
    ] {
        assert!(
            t.translate_with(
                &format!("{bad}\n#define ITEMS(X) X(1)\n#endif"),
                "c",
                "cpp",
                Options {
                    cpp_macros: CppMacros::Values,
                    ..Options::default()
                }
            )
            .is_err()
        );
    }
}

#[test]
fn header_guards_are_not_macros_to_convert() {
    let header = "// Table of small primes\n#ifndef PRIMES_H\n#define PRIMES_H\n#include <stdint.h>\n#define PRIMES(X) X(2) X(3)\n#endif /* PRIMES_H */\n";
    assert_eq!(translate(header, CppMacros::Preserve), header);
    let table = translate(header, CppMacros::Values);
    assert!(table.starts_with(header.split("#define PRIMES(").next().unwrap()));
    assert!(table.contains("#include <array>\n#include <tuple>\ninline constexpr auto PRIMES"));
    assert!(table.ends_with("#endif /* PRIMES_H */\n"));
    assert_eq!(
        translate(
            "#pragma once\n#include \"data.h\"\n#define SIZE 4",
            CppMacros::Inline
        ),
        "#pragma once\n#include \"data.h\"\ninline constexpr auto SIZE = (4);\n"
    );
    for bad in [
        header.replace("#define PRIMES_H", "#define OTHER"),
        header.split("#endif").next().unwrap().to_owned(),
        header.replace("#endif", "#else\n#endif"),
        header.replace("#ifndef", "#if"),
    ] {
        assert!(
            Translator::new()
                .translate_with(
                    &bad,
                    "c",
                    "cpp",
                    Options {
                        cpp_macros: CppMacros::Values,
                        ..Options::default()
                    }
                )
                .is_err()
        );
    }
}
