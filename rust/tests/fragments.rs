use std::fs;
use std::path::{Path, PathBuf};

use universal_translator::translator::{Translator, language_ids, machine_target_ids};
use universal_translator::{FragmentKind, Mode, Options, parse_fragment, translate_fragment};

fn fragments() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs/fragments")
}

fn read(path: PathBuf) -> String {
    fs::read_to_string(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

/// Every JavaScript fragment shared with the JavaScript tests.
fn sources() -> Vec<(String, String)> {
    let mut names: Vec<String> = fs::read_dir(fragments())
        .expect("the fragments folder")
        .filter_map(|entry| {
            let name = entry.expect("a fragment entry").file_name();
            name.to_string_lossy()
                .strip_suffix(".js")
                .map(str::to_owned)
        })
        .collect();
    names.sort();
    names
        .into_iter()
        .map(|name| {
            let source = read(fragments().join(format!("{name}.js")));
            (name, source)
        })
        .collect()
}

fn extension(target: &str) -> &'static str {
    match target {
        "javascript" => "js",
        "typescript" => "ts",
        "python" => "py",
        "ruby" => "rb",
        "lua" => "lua",
        "php" => "php",
        "c" => "c",
        "cpp" => "cpp",
        "csharp" => "cs",
        "java" => "java",
        "go" => "go",
        "rust" => "rs",
        "kotlin" => "kt",
        "swift" => "swift",
        "perl" => "pl",
        "dart" => "dart",
        "scala" => "scala",
        "julia" => "jl",
        "r" => "R",
        "groovy" => "groovy",
        "objc" => "m",
        "nim" => "nim",
        "d" => "d",
        "pascal" => "pas",
        "fortran" => "f90",
        "ada" => "adb",
        "vb" => "vb",
        "bash" => "sh",
        "matlab" => "matlab",
        "zig" => "zig",
        "lean" => "lean",
        "rocq" => "v",
        "gml" => "gml",
        other => panic!("no extension for {other}"),
    }
}

fn grammar_languages() -> Vec<&'static str> {
    let machine = machine_target_ids();
    language_ids()
        .into_iter()
        .filter(|language| !machine.contains(language))
        .collect()
}

fn translate(source: &str, from: &str, to: &str) -> String {
    translate_fragment(source, from, to, Options::default())
        .unwrap_or_else(|error| panic!("{from} -> {to}: {error}"))
}

#[test]
fn elixir_statement_fragments_preserve_the_return_scope() {
    let translator = Translator::new();
    for source in [
        "return 42;",
        "return;",
        "if (number <= 1) { return 1; }",
        "while (true) { return 7; }",
        "return 2;\nconsole.log(3);",
    ] {
        let code = translate(source, "javascript", "elixir");
        assert!(code.starts_with("try do\n"));
        assert!(code.contains("throw({:ut_return,"));
        assert!(code.contains("catch\n"));
        assert_eq!(
            translate(&code, "elixir", "javascript"),
            translate(source, "javascript", "javascript")
        );
        assert!(
            translator
                .to_meta(&code.replace("-> value", "-> 0"), "elixir")
                .is_err()
        );
    }
    assert!(
        translator
            .translate("return 42;", "javascript", "elixir", Mode::default())
            .is_err()
    );
}

#[test]
fn lean_nat_match_detects_and_translates_whole() {
    let translator = Translator::new();
    let source = include_str!("../../examples/translation/sum-to.lean");
    let expected = include_str!("../../examples/translation/sum-to.rs");
    let detected = translator.detect_language(source, 1);
    assert_eq!(detected[0].id, "lean");
    assert!(detected[0].reads);
    let result = translator
        .translate_partial(
            source,
            &detected[0].id,
            "rust",
            Options {
                mode: Mode::ContextDependent,
                ..Options::default()
            },
            true,
        )
        .unwrap();
    assert!(result.complete, "{:?}", result.errors);
    assert!(result.errors.is_empty());
    assert_eq!(result.text, expected);
}

#[test]
fn lean_nat_match_accepts_reversed_arms_and_scopes_the_predecessor() {
    let source = "def predecessor (n : Nat) : Nat := match n with
  | n + 1 =>
    n
  | Nat.zero => n
def nonzero (n : Nat) : Bool := match n with | .zero => false | .succ _ => true
";
    let output = translate(source, "lean", "rust");
    assert!(
        output.contains("if n == 0 {\n        return n;"),
        "{output}"
    );
    assert!(
        output.contains("let n: i64 = n - 1;\n        return n;"),
        "{output}"
    );
    assert!(output.contains("fn nonzero(n: i64) -> bool"), "{output}");
    assert!(!output.contains("let _:"), "{output}");
}

#[test]
fn lean_nat_match_rejects_unsupported_incomplete_and_duplicate_patterns() {
    let translator = Translator::new();
    let definition = "def f (n : Nat) : Nat := match n with";
    for (arms, message) in [
        ("| 0 => 0", "Expected \"|\""),
        (
            "| 0 => 0 | Nat.zero => 1",
            "Expected just the zero and successor patterns",
        ),
        (
            "| 0 => 0 | Nat.succ k => k | _ => 1",
            "Expected just the zero and successor patterns",
        ),
        ("| 0 => 0 | k + 2 => k", "Expected a Nat successor pattern"),
        (
            "| 0 => 0 | Nat.succ k => k - n",
            "Unsupported arithmetic in a Nat match arm",
        ),
    ] {
        let error = translator
            .to_meta(&format!("{definition} {arms}"), "lean")
            .unwrap_err();
        assert!(error.to_string().contains(message), "{error}");
    }
}

#[test]
fn reads_back_python_pass_in_an_empty_constructor() {
    let javascript = "class Counter {
    constructor() {
    }
    read() {
        return 0;
    }
}
";
    let python = translate(javascript, "javascript", "python");
    assert!(python.contains("def __init__(self):\n        pass\n"));
    assert_eq!(translate(&python, "python", "javascript"), javascript);
}

fn error(source: &str, from: &str) -> String {
    parse_fragment(source, from)
        .err()
        .unwrap_or_else(|| panic!("{source:?} should not be complete"))
        .to_string()
}

#[test]
fn translates_a_standalone_class_with_an_instance_method_in_both_directions() {
    let javascript = "class Counter {
    constructor(self) {
        this.value = self;
    }
    read() {
        return this.value;
    }
}
";
    let python = "class Counter:
    def __init__(self_, self):
        self_.value = self
    def read(self):
        return self.value
";
    assert_eq!(
        parse_fragment(javascript, "javascript").unwrap().kind,
        FragmentKind::Definitions
    );
    assert_eq!(translate(javascript, "javascript", "python"), python);
    assert_eq!(translate(python, "python", "javascript"), javascript);
}

#[test]
fn reads_a_whole_program_functions_or_statements() {
    let kinds: Vec<(String, &str)> = sources()
        .into_iter()
        .map(|(name, source)| {
            let kind = parse_fragment(&source, "javascript").unwrap().kind;
            (name, kind.as_str())
        })
        .collect();
    let expected = [
        ("block", "statements"),
        ("declaration", "statements"),
        ("function", "functions"),
        ("functions", "functions"),
        ("print", "statements"),
        ("program", "program"),
        ("statement", "statements"),
    ]
    .map(|(name, kind)| (name.to_owned(), kind));
    assert_eq!(kinds, expected);
    assert_eq!(
        FragmentKind::ALL.map(FragmentKind::as_str),
        ["program", "functions", "definitions", "statements"]
    );
}

#[test]
fn keeps_a_whole_program_with_its_main_function() {
    let rust = "fn main() {\n    println!(\"hi\");\n}\n";
    assert_eq!(
        parse_fragment(rust, "rust").unwrap().kind,
        FragmentKind::Program
    );
    assert_eq!(translate(rust, "rust", "python"), "print(\"hi\")\n");
}

#[test]
fn writes_statements_and_functions_without_a_main_or_a_class() {
    let sources = sources();
    let source = |wanted: &str| {
        sources
            .iter()
            .find(|(name, _)| name == wanted)
            .map(|(_, source)| source.clone())
            .unwrap()
    };
    assert_eq!(translate("x = x + 1;", "javascript", "java"), "x += 1;\n");
    assert!(!translate(&source("function"), "javascript", "java").contains("class"));
    assert!(!translate(&source("print"), "javascript", "c").contains("main"));
    let translator = Translator::new();
    assert_eq!(
        translator
            .translate_fragment("x = 2", "python", "ruby", Options::default())
            .unwrap(),
        translate("x = 2", "python", "ruby")
    );
}

#[test]
fn matches_the_shared_goldens_and_reads_them_back() {
    for (name, source) in sources() {
        let again = translate(&source, "javascript", "javascript");
        for target in grammar_languages() {
            let path = fragments()
                .join("translated")
                .join(&name)
                .join(format!("{name}.{}", extension(target)));
            let text = translate(&source, "javascript", target);
            assert_eq!(text, read(path), "{name} -> {target}");
            assert_eq!(
                translate(&text, target, "javascript"),
                again,
                "{name} {target} -> javascript"
            );
        }
    }
}

#[test]
fn incomplete_fragments_fail_with_the_reason_and_the_line() {
    let failures = [
        (
            "javascript",
            "function square(value) {\n  return value * value;\n",
            "The fragment is not complete: it ends before its closing (line 2)",
        ),
        (
            "javascript",
            "if (x > 0) {\n  x = 0;\n",
            "The fragment is not complete: it ends before its closing (line 2)",
        ),
        (
            "javascript",
            "let y = (1 + 2;",
            "The fragment is not complete: Expected \")\" but found \";\" (line 1)",
        ),
        (
            "python",
            "def square(value):\n",
            "The fragment is not complete: it ends before its closing (line 1)",
        ),
        (
            "pascal",
            "function Square(Value: Int64): Int64;\nbegin\n  Exit(Value * Value);\n",
            "The fragment is not complete: it ends before its closing (line 3)",
        ),
        ("javascript", "  \n", "The fragment is empty"),
    ];
    for (from, source, message) in failures {
        assert_eq!(error(source, from), message, "{from} {source:?}");
    }
}

#[test]
fn reads_and_writes_a_sentence_as_a_statement() {
    assert_eq!(
        translate("Change x to x plus 1.", "english", "javascript"),
        "x += 1;\n"
    );
    assert!(translate("x = x + 1;", "javascript", "english").contains('x'));
}

#[test]
fn rejects_statements_and_functions_for_machine_targets() {
    for target in machine_target_ids() {
        assert_eq!(
            translate_fragment("x = x + 1;", "javascript", target, Options::default())
                .unwrap_err()
                .to_string(),
            format!(
                "Machine targets hold whole programs only, not statements on their own ({target})"
            )
        );
    }
}

#[test]
fn ends_every_rocq_function_group_with_its_period() {
    let source = read(fragments().join("functions.js"));
    let functions = translate(&source, "javascript", "rocq");
    assert!(functions.trim_end().ends_with('.'), "{functions}");
    assert!(!functions.contains("fragmentEnd"), "{functions}");
}

#[test]
fn reads_the_length_of_an_array_the_fragment_only_indexes() {
    let fragment = |source: &str, from: &str, to: &str| {
        translate_fragment(source, from, to, Options::default())
            .unwrap_or_else(|error| panic!("{from} -> {to}: {error}"))
    };
    let looped =
        "for (let index = 0; index < numbers.length; index++) {\n    total += numbers[index];\n}\n";
    assert_eq!(
        fragment(looped, "javascript", "python"),
        "for index in range(len(numbers)):\n    total += numbers[index]\n"
    );
    for to in ["python", "english", "arabic", "fortran", "minimal-english"] {
        let written = fragment(looped, "javascript", to);
        assert_eq!(fragment(&written, to, "javascript"), looped, "{to}");
    }
}

#[test]
fn standalone_comments_use_the_same_meta_translation_as_programs() {
    let source = "// Leap year in JavaScript\n";
    let expected = "# Leap year in Perl\n";
    let translator = Translator::new();
    let options = || Options {
        mode: Mode::ContextDependent,
        ..Options::default()
    };
    let program = translator
        .translate(source, "javascript", "perl", Mode::ContextDependent)
        .unwrap();
    assert!(program.contains(expected));
    let fragment = translator
        .translate_fragment(source, "javascript", "perl", options())
        .unwrap();
    assert_eq!(fragment, expected);
    let partial = translator
        .translate_partial(source, "javascript", "perl", options(), true)
        .unwrap();
    assert!(partial.complete);
    assert_eq!(partial.text, expected);
    assert_eq!(
        translate_fragment("-- one\n-- two\n", "lua", "javascript", Options::default()).unwrap(),
        "// one\n// two\n"
    );
}

#[test]
fn extracted_returns_are_not_script_exit_codes() {
    let t = Translator::new();
    for target in [
        "ruby", "lua", "lua@5.3", "lua@5.1", "php", "php@7", "php@5", "swift", "swift@2",
        "swift@1", "perl", "r", "groovy", "nim", "bash", "crystal",
    ] {
        for source in ["return 42;", "if (x < 2) { return x; }", "return;"] {
            let code = translate(source, "javascript", target);
            assert_eq!(
                translate(&code, target, "javascript"),
                translate(source, "javascript", "javascript"),
                "{target}: {code}"
            );
        }
        assert!(
            t.translate("return 42;", "javascript", target, Mode::default())
                .unwrap_err()
                .to_string()
                .contains("entry point"),
            "{target}"
        );
    }
}

#[test]
fn bash_expressions_expand_as_words_without_invoking_commands() {
    for source in [
        "probe",
        "\"not a command\"",
        "\"--\"",
        "42",
        "true",
        "2 + 3",
        "1.25",
        "[1, 2]",
        "[1.0, 2.5]",
        "`prefix ${probe}!`",
        "1.25 + 2.75",
    ] {
        let code = translate(source, "javascript", "bash");
        assert!(code.contains("builtin : "), "{code}");
        assert_eq!(
            translate(&code, "bash", "javascript"),
            translate(source, "javascript", "javascript"),
            "{code}"
        );
    }
    let t = Translator::new();
    for source in [
        "builtin : 1 2",
        "builtin() { echo 1; }\nbuiltin : 2",
        "builtin : (1 2)",
    ] {
        assert!(t.to_meta(source, "bash").is_err(), "{source}");
    }
}

#[test]
fn standalone_filled_arrays_keep_the_fill_and_avoid_binding_the_length() {
    let expression = "new Array(values + 1).fill(7);";
    for to in [
        "javascript@es5",
        "java",
        "java@5",
        "java@1.4",
        "d",
        "csharp",
        "csharp@6",
        "csharp@5",
        "c",
        "cpp",
        "objc",
        "zig",
        "ada",
        "lua",
        "lua@5.1",
        "lua@5.3",
        "pascal",
        "vb",
        "bash",
    ] {
        let output = translate(expression, "javascript", to);
        assert!(output.contains('7'), "{to}: {output}");
        let lower = output.to_lowercase();
        assert!(
            lower.contains("values") && lower.contains("items"),
            "{to}: {output}"
        );
        assert_eq!(
            output,
            translate(&format!("const items = {expression}"), "javascript", to),
            "{to}"
        );
        if to == "ada" {
            assert!(
                output.trim_end().ends_with("begin\n    null;\nend;"),
                "{output}"
            );
        }
    }
    assert_eq!(
        translate(expression, "javascript", "javascript").trim(),
        expression
    );
}

#[test]
fn sql_scalar_fragments_do_not_turn_into_prints() {
    for (source, sql) in [
        ("42", "42"),
        (r#""O'Reilly""#, "'O''Reilly'"),
        ("limit + 1", r#"("limit" + 1)"#),
        ("3.0 / 2", "(3.0 / 2)"),
        ("celsius * 9.0 / 5", r#"(("celsius" * 9.0) / 5)"#),
        ("(count + 2) * 3", r#"(("count" + 2) * 3)"#),
        ("value % 2 === 0", r#"(("value" % 2) = 0)"#),
        ("number !== 1", r#"("number" <> 1)"#),
        ("[1.0, 2.5]", r#"json_array(1.0, 2.5)"#),
        (
            "measurements[0] + 2.75",
            r#"(json_extract("measurements", printf('$[%d]', 0)) + 2.75)"#,
        ),
        (
            "numbers[index + 1]",
            r#"json_extract("numbers", printf('$[%d]', ("index" + 1)))"#,
        ),
        ("numbers.length", r#"json_array_length("numbers")"#),
        ("Math.abs(value)", r#"abs("value")"#),
        ("factorial(number)", r#"ut_call('factorial', "number")"#),
        (
            "f(g(a, b), 3)",
            r#"ut_call('f', ut_call('g', "a", "b"), 3)"#,
        ),
        ("toCelsius(99.5)", "ut_call('toCelsius', 99.5)"),
        ("abs(-3)", "ut_call('abs', -3)"),
        (r#"repeat("😀", 2)"#, "ut_call('repeat', '😀', 2)"),
    ] {
        let written = translate(source, "javascript", "sql");
        assert_eq!(written.trim(), sql);
        assert_eq!(
            translate(&written, "sql", "javascript"),
            translate(source, "javascript", "javascript")
        );
    }
    assert_eq!(
        translate("SELECT 42;", "sql", "javascript").trim(),
        "console.log(42);"
    );
    for source in [
        "SELECT",
        "1 +",
        "1, 2",
        "1 FROM x",
        "1; SELECT 2;",
        "1 -- title",
        "1 IS NULL",
        "abs(1, 2)",
        "json_extract(numbers, 1)",
        "json_extract(numbers, printf('bad', 2))",
        "json_extract(numbers, printf('$[%d]', -1))",
        "json_extract(numbers, printf('$[%d]', 1.5))",
        "json_array_length(1, 2)",
        "json_array(unknown(1))",
        "ut_call()",
        r#"ut_call("column", 1)"#,
        "ut_call('a.b', 1)",
        "ut_call('f)', 1)",
        "ut_call('f', unknown(1))",
    ] {
        assert!(parse_fragment(source, "sql").is_err(), "{source}");
    }
}

#[test]
fn value_returns_in_result_variable_languages_preserve_their_function_scope() {
    for to in ["fortran", "matlab"] {
        for input in [
            "return 42;",
            "if (x < 2) { return x; }",
            "if (x < 2) { return x; } return 3;",
            "return ut_fragment_result + 1;",
        ] {
            let output = translate(input, "javascript", to);
            assert!(
                output.contains("return") && !output.contains("stop "),
                "{to}: {output}"
            );
            assert_eq!(
                translate(&output, to, "javascript"),
                translate(input, "javascript", "javascript")
            );
        }
        let ordinary = if to == "matlab" {
            "ut_fragment_result = x;\nreturn;"
        } else {
            "ut_fragment_result = x\nreturn"
        };
        assert!(!translate(ordinary, to, "javascript").contains("return x;"));
    }
}

#[test]
fn nested_return_in_a_result_body_keeps_its_scalar_helpers() {
    let (helpers, palindrome) = include_str!("../../examples/programs/palindrome-detection.js")
        .split_once("function palindrome(input) {")
        .unwrap();
    let (_, loop_body) = palindrome.split_once("  for (").unwrap();
    let (body, _) = loop_body.split_once("  return 'yes';").unwrap();
    let input = format!("{helpers}for ({body}");
    for to in ["fortran", "matlab"] {
        let output = translate(&input, "javascript", to);
        assert_eq!(
            translate(&output, to, "javascript"),
            translate(&input, "javascript", "javascript")
        );
    }
}

#[test]
fn agda_fragments_close_the_continuation() {
    for input in [
        "return 42;",
        "if (x < 2) { return x; }",
        "if (x < 0) { console.log(1); } else if (x < 3) { console.log(2); } else { console.log(x); }",
        "for (const line of lines) { console.log(line); }",
        "x + 1",
        "[]",
        "console.log(Math.abs(signedValue));",
        "import { stackPop } from './common-library.mjs';\nconsole.log(stackPop(stack));",
        "import { queuePeek } from './common-library.mjs';\nconsole.log(queuePeek(queue));",
        "function isSmall(n) { if (n < 2) {return true;} return false; }",
    ] {
        let output = translate(input, "javascript", "agda");
        assert_eq!(
            translate(&output, "agda", "javascript"),
            translate(input, "javascript", "javascript")
        );
    }
    assert_eq!(
        translate("return 42;", "javascript", "agda"),
        "(next (yield (integer (pos 42))) done)\n"
    );
    for source in [
        "(next (yield (integer (pos 42))) (",
        "(next (yield unit) done) done",
    ] {
        assert!(parse_fragment(source, "agda").is_err());
    }
}

#[test]
fn sqlite_unicode_projections_preserve_shared_text_operations() {
    for expression in [
        r#"ut_scalar_length("word")"#,
        r#"ut_utf16_length("word")"#,
        r#"ut_scalar_at("word", 2)"#,
        r#"ut_scalar_slice("word", -2, 3)"#,
        "ut_compare('😀', '')",
        r#"ut_join('Item ', ("index" + 1), ': ', ut_scalar_at("word", 1))"#,
    ] {
        let js = translate(expression, "sql", "javascript");
        assert_eq!(translate(&js, "javascript", "sql").trim(), expression);
    }
    for source in [
        "ut_scalar_length(1)",
        r#"ut_scalar_at("value", 1.25)"#,
        r#"ut_scalar_slice("word", 1)"#,
        "ut_compare(1, 2)",
        "ut_join('value', TRUE)",
        "ut_join('flag', (1 = 2))",
        "ut_join('value', 1.25)",
        "ut_join('alone')",
        "ut_remove_file('x')",
    ] {
        assert!(parse_fragment(source, "sql").is_err(), "{source}");
    }
}

#[test]
fn sqlite_host_projections_preserve_bindings_and_isolate_effects() {
    for expression in [
        "ut_collection('stack-create')",
        r#"ut_collection('queue-enqueue', "items", 2)"#,
        r#"ut_collection('queue-dequeue', "items")"#,
        r#"ut_collection('map-set', "colors", 'blue', 23)"#,
        r#"ut_join("key", ' ', ut_collection('map-get', "colors", "key"))"#,
        r#"ut_array_fill(("limit" + 1), 1)"#,
        r#"ut_scalar_characters("word")"#,
        "ut_arguments()",
        "ut_read_line()",
        "ut_read_file('in.txt')",
        "ut_read_file_lines('in.txt')",
        r#"ut_write_file('out.txt', "contents")"#,
    ] {
        let js = translate(expression, "sql", "javascript");
        assert_eq!(translate(&js, "javascript", "sql").trim(), expression);
    }
    for to in ["javascript", "javascript@es5", "typescript"] {
        for expression in [
            "ut_collection('stack-create')",
            "ut_call('stackCreate')",
            "ut_read_line()",
        ] {
            let js = translate(expression, "sql", to);
            assert_eq!(translate(&js, to, "sql").trim(), expression);
        }
    }
    for source in [
        "ut_collection('unknown')",
        r#"ut_collection('stack-create', "items")"#,
        r#"ut_collection('map-set', "colors", 'blue')"#,
        "ut_collection('map-get', 5, 'blue')",
        r#"ut_collection('stack-pop', "a") + 1"#,
        "ut_join(ut_read_line(), ut_read_line())",
        "ut_write_file('x')",
        "ut_arguments(1)",
        "ut_array_fill(1.25, 0)",
        "ut_scalar_characters(1)",
    ] {
        assert!(parse_fragment(source, "sql").is_err(), "{source}");
    }
}

#[test]
fn sql_statements_preserve_single_row_bindings_output_and_returns() {
    for (source, sql) in [
        (
            "const itemCount = numbers.length;",
            r#"UPDATE "ut_frame" AS "ut_declare" SET "itemCount" = json_array_length("numbers");"#,
        ),
        (
            "const measurements = [1.0, 2.5];",
            r#"UPDATE "ut_frame" AS "ut_declare" SET "measurements" = json_array(1.0, 2.5);"#,
        ),
        (
            "total += number;",
            r#"UPDATE "ut_frame" SET "total" = ("total" + "number");"#,
        ),
        (
            "numbers[i] = 3;",
            r#"UPDATE "ut_frame" SET "numbers" = json_replace("numbers", printf('$[%d]', "i"), 3);"#,
        ),
        (
            "return total;",
            r#"INSERT INTO "ut_return" ("value") SELECT "total" FROM "ut_frame";"#,
        ),
        ("return;", r#"INSERT INTO "ut_return" DEFAULT VALUES;"#),
        (
            "console.log(number);",
            r#"INSERT INTO "ut_output" ("line") SELECT "number" FROM "ut_frame";"#,
        ),
        (
            "console.log(number === 1);",
            r#"INSERT INTO "ut_output" ("line") SELECT iif(("number" = 1), 'true', 'false') FROM "ut_frame";"#,
        ),
    ] {
        let output = translate(source, "javascript", "sql");
        assert_eq!(output.trim(), sql);
        assert_eq!(
            translate(&output, "sql", "javascript"),
            translate(source, "javascript", "javascript")
        );
    }
    for source in [
        r#"UPDATE "data" SET "total" = 1;"#,
        r#"UPDATE "ut_frame" SET "id" = 1; DELETE FROM "data";"#,
        r#"UPDATE "ut_frame" SET "id" = 1 WHERE "x";"#,
        r#"UPDATE "ut_frame" SET "items" = json_replace("other", printf('$[%d]', 0), 2);"#,
        r#"UPDATE "ut_frame" SET "items" = json_replace("items", printf('$[%d]', 1.1), 2);"#,
        r#"INSERT INTO "ut_return" ("value") SELECT 1 FROM "other";"#,
        r#"INSERT INTO "ut_output" ("line") SELECT 1, 2 FROM "ut_frame";"#,
    ] {
        assert!(parse_fragment(source, "sql").is_err(), "{source}");
    }
}

#[test]
fn sql_control_flow_preserves_branches_nested_loops_updates_and_functions() {
    for source in [
        "if (a < b) { return a; } else if (a === b) { return; } else { return b; }",
        "for (const item of items) { if (item === wanted) { return item; } console.log(item); }",
        "for (let i = 0; i < size; i++) { while (items[i] < i) { items[i] += 1; } }",
        "function sumUp(count) { let total = 0; for (let i = 0; i < count; i++) { total += i; } return total; }",
        "function factorial(n) { if (n <= 1) { return 1; } return n * factorial(n - 1); }",
    ] {
        let sql = translate(source, "javascript", "sql");
        assert!(sql.contains(r#"AFTER UPDATE OF "tick""#));
        assert_eq!(
            translate(&sql, "sql", "javascript"),
            translate(source, "javascript", "javascript")
        );
    }
}

#[test]
fn sql_control_flow_rejects_altered_targets_and_extra_effects() {
    let sql = translate("while (a > 0) { a -= 1; }", "javascript", "sql");
    for changed in [
        sql.replace("'1_b1',", "'1',"),
        sql.replace("END;", "DELETE FROM ut_frame;\nEND;"),
        format!("{sql}DROP TABLE ut_frame;"),
    ] {
        assert_ne!(changed, sql);
        assert!(parse_fragment(&changed, "sql").is_err(), "{changed}");
    }
}

#[test]
fn python_fragment_escapes_a_free_loop_variable_but_keeps_the_builtin() {
    assert_eq!(translate("pass", "javascript", "python"), "pass_\n");
    assert_eq!(translate("pass + 1", "javascript", "python"), "pass_ + 1\n");
    assert_eq!(translate("print", "javascript", "python"), "print\n");
}

#[test]
fn python_fragment_does_not_repeat_a_helper_with_a_matching_index_parameter() {
    let python = r#"# Universal Translator Unicode scalar operation: ut_scalar_at
def ut_scalar_at(text, index):
    return text[index:index + 1] if index >= 0 else ""

for index in range(size):
    first = ut_scalar_at(input, index)
"#;
    assert_eq!(translate(python, "python", "python"), python);
}

#[test]
fn python_fragment_keeps_the_binding_and_arguments_of_a_map_mutation() {
    let js = r#"import { mapSet } from './common-library.mjs';
mapSet(colors, "blue", 2);
"#;
    let python = r#"from common_library import map_set
map_set(colors, "blue", 2)
"#;
    assert_eq!(translate(js, "javascript", "python"), python);
    assert_eq!(translate(python, "python", "javascript"), js);
}

#[test]
fn rust_fragment_keeps_the_binding_and_mutable_map_argument() {
    let js = r#"import { mapSet } from './common-library.mjs';
mapSet(colors, "blue", 2);
"#;
    let rust = r#"mod common_library;
use common_library::{map_set};
map_set(&mut colors, "blue", 2);
"#;
    assert_eq!(translate(js, "javascript", "rust"), rust);
    assert_eq!(translate(rust, "rust", "javascript"), js);
}

#[test]
fn rust_fragment_does_not_repeat_a_helper_with_a_matching_index_parameter() {
    let python = r#"# Universal Translator Unicode scalar operation: ut_scalar_at
def ut_scalar_at(text, index):
    return text[index:index + 1] if index >= 0 else ""

for index in range(size):
    first = ut_scalar_at(input, index)
"#;
    let rust = translate(python, "python", "rust");
    assert_eq!(rust.matches("fn ut_scalar_at(").count(), 1);
    assert_eq!(translate(&rust, "rust", "python"), python);
}

#[test]
fn python_fragment_preserves_truncating_arithmetic_helpers() {
    let js = "number % 15;\n";
    let python = translate(js, "javascript", "python");
    assert!(python.contains("def ut_integer_divide("));
    assert!(python.contains("def ut_integer_remainder("));
    assert_eq!(translate(&python, "python", "javascript"), js);
}
