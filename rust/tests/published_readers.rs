//! Mirror of js/tests/published-readers.test.js.
use universal_translator::{Mode, Translator};

#[test]
fn unconditional_loops_keep_their_exits() {
    let translator = Translator::new();
    let go = "package main\nimport (\n\"fmt\"\n)\nfunc main(){for { fmt.Println(0xfe); break }}";
    let rust = "fn main(){loop { println!(\"{}\", 0xfe); break; }}";
    for (language, source) in [("go", go), ("rust", rust)] {
        assert_eq!(
            translator
                .translate(source, language, "python", Mode::default())
                .unwrap(),
            "while True:\n    print(254)\n    break\n"
        );
    }
}

#[test]
fn grouped_go_imports_retain_each_path() {
    let program = Translator::new()
        .to_meta("import (\n\"fmt\"\n\"math\"\n)\n", "go")
        .unwrap();
    assert_eq!(
        program.texts("imports"),
        ["import \"fmt\"", "import \"math\""]
    );
}

#[test]
fn python_suite_ends_at_the_logical_newline() {
    let source = "if True: print(0xde); print(0xfe)\nelse: print(1)\nprint(2)";
    assert_eq!(
        Translator::new()
            .translate(source, "python", "javascript", Mode::default())
            .unwrap(),
        "if (true) {\n    console.log(222);\n    console.log(254);\n} else {\n    console.log(1);\n}\nconsole.log(2);\n"
    );
}

#[test]
fn unbraced_else_binds_to_the_nearest_javascript_if() {
    let source = "if (x) if (y) console.log(0xde); else console.log(0xfe);\nwhile (z) break;";
    assert_eq!(
        Translator::new()
            .translate(source, "javascript", "python", Mode::default())
            .unwrap(),
        "if x:\n    if y:\n        print(222)\n    else:\n        print(254)\nwhile z:\n    break\n"
    );
}

#[test]
fn rejects_invalid_statements_and_unsupported_values() {
    let translator = Translator::new();
    for (language, source) in [
        ("python", "if True: if True: print(1)"),
        ("go", "import (\"fmt\" \"os\")"),
        ("javascript", "if (a) let x = 1;"),
        ("javascript", "console.log(0x20000000000001);"),
        ("rust", "loop { break 42; }"),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}
