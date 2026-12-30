//! A text built at run time is an owned String in Rust (issue 25): the same
//! examples as js/tests/rust-texts.test.js, read from examples/texts.

use std::fs;
use std::path::Path;

use universal_translator::translator::meaning_difference;
use universal_translator::{Mode, Options, Translator};

fn example(file: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("examples/{file}"));
    fs::read_to_string(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

#[test]
fn owns_returned_text_without_a_unique_borrowed_input_lifetime() {
    let source = r#"function label(value: number): string {
  if (value < 0) {
    return 'negative';
  }
  return 'nonnegative';
}
function choose(left: string, right: string, first: boolean): string {
  if (first) {
    return left;
  }
  return right;
}
console.log(choose(label(-1), label(0), false));"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "typescript").unwrap();
    let written = rust(source, "typescript");
    assert_contains(
        &written,
        &[
            "fn label(value: i64) -> String {",
            "fn choose(left: &str, right: &str, first: bool) -> String {",
            "return String::from(left);",
            "choose(&label(-1), &label(0), false)",
        ],
    );
    let reread = translator.to_meta(&written, "rust").unwrap();
    assert!(meaning_difference(&meta, &reread).is_none());
}

fn translate(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate(source, from, to, Mode::default())
        .unwrap_or_else(|error| panic!("{from} -> {to}: {error}"))
}

/// The Rust written for a program, in the layout of Rust.
fn rust(source: &str, from: &str) -> String {
    let translator = Translator::new();
    let meta = translator.to_meta(source, from).expect("a meta program");
    translator
        .from_meta(&meta, "rust", None, Mode::default())
        .expect("written Rust")
}

fn assert_contains(written: &str, lines: &[&str]) {
    for line in lines {
        assert!(written.contains(line), "Missing {line:?}:\n{written}");
    }
}

#[test]
fn writes_the_repeat_a_string_task() {
    let repeat = example("programs/repeat-a-string.js");
    assert!(
        Translator::new()
            .unsupported_concepts(&repeat, "javascript", "rust", Options::default())
            .unwrap()
            .is_empty()
    );
    assert_eq!(
        rust(&repeat, "javascript"),
        example("programs/translated/repeat-a-string/repeat-a-string.rs")
    );
}

#[test]
fn writes_every_owned_spelling_of_the_example_and_reads_it_back() {
    let translator = Translator::new();
    let meta = translator
        .to_meta(&example("texts/owned-texts.ts"), "typescript")
        .unwrap();
    let written = translator
        .from_meta(&meta, "rust", None, Mode::default())
        .unwrap();
    assert_eq!(written, example("texts/owned-texts.rs"));
    assert_eq!(
        meaning_difference(&meta, &translator.to_meta(&written, "rust").unwrap()),
        None
    );
    assert_eq!(translate(&written, "rust", "rust"), written);
}

#[test]
fn appends_with_push_str_and_joins_with_format() {
    let written = rust(
        "function build(text: string, count: number): string {
  let result = '';
  result += text;
  result = result + count;
  result = result + text + '!';
  result = text + result;
  return result;
}
console.log(build('a', 1));",
        "typescript",
    );
    assert_contains(
        &written,
        &[
            "fn build(text: &str, count: i64) -> String {",
            "let mut result = String::new();",
            "result.push_str(text);",
            "result = format!(\"{}{}\", result, count);",
            "result = format!(\"{}{}!\", result, text);",
            "result = format!(\"{}{}\", text, result);",
            "return result;",
        ],
    );
}

#[test]
fn borrows_a_built_text_where_a_function_takes_a_str() {
    let written = rust(
        "function greet(person: string): string {
  return 'Hello, ' + person;
}
function size(text: string, count: number): number {
  return count;
}
const first = greet('World');
console.log(greet(first));
console.log(greet(greet('you')));
console.log(size(first, 2));
console.log(size('plain', 2));",
        "typescript",
    );
    assert_contains(
        &written,
        &[
            "let first = greet(\"World\");",
            "println!(\"{}\", greet(&first));",
            "println!(\"{}\", greet(&greet(\"you\")));",
            "println!(\"{}\", size(&first, 2));",
            "println!(\"{}\", size(\"plain\", 2));",
        ],
    );
}

#[test]
fn borrows_a_built_text_where_the_common_library_takes_a_str() {
    let library = |source: &str, from: &str| {
        let options = Options {
            common_library: true,
            ..Default::default()
        };
        Translator::new()
            .translate_with(source, from, "rust", options)
            .unwrap_or_else(|error| panic!("{from} -> rust: {error}"))
    };
    assert_contains(
        &library(&example("programs/repeat-a-string.js"), "javascript"),
        &["print_line(&repeat(\"ha\", 5));"],
    );
    let written = library(
        "function greet(person: string): string {
  return 'Hello, ' + person;
}
const first = greet('World');
const count: number = 2;
console.log(first);
console.log(first + count + greet('you'));
console.log('plain');",
        "typescript",
    );
    assert_contains(
        &written,
        &[
            "print_line(&first);",
            "write_text(&first);",
            "write_integer(count);",
            "write_text(&greet(\"you\"));",
            "print_line(\"plain\");",
        ],
    );
    let routed = library(&example("texts/owned-texts.ts"), "typescript");
    assert_contains(
        &routed,
        &[
            "print_line(&greet(&format!(\"a{}\", 1)));",
            "print_line(pick(word, 1));",
        ],
    );
    assert_eq!(
        translate(&routed, "rust", "rust"),
        example("texts/owned-texts.rs")
    );
}

#[test]
fn copies_a_parameter_that_grows_and_converts_what_is_returned() {
    let written = rust(
        "function shout(words: string, calm: boolean): string {
  if (calm) {
    return words;
  }
  words = words + '!';
  return words;
}
console.log(shout('hey', false));",
        "typescript",
    );
    assert_contains(
        &written,
        &[
            "fn shout(words: &str, calm: bool) -> String {",
            "let mut words = String::from(words);",
            "words.push_str(\"!\");",
            "return words;",
        ],
    );
}

#[test]
fn keeps_a_text_that_is_never_built_as_a_str() {
    let written = rust(
        "function pick(text: string, count: number): string {
  if (count > 0) {
    return text;
  }
  return 'none';
}
let word = 'some';
word = 'other';
console.log(pick(word, 1));",
        "typescript",
    );
    assert_contains(
        &written,
        &[
            "fn pick(text: &str, count: i64) -> &str {",
            "let mut word = \"some\";",
            "word = \"other\";",
            "println!(\"{}\", pick(word, 1));",
        ],
    );
    assert!(!written.contains("String"), "{written}");
}

#[test]
fn reads_the_owned_spellings_as_the_texts_they_hold() {
    let source = example("texts/owned-spellings.rs");
    assert_eq!(
        translate(&source, "rust", "python"),
        example("texts/owned-spellings.py")
    );
    assert_contains(
        &translate(&source, "rust", "rust"),
        &[
            "let mut joined = String::new();",
            "joined.push_str(first);",
            "joined = format!(\"{}-{}\", joined, second);",
            "let mut line = format!(\"{}{}\", name, copy);",
            "println!(\"{}\", join(&line, copy));",
        ],
    );
}

#[test]
fn reads_a_borrow_a_mutable_borrow_and_a_format_of_one_value() {
    let read = |source: &str| translate(source, "rust", "python");
    assert_eq!(
        read("fn main() { let a = \"x\"; let b = &a; println!(\"{}\", &mut b); }"),
        "a = \"x\"\nb = a\nprint(b)\n"
    );
    assert_contains(
        &read(
            "fn main() { let year: i64 = 2024; let shown = format!(\"{}\", year); println!(\"{}\", shown); }",
        ),
        &["shown = f\"{year}\""],
    );
    assert_contains(
        &read(
            "fn main() { let empty = format!(\"\"); let plain = format!(\"a{}\", \"b\"); println!(\"{}{}\", empty, plain); }",
        ),
        &["empty = \"\""],
    );
}

#[test]
fn recognizes_owned_rust_literal_methods_without_erasing_other_calls() {
    let read = |expression: &str, to: &str| {
        translate(
            &format!(r#"fn main() {{ let s = {expression}; println!("{{}}", s); }}"#),
            "rust",
            to,
        )
    };
    for method in ["to_owned", "to_string"] {
        assert_eq!(
            read(&format!(r#""déjà".{method}()"#), "python"),
            read(r#"String::from("déjà")"#, "python")
        );
        assert_eq!(
            read(&format!(r#""".{method}()"#), "python"),
            read("String::new()", "python")
        );
    }
    for (value, equivalent) in [(r#""name""#, "x"), ("37", r#"format!("{}", x)"#)] {
        let owned = |expression: &str| {
            translate(
                &format!(
                    r#"fn main() {{ let x = {value}; let s = {expression}; println!("{{}}", s); }}"#
                ),
                "rust",
                "python",
            )
        };
        assert_eq!(owned("x.to_string()"), owned(equivalent));
    }
    assert!(read(r#""abc".to_string(3)"#, "rust").contains(".to_string(3)"));
    assert!(read("flag.to_string()", "rust").contains("flag.to_string()"));
}

#[test]
fn leaves_the_calls_it_does_not_know_and_the_other_languages_alone() {
    assert_contains(
        &translate(
            "fn main() { let a = String::from(\"x\", \"y\"); a.push_str(\"b\", \"c\"); }",
            "rust",
            "rust",
        ),
        &["a.push_str(\"b\", \"c\");"],
    );
    assert_contains(
        &translate("text.push_str(other);", "javascript", "javascript"),
        &["text.push_str(other);"],
    );
}

#[test]
fn reads_static_rust_string_lifetime_before_stripping_storage_qualifiers() {
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/8088.json")).unwrap();
    let source = contract["sources"]["rust"].as_str().unwrap();
    let translator = Translator::new();
    let original = translator.to_meta(source, "rust").unwrap();
    let written = translator
        .translate(source, "rust", "go", Mode::default())
        .unwrap();
    assert!(
        written.contains("func parity(value int) string {"),
        "{written}"
    );
    assert!(meaning_difference(&original, &translator.to_meta(&written, "go").unwrap()).is_none());
}

#[test]
fn rust_characters_are_text_until_explicitly_cast() {
    let translator = Translator::new();
    for (literal, output) in [
        ("'π'", "\"π\""),
        (r"'\x41'", "\"A\""),
        (r"'\u{1_f600}'", "\"😀\""),
        (r"'\''", "\"'\""),
        (r"'\\'", "\"\\\\\""),
        (r"'\n'", "\"\\n\""),
        ("'π' as u32", "960"),
        ("'π' as u8", "192"),
        ("'π' as i8", "-64"),
        (r"'\0' as u32", "0"),
    ] {
        let source = format!("fn main(){{println!(\"{{}}\", {literal});}}");
        assert_eq!(
            translator
                .translate(&source, "rust", "python", Mode::default())
                .unwrap(),
            format!("print({output})\n")
        );
    }
}

#[test]
fn rust_character_type_and_static_lifetime() {
    let source = "fn main(){let s: &'static str = \"a\"; let c: char = '❤';}";
    assert_eq!(
        rust(source, "rust"),
        "fn main() {\n    let s = \"a\";\n    let c = '\\u{2764}';\n}\n"
    );
}

#[test]
fn invalid_rust_character_literals_and_unsupported_casts() {
    let translator = Translator::new();
    for literal in [
        "''",
        "'ab'",
        r"'\x80'",
        r"'\u{d800}'",
        r"'\u{110000}'",
        r"'\u{0000000}'",
        r"'\u{_a}'",
        r"'\a'",
        "'\t'",
        "'a' as f32",
        "'a'; let x = c as u32",
    ] {
        assert!(
            translator
                .to_meta(&format!("fn main(){{let c = {literal};}}"), "rust")
                .is_err(),
            "{literal}"
        );
    }
}

#[test]
fn retains_text_array_element_types() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    let source = r#"const words = ["apple", "orange"]; words[1] = "pear"; words[0] = words[1]; const first = words[0]; console.log(first); console.log(words.length); console.log(words[1]);"#;
    for (to, literal, update) in [
        (
            "rust",
            r#"Vec<String> = vec![String::from("apple"), String::from("orange")]"#,
            r#" = String::from("pear");"#,
        ),
        (
            "c",
            r#"const char * words[] = {"apple", "orange"}"#,
            r#" = "pear""#,
        ),
        ("go", r#"[]string{"apple", "orange"}"#, r#" = "pear""#),
    ] {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        assert!(
            report.translation.contains(literal),
            "{}",
            report.translation
        );
        assert!(
            report.translation.contains(update),
            "{}",
            report.translation
        );
        if to == "rust" {
            assert!(report.translation.contains("words[0] = words[1].clone();"));
            assert!(report.translation.contains("first = words[0].clone();"));
        }
    }
}

#[test]
fn reads_mutable_parameters_and_only_copies_modified_vectors() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    let source = r#"fn change(mut values: Vec<i64>, extra: Vec<i64>) -> i64 { values[0] = extra[0]; return values[0]; }
fn main() { println!("{}", change(vec![7], vec![9])); }"#;
    let meta = translator.to_meta(source, "rust").unwrap();
    let output = translator
        .from_meta(&meta, "rust", None, Mode::default())
        .unwrap();
    assert!(output.contains("let mut values"), "{output}");
    assert!(!output.contains("let mut extra"), "{output}");
    for edit in ["values[0] = 9", "values.append(9)"] {
        let text = format!(
            "def change(values):\n    {edit}\n    return values[0]\n\nprint(change([7]))\n"
        );
        let report = check_equivalence(
            &translator,
            (&text, "python"),
            (None, "rust"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        assert!(
            report.translation.contains("let mut values"),
            "{}",
            report.translation
        );
    }
}

#[test]
fn repeated_calls_preserve_the_callers_text_vector() {
    let source = "def size(words):\n    return len(words)\n\nitems = [\"apple\", \"plum\"]\nprint(size(items))\nprint(size(items))\n";
    let report = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "python"),
        (None, "rust"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert_eq!(report.translation.matches("size(items.clone())").count(), 2);
}

#[test]
fn forwards_text_and_text_arrays_through_untyped_wrappers() {
    let source = r#"function search(text, entries) {
  if (entries[0] === text) { return 1; }
  return 0;
}
function forward(value, names) {
  return search(value, names);
}
console.log(forward("plum", ["plum", "apple"]));"#;
    let translator = Translator::new();
    for (target, signature) in [
        ("go", "search(text string, entries []string)"),
        ("rust", "search(text: &str, entries: Vec<String>)"),
    ] {
        let report = universal_translator::check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        assert!(
            report.translation.contains(signature),
            "{}",
            report.translation
        );
    }
}

#[test]
fn text_array_parameters_and_calls_use_compatible_types() {
    let source = r#"function pick(names) { return names[names.length - 1]; } console.log(pick(["Amy", "Bea"]));"#;
    let translator = Translator::new();
    for (target, signature, call) in [
        (
            "csharp",
            "Pick(string[] names)",
            "Pick(new string[]{\"Amy\", \"Bea\"})",
        ),
        (
            "csharp@5",
            "Pick(string[] names)",
            "Pick(new string[]{\"Amy\", \"Bea\"})",
        ),
        (
            "kotlin",
            "pick(names: Array<String>)",
            "pick(arrayOf(\"Amy\", \"Bea\"))",
        ),
        (
            "scala",
            "pick(names: Array[String])",
            "pick(Array(\"Amy\", \"Bea\"))",
        ),
        (
            "scala@2.9",
            "pick(names: Array[String])",
            "pick(Array(\"Amy\", \"Bea\"))",
        ),
        ("d", "pick(string[] names)", "pick([\"Amy\", \"Bea\"])"),
        (
            "groovy",
            "pick(List<String> names)",
            "pick([\"Amy\", \"Bea\"])",
        ),
        (
            "nim",
            "pick(names: seq[string])",
            "pick(@[\"Amy\", \"Bea\"])",
        ),
        ("vb", "Pick(names As String())", "Pick({\"Amy\", \"Bea\"})"),
        (
            "pascal",
            "Pick(const Names: array of UTF8String)",
            "Pick(['Amy', 'Bea'])",
        ),
    ] {
        let report = universal_translator::check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{target}: {:?}", report.differences);
        assert!(
            report.translation.contains(signature),
            "{}",
            report.translation
        );
        assert!(report.translation.contains(call), "{}", report.translation);
    }
}

#[test]
fn empty_slice_argument_uses_the_later_text_list_type() {
    let source = r#"function size(words) { return words.length; } console.log(size([])); console.log(size(["apple"]));"#;
    let report = universal_translator::check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "go"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(
        report.translation.contains("size([]string{})"),
        "{}",
        report.translation
    );
}

#[test]
fn python_keeps_quotes_escapes_and_braces_outside_f_string_expressions() {
    let source = r#"function echo(word) { return word; }
console.log(`Hi ${echo("sky")}!`);
console.log("test " + echo("a\n}b"));"#;
    let python = translate(source, "javascript", "python");
    assert_contains(
        &python,
        &[
            r#"print("Hi " + echo("sky") + "!")"#,
            r#"print("test " + echo("a\n}b"))"#,
        ],
    );
    let translator = Translator::new();
    let before = translator.to_meta(source, "javascript").unwrap();
    let after = translator.to_meta(&python, "python").unwrap();
    assert!(meaning_difference(&before, &after).is_none());
}

#[test]
fn balances_interpolation_brackets_outside_nested_quoted_arguments() {
    let source = r#"function echo(word) { return word; }
console.log(`braces ${echo("}")} ${echo('{')} ${echo("x\"}y")}!`);"#;
    let python = translate(source, "javascript", "python");
    assert_contains(
        &python,
        &[r#"echo("}")"#, r#"echo("{")"#, r#"echo("x\"}y")"#],
    );
    let translator = Translator::new();
    let before = translator.to_meta(source, "javascript").unwrap();
    let after = translator.to_meta(&python, "python").unwrap();
    assert!(meaning_difference(&before, &after).is_none());
    let ruby = translate(source, "javascript", "ruby");
    let after = translator.to_meta(&ruby, "ruby").unwrap();
    assert!(meaning_difference(&before, &after).is_none());
    assert!(
        translator
            .to_meta(r##"puts "#{echo("}")""##, "ruby")
            .is_err()
    );
    assert!(
        translator
            .to_meta(r#"console.log(`${echo("}")`);"#, "javascript")
            .is_err()
    );
}

#[test]
fn allocated_text_arrays_keep_the_fill_and_element_type() {
    let translator = Translator::new();
    for (from, source) in [
        (
            "javascript",
            r#"let words = new Array(3).fill(""); words[0] = "one"; console.log(words[0]);"#,
        ),
        (
            "python",
            "words = [\"💡\"] * 3\nwords[0] = \"one\"\nprint(words[1])\n",
        ),
        (
            "go",
            "package main\nimport \"fmt\"\nfunc main() { words := make([]string, 3); words[0] = \"one\"; fmt.Println(words[0]) }",
        ),
        (
            "rust",
            r#"fn main() { let mut words = vec![String::new(); 3]; words[0] = String::from("one"); println!("{}", words[0]); }"#,
        ),
    ] {
        let input = translator.to_meta(source, from).unwrap();
        for to in ["javascript", "go", "rust", "python", "c"] {
            let output = translator
                .from_meta(&input, to, None, Mode::default())
                .unwrap();
            let after = translator.to_meta(&output, to).unwrap();
            assert!(meaning_difference(&input, &after).is_none(), "{output}");
            if to == "c" {
                assert!(output.contains("const char * words[3];"), "{output}");
            } else if to == "go" {
                assert!(output.contains("make([]string, 3)"), "{output}");
                assert_eq!(output.contains("for "), from == "python");
            } else if to == "rust" {
                assert!(output.contains("Vec<String> = vec![String::"), "{output}");
            }
        }
    }
}

#[test]
fn does_not_repeat_a_single_text_producing_call_in_go() {
    let translator = Translator::new();
    let input = translator.to_meta(
        r#"function get() { console.log(1); return "x"; } const words = new Array(3).fill(get()); console.log(words[0]);"#,
        "javascript",
    ).unwrap();
    let output = translator
        .from_meta(&input, "go", None, Mode::default())
        .unwrap();
    assert!(output.contains("}(3, get())"));
    assert_eq!(
        meaning_difference(&input, &translator.to_meta(&output, "go").unwrap()),
        None
    );
}

#[test]
fn formats_one_computed_value_as_text() {
    let translator = Translator::new();
    for (from, source) in [
        (
            "go",
            "package main\nimport \"fmt\"\nfunc main() { width := 3; result := fmt.Sprint(width); fmt.Println(result) }",
        ),
        (
            "go",
            "package main\nimport \"fmt\"\nfunc main() { width := 3; result := fmt.Sprintf(\"%v\", width); fmt.Println(result) }",
        ),
        (
            "r",
            "width <- 3L\nresult <- paste0(width)\ncat(result, \"\\n\", sep = \"\")\n",
        ),
        (
            "d",
            "import std.stdio; import std.conv; void main() { auto width = 3; auto result = text(width); writeln(result); }",
        ),
        (
            "php",
            "<?php\n$width = 3;\n$result = \"\" . $width;\necho $result, \"\\n\";\n",
        ),
    ] {
        let input = translator.to_meta(source, from).unwrap();
        let output = rust(source, from);
        assert!(
            output.contains(r#"format!("{}", width)"#),
            "{from}: {output}"
        );
        let after = translator.to_meta(&output, "rust").unwrap();
        assert!(
            meaning_difference(&input, &after).is_none(),
            "{from}: {output}"
        );
    }
}

#[test]
fn resolves_sprint_only_for_imported_single_integer_and_text_arguments() {
    let translator = Translator::new();
    let program = |args: &str, imports: &str| {
        format!(
            "package main\n{imports}\nfunc main() {{ result := fmt.Sprint({args}); fmt.Println(result) }}"
        )
    };
    let fmt = r#"import "fmt""#;
    assert!(rust(&program(r#""ok""#, fmt), "go").contains(r#"result = "ok""#));
    for (args, import) in [
        ("1, 2", fmt),
        ("[]int{1, 2}", fmt),
        ("true", fmt),
        ("1.5", fmt),
        ("1", ""),
    ] {
        let error = translator
            .translate(&program(args, import), "go", "rust", Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("\"fmt.Sprint\""), "{error}");
    }
}

#[test]
fn translates_shared_slices_and_vector_references_to_typed_go_parameters() {
    use universal_translator::check_equivalence;
    let translator = Translator::new();
    for (kind, element) in [("i64", "int"), ("String", "string"), ("f64", "float64")] {
        for spelling in [format!("&[{kind}]"), format!("&Vec<{kind}>")] {
            let source = format!(
                "fn count(items: {spelling}) -> i64 {{ return items.len() as i64; }}\nfn main() {{}}"
            );
            let report = check_equivalence(
                &translator,
                (&source, "rust"),
                (None, "go"),
                Options::default(),
            )
            .unwrap();
            assert!(report.equivalent, "{:?}", report.differences);
            assert!(
                report
                    .translation
                    .contains(&format!("func count(items []{element}) int")),
                "{}",
                report.translation
            );
        }
    }
}

#[test]
fn infers_recursive_result_from_base_case_after_call_site_inference() {
    for (language, source) in [
        (
            "javascript",
            r#"function wrap(value, n) { if (n > 0) { return wrap(value, n - 1); } return value; } console.log(wrap("abc", 2));"#,
        ),
        (
            "python",
            "def wrap(value, n):\n    if n > 0:\n        return wrap(value, n - 1)\n    return value\nprint(wrap(\"abc\", 2))",
        ),
    ] {
        let translator = Translator::new();
        let meta = translator.to_meta(source, language).unwrap();
        assert_eq!(meta.nodes("functions")[0].str("returnType"), Some("text"));
        assert_contains(
            &rust(source, language),
            &["fn wrap(value: &str, n: i64) -> &str"],
        );
    }
}

#[test]
fn rejects_implicit_null_pointers_in_partially_filled_c_string_arrays() {
    let source = r#"int main(void) { const char * words[2] = {"one"}; }"#;
    let error = Translator::new().to_meta(source, "c").unwrap_err();
    assert!(error.to_string().contains("null pointers"), "{error}");
}

#[test]
fn appends_a_ruby_newline_even_when_the_value_ends_in_a_newline() {
    let source = r#"function echo(x) { return x; } console.log(echo("a\n")); console.log("b\n");"#;
    let translator = Translator::new();
    let output = translator
        .translate(source, "javascript", "ruby", Mode::default())
        .unwrap();
    assert!(output.contains(r#"print(echo("a\n"), "\n")"#));
    assert!(output.contains(r#"print("b\n", "\n")"#));
    assert!(
        meaning_difference(
            &translator.to_meta(source, "javascript").unwrap(),
            &translator.to_meta(&output, "ruby").unwrap()
        )
        .is_none()
    );
    assert_eq!(
        translator
            .translate(r#"puts "a\n""#, "ruby", "javascript", Mode::default())
            .unwrap(),
        "console.log(\"a\");\n"
    );
}

#[test]
fn keeps_grouped_arithmetic_inside_the_printed_expression() {
    let source = "const index = 0; console.log((1 - index) * 7);";
    let translator = Translator::new();
    let expected = translator.to_meta(source, "javascript").unwrap();
    for language in ["ruby", "python@2"] {
        let written = translator
            .translate(source, "javascript", language, Mode::default())
            .unwrap();
        assert!(
            meaning_difference(&expected, &translator.to_meta(&written, language).unwrap())
                .is_none()
        );
    }
    let python = translator
        .to_meta("index = 0\nprint(1 - index) * 7\n", "python@2")
        .unwrap();
    assert!(meaning_difference(&expected, &python).is_none());
    for (language, call) in [("ruby", "puts"), ("python", "print")] {
        let written = format!("index = 0\n{call}(1 - index) * 7\n");
        assert!(
            meaning_difference(&expected, &translator.to_meta(&written, language).unwrap())
                .is_some()
        );
    }
}

#[test]
fn appends_owned_text_to_file_lines_and_preserves_the_operation_on_readback() {
    let source = r#"from common_library import read_file_lines
rows = read_file_lines("input.txt")
rows.append("extra")
print(len(rows))
"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "python").unwrap();
    for (target, append) in [
        ("rust", r#"rows.push(String::from("extra"));"#),
        ("javascript", r#"rows.push("extra");"#),
        ("go", r#"rows = append(rows, "extra")"#),
    ] {
        let written = translator
            .from_meta(&meta, target, None, Mode::default())
            .unwrap();
        assert!(written.contains(append), "{written}");
        if target == "rust" {
            assert!(
                written.contains("let mut rows = read_file_lines("),
                "{written}"
            );
        }
        let reread = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&meta, &reread), None, "{written}");
    }
    let scalar = translator
        .to_meta(&source.replace("read_file_lines", "read_file"), "python")
        .unwrap();
    let error = translator
        .from_meta(&scalar, "rust", None, Mode::default())
        .unwrap_err();
    assert!(error.to_string().contains("unknown-member"), "{error}");
}

#[test]
fn explicit_meta_concatenation_preserves_the_joined_binding() {
    use universal_translator::meta::{binary, rewrite};

    let translator = Translator::new();
    let source = r#"const base = "alpha"; const joined = `${base}beta`; console.log(joined);"#;
    let expected = translator.to_meta(source, "javascript").unwrap();
    let input = rewrite(expected.clone(), |node| {
        if node.is("Interpolation") {
            let parts = node.node_list("parts");
            return binary("concatenate", parts[0].clone(), parts[1].clone());
        }
        node
    });
    assert!(meaning_difference(&input, &expected).is_some());
    for target in ["javascript", "lua", "rust"] {
        let written = translator
            .from_meta(&input, target, None, Mode::default())
            .unwrap();
        let actual = translator.to_meta(&written, target).unwrap();
        assert!(
            meaning_difference(&expected, &actual).is_none(),
            "{written}"
        );
    }
}

#[test]
fn carries_text_array_lengths_through_c_and_objc_calls() {
    let source = r#"function last(words) { return words[words.length - 1]; } console.log(last(["a", "b c"]));"#;
    let translator = Translator::new();
    let input = translator.to_meta(source, "javascript").unwrap();
    for target in ["c", "objc"] {
        let written = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(written.contains("ut_array_length"));
        let reread = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&input, &reread), None, "{written}");
        assert!(
            translator
                .to_meta(&written.replace("}, 2)", "}, 1)"), target)
                .is_err()
        );
    }
}

#[test]
fn pascal_preserves_non_ascii_array_literals_and_direct_output() {
    let translator = Translator::new();
    let source = r#"const names = ["Sotz’", "😀"];
console.log(names[0]);
console.log("l'été");
console.log("東京😀");"#;
    let report = universal_translator::check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "pascal"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(report.translation.contains("{$codepage utf8}"));
    assert!(report.translation.contains("System.UTF8String('Sotz’')"));
    assert!(report.translation.contains("System.UTF8String('l''été')"));
    assert!(report.translation.contains("System.UTF8String('東京😀')"));
}
