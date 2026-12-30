//! Versions of popular languages (javascript@es5, php@5, csharp@5). The
//! JavaScript twin is js/tests/language-versions.test.js.

use std::fs;
use std::path::Path;

use universal_translator::{Mode, Options, Translator, check_equivalence, translate, versions_of};

const SOURCE: &str = "const n = 7;\n\
const half = Math.trunc(n / 2);\n\
console.log(`n is ${n}, half ${half}`);\n\
const items = new Array(3).fill(0);\n\
const list = [1, 2, 3];\n\
console.log(list.length);\n";

fn written(source: &str, to: &str) -> String {
    translate(source, "javascript", to, Mode::default())
        .unwrap_or_else(|error| panic!("javascript -> {to}: {error}"))
}

fn to(target: &str) -> String {
    written(SOURCE, target)
}

fn tasks() -> Vec<(String, String)> {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs");
    let mut tasks: Vec<(String, String)> = fs::read_dir(folder)
        .unwrap()
        .map(|entry| entry.unwrap().path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "js"))
        .map(|path| {
            let name = path.file_stem().unwrap().to_string_lossy().into_owned();
            (name, fs::read_to_string(&path).unwrap())
        })
        .collect();
    tasks.sort();
    tasks
}

#[test]
fn lists_the_newer_version_first_as_the_default() {
    for (id, versions) in [
        ("javascript", ["es6", "es5"]),
        ("php", ["7", "5"]),
        ("csharp", ["6", "5"]),
        ("scala", ["2.10", "2.9"]),
    ] {
        let listed: Vec<&str> = versions_of(id).iter().map(|v| v.version).collect();
        assert_eq!(listed, versions, "{id}");
        assert!(versions_of(id)[0].default, "{id}");
    }
}

#[test]
fn writes_ecmascript_5_with_var_plus_and_a_fill_loop() {
    let es5 = to("javascript@es5");
    for word in ["let ", "const ", ".fill(", "`"] {
        assert!(!es5.contains(word), "{word}: {es5}");
    }
    assert!(es5.contains("var n = 7;"), "{es5}");
    assert!(
        es5.contains("console.log(\"n is \" + String(n) + \", half \" + String(half));"),
        "{es5}"
    );
    assert!(es5.contains("var half = ut_trunc(n / 2);"), "{es5}");
    assert!(es5.contains("var items = new Array(3);"), "{es5}");
    assert!(
        es5.contains("for (var arrayFillIndex = 0; arrayFillIndex < 3; arrayFillIndex++) {"),
        "{es5}"
    );
}

#[test]
fn preserves_wide_es5_quotients_and_rounding_direction() {
    let source = "console.log(Math.trunc(8589934595 / 2));\n\
                  console.log(Math.trunc(-8589934595 / 2));\n\
                  console.log(Math.floor(-8589934595 / 2));\n\
                  console.log(Math.trunc(-1 / 2));";
    let to = "javascript@es5";
    let output = written(source, to);
    assert!(
        !output.contains("~~") && !output.contains("Math.trunc"),
        "{output}"
    );
    assert!(output.contains("value < 0 ? Math.ceil(value) : Math.floor(value)"));
    let check = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (Some(&output), to),
        Options::default(),
    )
    .unwrap();
    assert!(check.equivalent, "{:?}", check.differences);
}

#[test]
fn keeps_the_default_javascript_for_the_newer_version() {
    let es6 = to("javascript");
    assert!(es6.contains("const n = 7;"), "{es6}");
    assert!(es6.contains("`n is ${n}, half ${half}`"), "{es6}");
    assert!(es6.contains("Math.trunc(n / 2)"), "{es6}");
    assert_eq!(to("javascript@es6"), es6);
}

#[test]
fn writes_php_5_with_int_and_array_and_php_7_with_intdiv() {
    let php5 = to("php@5");
    assert!(php5.contains("$half = (int) ($n / 2);"), "{php5}");
    assert!(php5.contains("array(1, 2, 3)"), "{php5}");
    assert!(!php5.contains("intdiv") && !php5.contains("[1, 2, 3]"));
    let php7 = to("php");
    assert!(php7.contains("$half = intdiv($n, 2);"), "{php7}");
    assert!(php7.contains("[1, 2, 3]"), "{php7}");
    assert_eq!(to("php@7"), php7);
}

#[test]
fn writes_csharp_5_without_string_interpolation() {
    let csharp5 = to("csharp@5");
    assert!(
        csharp5.contains(
            "\"n is \" + System.Convert.ToString(n) + \", half \" + System.Convert.ToString(half)"
        ),
        "{csharp5}"
    );
    assert!(!csharp5.contains("$\""), "{csharp5}");
    assert!(to("csharp").contains("$\"n is {n}, half {half}\""));
}

#[test]
fn refuses_a_version_a_language_does_not_have() {
    for (target, message) in [
        ("javascript@es3", "javascript has no version \"es3\""),
        ("php@4", "php has no version \"4\""),
        ("csharp@1", "csharp has no version \"1\""),
    ] {
        let error = translate(SOURCE, "javascript", target, Mode::default()).unwrap_err();
        assert!(error.to_string().contains(message), "{error}");
    }
}

#[test]
fn distinguishes_an_array_element_from_its_numeric_size_before_filling() {
    for arg in [r#""12""#, "label", "true"] {
        for (from, suffix) in [
            (
                "javascript@es5",
                "; for (var i = 0; i < a.length; i++) a[i] = 9;",
            ),
            ("javascript", ".fill(9);"),
            ("typescript", ".fill(9);"),
        ] {
            let source = format!(r#"var label = "12"; var a = new Array({arg}){suffix}"#);
            let output = translate(&source, from, "python", Mode::default()).unwrap();
            assert!(output.contains("[9] * 1"), "{output}");
        }
    }
    let call =
        r#"function label() { console.log(7); return "x"; } var a = new Array(label()).fill(9);"#;
    let error = translate(call, "javascript", "python", Mode::default()).unwrap_err();
    assert!(error.to_string().contains("Array element"), "{error}");
}

#[test]
fn preserves_distinct_sigil_variables_and_single_numeric_text_fields() {
    let source = "function digits(n) { return `${n}`; }\n\
                  const dog = 1; const Dog = 2; const DOG = 3; const Δ = 4;\n\
                  console.log(digits(dog + Dog + DOG + Δ));";
    for to in ["php", "php@5", "perl"] {
        let output = written(source, to);
        let check = check_equivalence(
            &Translator::new(),
            (source, "javascript"),
            (Some(&output), to),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
    }
}

#[test]
fn recognizes_php_array_push_only_for_one_discarded_append() {
    let source = "const values = [1]; values.push(3); console.log(values[1]);";
    for to in ["php", "php@5"] {
        let output = written(source, to);
        assert!(output.contains("array_push($values, 3);"));
        assert!(read(&output, to).contains("values.push(3);"));
    }
    for line in [
        "$size = array_push($values, 3);",
        "array_push($values, 3, 4);",
        "$values = 2; array_push($values, 3);",
    ] {
        assert!(!read(&format!("<?php\n{line}\n"), "php").contains("values.push("));
    }
}

#[test]
fn keeps_single_fields_inside_comparisons_and_call_arguments() {
    let source = r#"function equal(left, right) { return left === right; }
const n = 7;
const text = "7";
if (text === `${n}` && `${n}` !== "8" && equal(`${n}`, text)) { console.log(n); }"#;
    for target in [
        "javascript@es5",
        "python@3.5",
        "python@2",
        "csharp@5",
        "scala@2.9",
    ] {
        let output = written(source, target);
        let check = check_equivalence(
            &Translator::new(),
            (source, "javascript"),
            (Some(&output), target),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{target}: {:?}", check.differences);
    }
    let shadowed = "function String(n) { return n + 1; } if (String(4) === 5) { console.log(4); }";
    assert!(read(shadowed, "javascript@es5").contains("string(4)"));
}

#[test]
fn keeps_single_and_adjacent_fields_in_concatenated_text() {
    let source = r#"function digits(n) { return `${n}`; }
let out = `${3}`;
const label = "rank";
out = `${out}${label} - ${digits(4)}`;
console.log(out);"#;
    for target in [
        "javascript@es5",
        "csharp@5",
        "python@2",
        "python@3.5",
        "scala@2.9",
    ] {
        let output = written(source, target);
        let check = check_equivalence(
            &Translator::new(),
            (source, "javascript"),
            (Some(&output), target),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{target}: {:?}", check.differences);
    }
    let shadowed = "function String(n) { return n + 1; } var v = String(4);";
    assert!(read(shadowed, "javascript@es5").contains("string(4)"));
}

#[test]
fn reads_complete_es5_array_fills_back_as_filled_arrays() {
    let source = "const first = new Array(3).fill(7);\n\
                  const second = new Array(4).fill(2);\n\
                  console.log(first[1] + second[3]);\n";
    let es5 = written(source, "javascript@es5");
    let check = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (Some(&es5), "javascript@es5"),
        Options::default(),
    )
    .unwrap();
    assert!(check.equivalent, "{:?}", check.differences);
}

#[test]
fn fills_the_allocated_es5_length_once_even_for_a_computed_size() {
    for (size, fill) in [
        ("n + 2", "1"),
        ("n", "\"\""),
        ("n", "\"😀\""),
        ("size(n)", "0"),
    ] {
        let source = format!(
            "function size(n) {{ return n + 1; }}\n\
             function first(n) {{\n\
             const values = new Array({size}).fill({fill});\n\
             return values[0];\n\
             }}\nconsole.log(first(3));"
        );
        let es5 = written(&source, "javascript@es5");
        assert!(es5.contains("arrayFillIndex < values.length;"), "{es5}");
        let check = check_equivalence(
            &Translator::new(),
            (&source, "javascript"),
            (Some(&es5), "javascript@es5"),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{:?}", check.differences);
    }
}

#[test]
fn leaves_dynamic_fills_explicit_when_length_or_effects_could_differ() {
    let fill = "var n = 3; var values = new Array(n); for (var i = 0; i < values.length; i++) values[i] = \"\";";
    for source in [
        fill.replace("values.length", "other.length"),
        fill.replace("values.length", "n - 1"),
        fill.replace("\"\"", "next()"),
        format!("{fill} console.log(i);"),
    ] {
        let output = read(&source, "javascript@es5");
        assert!(output.contains("new Array(n);"), "{output}");
    }
}

#[test]
fn uses_a_private_es5_fill_counter_when_another_function_uses_index() {
    let source = "function cursor() { const index = 3; return index; }\n\
                  function external() { return arrayFillIndex(); }\n\
                  const values = new Array(2).fill(-2.5);\n\
                  console.log(cursor() + values[0]);";
    let es5 = written(source, "javascript@es5");
    assert!(es5.contains("for (var arrayFillIndex2 = 0;"), "{es5}");
    let check = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (Some(&es5), "javascript@es5"),
        Options::default(),
    )
    .unwrap();
    assert!(check.equivalent, "{:?}", check.differences);
}

#[test]
fn keeps_sparse_es5_arrays_and_preserves_visible_fill_cursors() {
    let shadowed = "function build(Array) { return new Array(3).fill(9); }";
    let output = written(shadowed, "javascript@es5");
    assert!(output.contains("function build(Array)"));
    assert!(output.contains("new Array(3).fill(9)"));
    let sparse = "var values = new Array(3);\n";
    let fill = "for (var index = 0; index < 3; index++) values[index] = 7;\n";
    for source in [
        format!("{sparse}console.log(values[0]);\n"),
        format!(
            "{sparse}{}console.log(values[2]);\n",
            fill.replace("< 3", "< 2")
        ),
        format!("{sparse}{fill}console.log(index);\n"),
        format!("var Array = constructor;\n{sparse}{fill}"),
        format!("function build(Array) {{ {sparse}{fill} return values; }}"),
        format!("function build(index) {{ {sparse}{fill} return values; }}"),
        format!(
            "{sparse}{}console.log(values[0]);\n",
            fill.replace("= 7", "= valueAt()")
        ),
    ] {
        let output = read(&source, "javascript@es5");
        assert!(output.contains("new Array(3);"), "{output}");
    }
}

#[test]
fn reads_every_version_back_as_the_same_program() {
    let source = "const list = [1, 2, 3];\nconsole.log(Math.trunc(7 / 2));\n";
    let python = written(source, "python");
    for (target, language) in [
        ("javascript@es5", "javascript"),
        ("php@5", "php"),
        ("csharp@5", "csharp"),
    ] {
        let text = written(source, target);
        let back = translate(&text, language, "python", Mode::default()).unwrap();
        assert_eq!(back, python, "{target}: {text}");
    }
}

#[test]
fn translates_every_example_program_in_every_new_version() {
    let translator = Translator::new();
    for target in ["javascript@es5", "php@5", "csharp@5"] {
        for (task, source) in tasks() {
            if !translator
                .unsupported_concepts(&source, "javascript", target, Options::default())
                .expect("the declined concepts")
                .is_empty()
            {
                continue; // Declined by the support declarations.
            }
            assert!(!written(&source, target).is_empty(), "{task} in {target}");
        }
    }
}

#[test]
fn writes_no_let_const_or_fill_in_any_ecmascript_5_example() {
    let translator = Translator::new();
    for (task, source) in tasks() {
        if !translator
            .unsupported_concepts(&source, "javascript", "javascript@es5", Options::default())
            .expect("the declined concepts")
            .is_empty()
        {
            continue; // Declined by the support declarations.
        }
        let es5 = written(&source, "javascript@es5");
        assert!(!es5.contains(".fill("), "{task}");
        assert!(
            es5.lines().all(|line| {
                let line = line.trim_start();
                !line.starts_with("let ")
                    && !line.starts_with("const ")
                    && !(line.starts_with("for (") && line.contains(" of "))
            }),
            "{task}: {es5}"
        );
    }
}

#[test]
fn counts_over_the_indexes_of_an_array_where_ecmascript_5_has_no_for_of() {
    let source = "const list = [1, 2, 3];\nfor (const item of list) {\n  console.log(item);\n}\n";
    let es5 = written(source, "javascript@es5");
    assert!(
        es5.contains("for (var index = 0; index < list.length; index++) {"),
        "{es5}"
    );
    assert!(es5.contains("var item = list[index];"), "{es5}");
    let translator = Translator::new();
    let check = check_equivalence(
        &translator,
        (source, "javascript"),
        (Some(&es5), "javascript@es5"),
        Options::default(),
    )
    .unwrap();
    assert!(check.equivalent, "{:?}", check.differences);
}

const LOOP: &str = "const list = [1, 2, 3];\nfor (const item of list) {\n  console.log(item);\n}\n";
const PRINTS: &str = "process.stdout.write(\"a\");\nconsole.log(\"b\");\n";

fn read(source: &str, from: &str) -> String {
    translate(source, from, "javascript", Mode::default())
        .unwrap_or_else(|error| panic!("{from} -> javascript: {error}"))
}

#[test]
fn counts_over_the_indexes_of_an_array_where_java_1_4_has_no_for_each() {
    let java = written(LOOP, "java@1.4");
    assert!(
        java.contains("for (int index = 0; index < list.length; index++) {"),
        "{java}"
    );
    assert!(java.contains("int item = list[index];"), "{java}");
    assert!(written(LOOP, "java").contains("for (int item : list) {"));
    assert!(read(&java, "java@1.4").contains("console.log(item);"));
}

#[test]
fn writes_and_reads_println_and_print_in_swift_1() {
    assert_eq!(written(PRINTS, "swift@1"), "print(\"a\")\nprintln(\"b\")\n");
    assert_eq!(read("print(\"a\")\nprintln(\"b\")\n", "swift@1"), PRINTS);
}

#[test]
fn reads_the_empty_terminator_of_swift_2_and_later_as_no_line_end() {
    let swift = written(PRINTS, "swift");
    assert_eq!(swift, "print(\"a\", terminator: \"\")\nprint(\"b\")\n");
    assert_eq!(read(&swift, "swift"), PRINTS);
}

#[test]
fn prints_any_other_terminator_and_separator_after_the_values() {
    assert_eq!(
        read(
            "print(\"a\", terminator: \"!\")\nprint(\"a\", \"b\", separator: \"-\")\n",
            "swift"
        ),
        "process.stdout.write(\"a!\");\nconsole.log(`a-b`);\n"
    );
    assert_eq!(
        read(
            "print(\"a\", end=\"!\")\nprint(\"a\", \"b\", sep=\", \", end=\".\\n\")\n",
            "python"
        ),
        "process.stdout.write(\"a!\");\nconsole.log(\"a, b.\");\n"
    );
}

#[test]
fn joins_text_with_plus_and_str_in_python_3_5_before_f_strings() {
    let source = "const n = 7;\nconsole.log(`n is ${n}`);\n";
    assert_eq!(
        written(source, "python@3.5"),
        "n = 7\nprint(\"n is \" + str(n))\n"
    );
    assert_eq!(written(source, "python"), "n = 7\nprint(f\"n is {n}\")\n");
}

#[test]
fn reads_text_joined_from_conversions_as_text_not_as_a_sum() {
    assert_eq!(
        read(
            "n = 7\nprint str(n) + str(n) + \" items\"\nprint str(n) + str(n)\nprint n + n\n",
            "python"
        ),
        "const n = 7;\nconsole.log(`${n}${n} items`);\nconsole.log(`${n}${n}`);\nconsole.log(n + n);\n"
    );
    let source =
        "const n = 7;\nconsole.log(`${n}${n} items`);\nconsole.log(`n is ${n}, half ${n}!`);\n";
    for version in ["python@2", "python@3.5", "csharp@5", "scala@2.9"] {
        let text = written(source, version);
        assert_eq!(read(&text, version), source, "{version}: {text}");
    }
}

#[test]
fn joins_text_with_plus_and_string_value_of_in_scala_2_9() {
    let source = "const n = 7;\nconsole.log(`n is ${n}`);\n";
    let scala = written(source, "scala@2.9");
    assert!(
        scala.contains("println(\"n is \" + String.valueOf(n))"),
        "{scala}"
    );
    let default = written(source, "scala");
    assert!(default.contains("println(s\"n is ${n}\")"), "{default}");
    assert_eq!(read(&scala, "scala@2.9"), source);
}

#[test]
fn reads_scala_array_parameter_access_in_the_parameter_scope() {
    let source = r#"object Main {
    def coordinates(value: Double): Double = { return value * value }
    def first(coordinates: Array[Double]): Double = { return coordinates(0) }
    def main(args: Array[String]): Unit = {
        val vector: Array[Double] = Array(2.5, 3.0)
        println(first(vector))
        println(coordinates(2.5))
    }
}
"#;
    for edition in ["scala", "scala@2.9"] {
        let javascript = read(source, edition);
        assert!(
            javascript.contains("return coordinates[0];"),
            "{javascript}"
        );
        assert!(
            javascript.contains("console.log(coordinates(2.5));"),
            "{javascript}"
        );
    }
}

#[test]
fn uses_swift_1_parameter_labels_and_array_initializers() {
    let source = "function pick(items, index) { return items[index]; }\nconst values = new Array(8).fill(0);\nconsole.log(pick(values, 2));\n";
    let old = written(source, "swift@1");
    assert!(old.contains("func pick(items: [Int], index: Int)"));
    assert!(old.contains("[Int](count: 8, repeatedValue: 0)"));
    assert!(read(&old, "swift@1").contains("return items[index];"));
    let modern = written(source, "swift");
    assert!(modern.contains("func pick(_ items: [Int], _ index: Int)"));
    assert!(modern.contains("[Int](repeating: 0, count: 8)"));
}

#[test]
fn uses_swift_1_count_for_unicode_views() {
    let source = r#"function lengths(value) {
    console.log(Array.from(value).length);
    console.log(new TextEncoder().encode(value).length);
}
lengths("møøse");"#;
    let legacy = written(source, "swift@1");
    assert!(legacy.contains("return count(text.unicodeScalars)"));
    assert!(legacy.contains("return count(text.utf8)"));
    assert!(written(source, "swift").contains("text.utf8.count"));
    let independent = "func sizes(term: String) {\n    println(count(term.unicodeScalars))\n    println(count(term.utf8))\n}\nsizes(\"møøse\")\n";
    let js = read(independent, "swift@1");
    assert!(js.contains("ut_scalar_length(term)"));
    assert!(js.contains("ut_utf8_length(term)"));
}

#[test]
fn uses_darwin_streams_for_swift_1_diagnostics() {
    let source = "console.error(\"err\");\nprocess.stderr.write(\"café\");\n";
    let swift = written(source, "swift@1");
    assert!(swift.starts_with("import Darwin\n"));
    assert!(swift.contains("Darwin.fputs(\"err\\n\", Darwin.stderr)"));
    assert_eq!(read(&swift, "swift@1"), source);
    assert!(
        translate(
            "console.error(\"a\\0b\");",
            "javascript",
            "swift@1",
            Mode::default()
        )
        .is_err()
    );
}

#[test]
fn uses_darwin_random_draws_in_swift_1() {
    let source = "console.log(Math.floor(Math.random() * 20));\n";
    let legacy = written(source, "swift@1");
    assert!(legacy.contains("import Darwin"));
    assert!(legacy.contains("func ut_random_below(limit: Int)"));
    assert!(legacy.contains("Darwin.arc4random_uniform(UInt32(limit))"));
    assert!(read(&legacy, "swift@1").contains("console.log(ut_random_below(20));"));
    let modified = legacy.replace("UInt32(limit)", "UInt32(3)");
    assert!(translate(&modified, "swift@1", "javascript", Mode::default()).is_err());
}

#[test]
fn appends_one_value_to_a_perl_array_reference_only_for_discarded_push_results() {
    let source = "const values = [1]; values.push(3); console.log(values[1]);";
    let output = written(source, "perl");
    assert!(output.contains("push(@{$values}, 3);"));
    assert!(read(&output, "perl").contains("values.push(3);"));
    for line in [
        "my $count = push(@{$values}, 3);",
        "push(@{$values}, 3, 4);",
        "my $values = 2; push(@{$values}, 3);",
        "push($values, 3);",
    ] {
        assert!(!read(line, "perl").contains("values.push("));
    }
}

#[test]
fn distinguishes_stored_perl_truth_values_from_numeric_counters() {
    let source = "let found = false; let count = 0; found = true; count = 1; if (found) { console.log(count); } function show(bit, n) { if (bit) { console.log(n); } } show(false, 1); show(true, 0);";
    let output = written(source, "perl");
    assert!(output.contains("my $found = !(!0);"));
    assert!(output.contains("$found = !(!1);"));
    assert!(output.contains("my $count = 0;"));
    assert!(output.contains("$count = 1;"));
    assert!(output.contains("show(!(!0), 1);"));
    assert!(output.contains("show(!(!1), 0);"));
    let check = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (Some(&output), "perl"),
        Options::default(),
    )
    .unwrap();
    assert!(check.equivalent, "{:?}", check.differences);
}

#[test]
fn distinguishes_nim_raw_fmt_strings_from_escaped_arguments() {
    let ordinary = r#"import std/strformat
echo fmt("{{ {Pick(\"\\}\", \"{\")} }}\n")"#;
    let raw = r#"import std/strformat
echo fmt"\n\{Pick(""\}"", ""{"")}""#;
    assert_eq!(
        read(ordinary, "nim").trim(),
        r#"console.log(`{ ${Pick("}", "{")} }\n`);"#
    );
    assert_eq!(
        read(raw, "nim").trim(),
        r#"console.log(`\\n\\${Pick("}", "{")}`);"#
    );
    assert!(read(r#"echo fmt("{n}")"#, "nim").contains(r#"fmt("{n}")"#));
    let source = r#"const out = `{ ${Pick("}", "{")} }\n`;"#;
    let nim = written(source, "nim");
    assert!(nim.contains(ordinary.split_once("echo ").unwrap().1));
    assert_eq!(read(&nim, "nim").trim(), source);
}

#[test]
fn reads_nested_template_strings_in_ecmascript_interpolation_fields() {
    for language in ["javascript", "typescript"] {
        let source = r#"console.log(`left ${`inner ${Pick("}", "${")}`} right`);"#;
        assert_eq!(read(source, language).trim(), source);
        assert_eq!(
            read("console.log(`${`${x /* } ` */}`}`);", language).trim(),
            "console.log(`${`${x}`}`);"
        );
        assert!(
            translate(
                "console.log(`${`${x}``);",
                language,
                "javascript",
                Mode::default()
            )
            .is_err()
        );
    }
}

#[test]
fn keeps_nested_quote_scopes_in_interpolated_text() {
    for (language, input) in [
        (
            "csharp",
            r#"System.Console.WriteLine($"{{ {Pick("}", "{")} }}");"#,
        ),
        ("kotlin", r#"println("{ ${Pick("}", "{")} }")"#),
        ("scala", r#"println(s"{ ${Pick("}", /* } " */ "{")} }")"#),
        (
            "julia",
            r#"println("{ $(Pick("}", #= ) #= " =# =# "{")) }")"#,
        ),
        ("groovy", r#"println("{ ${Pick("}", /* } " */ "{")} }")"#),
        ("dart", r#"print("{ ${Pick("}", /* } " */ "{")} }");"#),
        (
            "csharp",
            r#"System.Console.WriteLine($"{{ {Pick("}", /* } " */ "{")} }}");"#,
        ),
        ("kotlin", r#"println("{ ${Pick("}", /* } " */ "{")} }")"#),
    ] {
        assert_eq!(
            read(input, language).trim(),
            r#"console.log(`{ ${Pick("}", "{")} }`);"#
        );
    }
    assert_eq!(
        read(r#"println(s"$${ ${Pick("${")}")"#, "scala").trim(),
        r#"console.log(`\${ ${Pick("${")}`);"#
    );
    assert_eq!(
        read(r#"print('${Pick('}')}');"#, "dart").trim(),
        r#"console.log(`${Pick("}")}`);"#
    );
    assert!(read(r#"println("{$name}")"#, "kotlin").contains("`{${name}}`"));
    assert!(read(r#"System.Console.WriteLine("{");"#, "csharp").contains(r#"console.log("{")"#));
    for (language, input) in [
        ("csharp", r#"System.Console.WriteLine($"{Pick("x")");"#),
        ("kotlin", r#"println("${Pick("x")")"#),
        ("scala", r#"println(s"${Pick("x")")"#),
        ("julia", r#"println("$(Pick("x")")"#),
        ("groovy", r#"println("${Pick("x")")"#),
        ("dart", r#"print("${Pick("x")");"#),
    ] {
        assert!(translate(input, language, "javascript", Mode::default()).is_err());
    }
}

fn vb_main(body: &str) -> String {
    format!("Module Program\nSub Main()\n{body}\nEnd Sub\nEnd Module")
}

#[test]
fn balances_nested_swift_parentheses_and_escaped_openers_in_arguments() {
    let input = r#"print("x \(Pick(")", "(", f("a"))) \\(end")"#;
    assert_eq!(
        read(input, "swift").trim(),
        r#"console.log(`x ${Pick(")", "(", f("a"))} \\(end`);"#
    );
    assert!(
        translate(
            r#"print("\(Pick(")")")"#,
            "swift",
            "javascript",
            Mode::default()
        )
        .is_err()
    );
}

#[test]
fn preserves_doubled_quotes_braces_and_literal_slashes_in_vb_fields() {
    let input = vb_main(r#"Console.WriteLine($"{{ ""\{Pick("}", "x""y")}"" }}")"#);
    assert_eq!(
        read(&input, "vb").trim(),
        r#"console.log(`{ "\\${Pick("}", "x\"y")}" }`);"#
    );
    assert!(
        translate(
            &vb_main(r#"Console.WriteLine($"{Pick("x")")"#),
            "vb",
            "javascript",
            Mode::default()
        )
        .is_err()
    );
}

#[test]
fn reads_multiline_vb_strings_and_literal_joins_without_losing_empty_lines() {
    let input = vb_main(
        r#"Console.WriteLine($"a
{n}
b")
Console.WriteLine("a" & vbLf & "" & VBLF & "b")"#,
    );
    assert_eq!(
        read(&input, "vb").trim(),
        r#"console.log(`a\n${n}\nb`);
console.log("a\n\nb");"#
    );
    let shadow = vb_main("Dim vbLf As String = \" \"\nConsole.WriteLine(\"a\" & vbLf & \"b\")");
    assert!(translate(&shadow, "vb", "javascript", Mode::default()).is_err());
}

#[test]
fn round_trips_text_conversions_in_compound_assignment() {
    for (from, source) in [
        (
            "javascript",
            r#"const p=7; let list=""; list+=String(p); console.log(list);"#,
        ),
        (
            "typescript",
            r#"const p=7; let list=""; list+=String(p); console.log(list);"#,
        ),
        ("python", "p=7\nlist=\"\"\nlist+=str(p)\nprint(list)\n"),
    ] {
        let output = translate(source, from, "javascript", Mode::default()).unwrap();
        assert!(output.contains("list = `${list}${p}`"), "{output}");
        let check = check_equivalence(
            &Translator::new(),
            (source, from),
            (Some(&output), "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{:?}", check.differences);
    }
}

#[test]
fn preserves_single_text_fields_and_shadowed_conversion_calls() {
    let source = r#"const p=7; const text=String(p); console.log(text === "7");"#;
    let output = written(source, "javascript");
    assert!(output.contains("text = `${p}`"), "{output}");
    let shadowed =
        r#"function String(n){ return n+1; } console.log(String(3)); console.log("t"+String(3));"#;
    let output = written(shadowed, "javascript");
    assert_eq!(output.matches("string(3)").count(), 2, "{output}");
}

#[test]
fn reads_double_negated_perl_bits_in_returns_and_argument_flags() {
    let source = r#"require "common_library.pl";
sub allowed {
  my ($n) = @_;
  if ($n < 1) { return !(!0); }
  return !(!1);
}
my $args = process_arguments(!(!0));
if (allowed(scalar(@{$args}))) { print(1 . "\n"); }
"#;
    let check = check_equivalence(
        &Translator::new(),
        (source, "perl"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(check.equivalent, "{:?}", check.differences);
    assert!(check.translation.contains("return false;"));
    assert!(check.translation.contains("return true;"));
    assert!(check.translation.contains("process.argv.slice(2)"));
    assert!(!read("my $n = 0; my $b = !(!$n);", "perl").contains("b = false;"));
}

#[test]
fn infers_text_or_numeric_addition_before_flattening_a_join() {
    let translator = Translator::new();
    for (literal, field) in [(r#""12""#, "${x}${y}"), ("12", "${x + y}")] {
        let source = format!(
            r#"var x = {literal}; var y = {literal}; show_debug_message(x + y + " " + string(4));"#
        );
        let result = check_equivalence(
            &translator,
            (&source, "gml"),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(result.translation.contains(field));
    }
}
