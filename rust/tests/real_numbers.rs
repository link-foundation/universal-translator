//! Real numbers and true division in the meta language. The JavaScript twin
//! is js/tests/real-numbers.test.js.

use universal_translator::formal::languages::{language_ids, machine_target_ids};
use universal_translator::meta::notation::format_meta;
use universal_translator::meta::tree::same_meaning;
use universal_translator::{Mode, Options, Translator};

const HALVES: &str = "let x = 7 / 2;\nlet y = 1.5 * 2;\nconsole.log(x + y);\n";
const PYTHON: &str = "x = 7 / 2\nprint(x)\n";

fn translate(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate(source, from, to, Mode::default())
        .expect("a translation")
}

fn meta(source: &str, from: &str) -> String {
    format_meta(
        &Translator::new()
            .to_meta(source, from)
            .expect("a meta program"),
    )
}

fn read_back(source: &str, target: &str) -> String {
    let translator = Translator::new();
    let original = translator.to_meta(source, "javascript").unwrap();
    let written = translator
        .from_meta(&original, target, Some("javascript"), Mode::default())
        .unwrap_or_else(|error| panic!("{target} write: {error}"));
    let result = translator
        .to_meta(&written, target)
        .unwrap_or_else(|error| panic!("{target} read: {error}"));
    let formatted = format_meta(&result);
    assert!(same_meaning(&original, &result), "{target}: {formatted}");
    formatted
}

#[test]
fn preserves_mixed_operands_and_nested_real_powers_in_lean() {
    let source = "const n = 3;
const x = 2.5;
console.log(9 ** 0.5);
console.log(x ** n);
console.log(2.25 ** 0.5);
console.log((n + 1) ** (x - 2.0));
console.log((x ** 2) ** 0.5);";
    read_back(source, "lean");
    let written = translate(source, "javascript", "lean");
    assert!(written.contains("Float.pow (Float.ofInt 9) 0.5"));
    assert!(written.contains("Float.pow x (Float.ofInt n)"));
    assert!(written.contains("Float.pow (Float.pow x (Float.ofInt 2)) 0.5"));
}

#[test]
fn rounds_go_real_products_before_subtraction_even_across_assignments() {
    let source = "const a = 3.0;
const b = 1.0 / a;
let product = a;
product *= b;
console.log(1.0 - a * b);
console.log(1.0 - product);
console.log(3 * 7);";
    let written = translate(source, "javascript", "go");
    assert!(written.contains("1.0 - float64(a * b)"), "{written}");
    assert!(
        written.contains("product = float64(product * b)"),
        "{written}"
    );
    assert!(!written.contains("float64(3 * 7)"));
    read_back(source, "go");
}

#[test]
fn nested_go_array_fills_evaluate_once_even_at_length_zero() {
    for source in [
        "function first(a) { return a[0]; } console.log(first(new Array(2).fill(0.5)));",
        "function first(a) { return a[0]; } console.log(first(new Array(2).fill(7)));",
        r#"function first(a) { return a[0]; } console.log(first(new Array(2).fill("yes")));"#,
        "function get() { console.log(7); return 5; } const a = new Array(0).fill(get()); console.log(a.length);",
    ] {
        let written = translate(source, "javascript", "go");
        assert!(written.contains("utA[utI] = utV"), "{written}");
        read_back(source, "go");
        let changed = written.replace("utA[utI] = utV", "utA[utI] = utA[utI]");
        assert!(Translator::new().to_meta(&changed, "go").is_err());
    }
}

#[test]
fn keeps_real_counters_and_bounds_out_of_integer_ranges() {
    for source in [
        "let i = 1.0; while (i < 3.0) { console.log(i); i += 1.0; }",
        "for (let i = 1; i < 3; i += 1.0) { console.log(i); }",
        "const first = 0.5; for (let i = first; i < 3; i++) { console.log(i); }",
        "const limit = 2.5; let i = 0; while (i < limit) { console.log(i); i++; }",
        "const limit = 2.5; for (let i = 0; i <= limit; i++) { if (i === 1) continue; console.log(i); }",
    ] {
        assert!(
            translate(source, "javascript", "python").contains("while "),
            "{source}"
        );
        if source.contains("<=") {
            assert!(translate(source, "javascript", "python").contains("while i <= limit:"));
        }
        for target in [
            "python",
            "rust",
            "go",
            "javascript",
            "javascript@es5",
            "typescript",
        ] {
            read_back(source, target);
        }
    }
    let integers = "let i = 1; while (i < 3) { console.log(i); i++; }";
    assert!(translate(integers, "javascript", "python").contains("range(1, 3)"));
}

#[test]
fn propagates_real_arguments_and_results_through_deep_forwarding_calls() {
    let translator = Translator::new();
    for depth in [4, 9] {
        let wrappers = (0..depth - 1)
            .map(|i| format!("def step{i}(x):\n    return step{}(x)\n\n", i + 1))
            .collect::<String>();
        let leaf = format!("def step{}(x):\n    return 1.0 - x\n\n", depth - 1);
        for stages in [format!("{leaf}{wrappers}"), format!("{wrappers}{leaf}")] {
            let source = format!("{stages}print(step0(0.25))\n");
            let original = translator.to_meta(&source, "python").unwrap();
            for target in ["go", "rust"] {
                let output = translate(&source, "python", target);
                assert!(output.contains("return 1.0 - x"), "{output}");
                let result = translator.to_meta(&output, target).unwrap();
                assert!(same_meaning(&original, &result), "{output}");
            }
        }
    }
}

#[test]
fn octave_reads_numeric_array_parameters_indexed_with_parentheses() {
    let source = "function lookup(table, first, second) {
  return table[first + second] - table[first];
}
const quarters = [0, 0, 1, 2, 4];
console.log(lookup(quarters, 1, 3));
";
    assert!(read_back(source, "matlab").contains("parameter table (type array)"));
}

#[test]
fn round_trips_an_octave_loop_over_scalar_elements_of_a_numeric_vector() {
    let source = "function total(values) {
  let sum = 0.0;
  for (const value of values) sum += value;
  return sum;
}
const sample = [1.5, 2.25];
console.log(total(sample));
";
    let written = translate(source, "javascript", "matlab");
    assert!(written.contains("for value = builtin('reshape', values, 1, [])"));
    assert!(read_back(source, "matlab").contains("for-each value"));
    let invalid_matrix = written.replace("values, 1, []", "values, 2, []");
    let error = Translator::new()
        .to_meta(&invalid_matrix, "matlab")
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("MATLAB iteration expects a scalar range or a row vector"),
        "{error}"
    );
}

#[test]
fn prints_octave_reals_without_rounding_or_shadowing_user_functions() {
    let source = "function utRealText(value) { return value * 2.0; }
const total = 17.828125;
console.log(`total ${total}`);
console.log(utRealText(total));
";
    let written = translate(source, "javascript", "matlab");
    assert!(written.contains("function output = ut_real_text2(value)"));
    assert!(written.contains("fprintf('total %s\\n', ut_real_text2(total));"));
    read_back(source, "matlab");
    assert!(!translate("console.log(4);", "javascript", "matlab").contains("ut_real_text"));
}

#[test]
fn reads_c_family_array_declarators_with_a_separate_count() {
    let source = include_str!("../../experiments/issue-57-session/c-array-parameter.c");
    let translator = Translator::new();
    for language in ["c", "objc"] {
        let original = translator.to_meta(source, language).unwrap();
        assert!(format_meta(&original).contains("parameter values (type array<real>)"));
        let written = translate(source, language, "javascript");
        assert!(written.contains("function squares(values, count)"));
        assert!(same_meaning(
            &original,
            &translator.to_meta(&written, "javascript").unwrap()
        ));
        let pointer_size =
            source.replace("index < count", "index < sizeof values / sizeof values[0]");
        assert!(
            translator
                .to_meta(&pointer_size, language)
                .unwrap_err()
                .to_string()
                .contains("sizeof on a C array parameter measures a pointer")
        );
    }
}

#[test]
fn preserves_computed_real_elements_in_c_compound_arrays() {
    let source = "function first(xs) { return xs[0]; } function twice(x) { return x * 2.0; } console.log(first([twice(1.25) + 0.5]));";
    let translator = Translator::new();
    let original = translator.to_meta(source, "javascript").unwrap();
    for language in ["c", "objc"] {
        let written = translate(source, "javascript", language);
        assert!(
            written.contains("first((double[]){twice(1.25) + 0.5}"),
            "{written}"
        );
        assert!(same_meaning(
            &original,
            &translator.to_meta(&written, language).unwrap()
        ));
        assert!(
            translator
                .to_meta(&written.replace("(double[])", "(int[])"), language)
                .unwrap_err()
                .to_string()
                .contains("C compound arrays")
        );
        assert!(
            translator
                .to_meta(&written.replace("{twice", "{twice(2.0), twice"), language)
                .unwrap_err()
                .to_string()
                .contains("independent real elements")
        );
    }
}

#[test]
fn sequences_real_array_elements_before_c_calls_and_checks_their_positions() {
    let translator = Translator::new();
    let source = "function get(xs, i) { return xs[i]; } function twice(x) { console.log(x); return x * 2.0; } console.log(get([twice(1.25), 7, twice(3.0)], 2));";
    let original = translator.to_meta(source, "javascript").unwrap();
    for language in ["c", "objc"] {
        let written = translate(source, "javascript", language);
        let prefix = if language == "c" {
            "ut_evaluation"
        } else {
            "utEvaluation"
        };
        let normalized = written.replace(prefix, "tmp");
        let (_, second) = normalized.split_once("tmp1 = twice(1.25)").unwrap();
        let (_, call) = second.split_once("tmp2 = twice(3.0)").unwrap();
        assert!(
            call.contains("get((double[]){tmp1, 7.0, tmp2}, 2)"),
            "{written}"
        );
        assert!(same_meaning(
            &original,
            &translator.to_meta(&written, language).unwrap()
        ));
        let swapped = written.replace(
            &format!("{{{prefix}1, 7.0, {prefix}2}}"),
            &format!("{{{prefix}2, 7.0, {prefix}1}}"),
        );
        assert!(!same_meaning(
            &original,
            &translator.to_meta(&swapped, language).unwrap()
        ));
    }
}

#[test]
fn round_trips_numeric_array_parameters_with_explicit_c_counts() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/collections/numeric-array-counts.js");
    let original = translator.to_meta(source, "javascript").unwrap();
    for language in ["c", "objc"] {
        let written = translate(source, "javascript", language);
        assert!(written.contains("double squares(double values[], int count)"));
        assert!(written.contains("squares((double[]){1.5, -2.25, 4.0}, 2)"));
        assert!(written.contains("first((int[]){8, -9})"));
        assert!(same_meaning(
            &original,
            &translator.to_meta(&written, language).unwrap()
        ));
        let coerced = written.replace("{8, -9}", "{8.75, -9.75}");
        assert!(same_meaning(
            &original,
            &translator.to_meta(&coerced, language).unwrap()
        ));
    }
}

#[test]
fn carries_numeric_array_lengths_through_c_family_calls() {
    let source = include_str!("../../examples/programs/collections/numeric-array-lengths.js")
        .replace(
            "return values[values.length - 1];",
            "values[0] += 1.0; return values[values.length - 1];",
        );
    let translator = Translator::new();
    for language in ["c", "objc"] {
        let written = translate(&source, "javascript", language);
        assert!(written.contains("typedef int ut_array_length;"));
        assert!(written.contains("return update(values, ut_count2);"));
        assert!(written.contains("sizeof samples / sizeof samples[0]"));
        assert!(written.contains("forward((double[]){0.0}, 0)"));
        assert!(written.contains("double empty[ut_empty_array];"));
        assert!(written.contains("sizeof empty[0]) - 1"));
        let padded_count = written.replace("sizeof empty[0]) - 1", "sizeof empty[0])");
        assert!(
            translator
                .to_meta(&padded_count, language)
                .unwrap_err()
                .to_string()
                .contains("must exclude its storage element")
        );
        read_back(&source, language);
        for invalid in [
            written.replace("sizeof samples[0]", "sizeof samples"),
            written.replace("update((double[]){4.0}, 1)", "update((double[]){4.0}, 2)"),
        ] {
            assert_ne!(invalid, written);
            assert!(
                translator
                    .to_meta(&invalid, language)
                    .unwrap_err()
                    .to_string()
                    .contains("does not pass the length of its array argument")
            );
        }
    }
    let collision = source.replace(
        "console.log(samples[0]);",
        "function ut_array_length(value) { return value; } console.log(ut_array_length(samples[0]));",
    );
    assert!(translate(&collision, "javascript", "c").contains("typedef int ut_array_length2;"));
}

#[test]
fn retains_the_logical_length_of_a_possibly_empty_variable_length_array() {
    let source = "function measure(n) { const items = new Array(n).fill(2); return items.length; } console.log(measure(0)); console.log(measure(2));";
    for language in ["c", "objc"] {
        let written = translate(source, "javascript", language);
        assert!(
            written.contains("ut_heap_i32(items, n, ut_empty_array)"),
            "{written}"
        );
        read_back(source, language);
        let altered = written.replacen("ut_heap_size(items) - 1", "ut_heap_size(items)", 1);
        assert!(Translator::new().to_meta(&altered, language).is_err());
    }
}

#[test]
fn checks_c_array_allocation_ownership_and_widths_before_restoring_bounds() {
    for language in ["c", "objc"] {
        for (source, expected) in [
            (
                r#"import {writeFileBytes} from "./common-library.mjs";
const a = new Array(0).fill(65); writeFileBytes("out", a);"#,
                r#"ut_heap_write("out", a)"#,
            ),
            (
                r#"import {writeFileBytes} from "./common-library.mjs";
const a = [65, 66]; console.log(4294967297); writeFileBytes("out", a);"#,
                "#define UT_WIDE_FILE_BYTES 1",
            ),
            (
                "const a = new Array(1048577).fill(1); console.log(a.length);",
                "ut_heap_i32(a, 1048577, 0)",
            ),
            (
                "function f(n) { const a = new Array(n).fill(0.5); return a[0]; } console.log(f(2));",
                "ut_heap_real(a, n, ut_empty_array)",
            ),
            (
                r#"function f(n) { const a = new Array(n).fill("a"); return a[0]; } console.log(f(2));"#,
                "ut_heap_text(a, n, ut_empty_array)",
            ),
            (
                "function ut_heap_size(n) { const a = new Array(n).fill(2); return a.length; } console.log(ut_heap_size(0));",
                if language == "c" {
                    "ut_heap2_size(a)"
                } else {
                    "ut_heap_size(a)"
                },
            ),
            (
                "function count(values) {return values.length;} function f(n) { const a = new Array(n).fill(2); return count(a); } console.log(f(0));",
                "count(a, ut_heap_size(a) - 1)",
            ),
        ] {
            let written = translate(source, "javascript", language);
            assert!(written.contains(expected), "{written}");
            read_back(source, language);
        }
        let source =
            "function f(n) { const a = new Array(n).fill(2); return a.length; } console.log(f(2));";
        let written = translate(source, "javascript", language);
        for altered in [
            written.replace("ut_heap_size(a) - 1", "ut_heap_size(n) - 1"),
            written.replace("ut_heap_size(a) - 1", "(int) (sizeof a / sizeof a[0]) - 1"),
            written.replace("ut_heap_i32(a, n, ut_empty_array)", "ut_heap_i32(a, n, 0)"),
            written.replace("malloc(count * width)", "malloc(width)"),
        ] {
            assert_ne!(written, altered);
            assert!(Translator::new().to_meta(&altered, language).is_err());
        }
    }
}

#[test]
fn preserves_a_named_empty_array_without_a_companion_count() {
    let source = "const empty = Array(0).fill(3.0); console.log(empty.length);";
    for language in ["c", "objc"] {
        read_back(source, language);
    }
}

#[test]
fn reads_visual_basic_slash_assignment_as_true_division() {
    let source = "let x = 7.0; x = x / 2.0; console.log(x);";
    assert!(translate(source, "javascript", "vb").contains("x /= 2.0"));
    assert!(read_back(source, "vb").contains("binary realDivide (type real)"));
}

#[test]
fn respects_remainder_spelling_in_compound_assignments() {
    let source = "let n = 988; n = n % 200; n += 1; console.log(n);";
    for (target, line) in [
        ("vb", "n = n Mod 200"),
        ("nim", "n = n mod 200"),
        ("c", "n %= 200"),
    ] {
        let written = translate(source, "javascript", target);
        assert!(written.contains(line), "{target}: {written}");
        assert!(written.contains("n += 1"), "{target}: {written}");
        read_back(source, target);
    }
}

#[test]
fn round_trips_visual_basic_real_array_parameters_and_zero_length_arrays() {
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/780.json")).unwrap();
    let source = contract["source"].as_str().unwrap();
    let formatted = read_back(source, "vb");
    assert!(
        formatted
            .lines()
            .any(|line| line.contains("parameter ") && line.contains("(type array<real>)"))
    );
    let writer = translate(source, "javascript", "vb");
    let alternate = writer.replace("values As Double()", "values() As Double");
    assert_ne!(alternate, writer);
    let translator = Translator::new();
    assert!(same_meaning(
        &translator.to_meta(&writer, "vb").unwrap(),
        &translator.to_meta(&alternate, "vb").unwrap(),
    ));
}

#[test]
fn round_trips_ada_unconstrained_array_parameters_and_their_lengths() {
    let reals = "function total(values) {\n  let result = 0.0;\n  for (const value of values) {\n    result = result + value;\n  }\n  return result;\n}\nconst sample = [1.5, 2.5];\nconsole.log(total(sample));\n";
    let output = translate(reals, "javascript", "ada").to_ascii_lowercase();
    assert!(output.contains("function total (values : real_array) return long_float"));
    assert!(read_back(reals, "ada").contains("for-each value"));

    let integers = "function first(items) { return items[0]; }\nconst sample = [8, 9];\nconsole.log(first(sample));\n";
    let output = translate(integers, "javascript", "ada").to_ascii_lowercase();
    assert!(output.contains("function first (items : integer_array)"));
    assert!(read_back(integers, "ada").contains("index"));
}

#[test]
fn owns_dynamic_ada_arrays_until_their_block_finishes() {
    let source = "function check(utHeapPool, n) { const sample = new Array(n).fill(utHeapPool); sample[0] = 9; return sample[0]; } console.log(check(4, 1048577));";
    let output = translate(source, "javascript", "ada");
    assert!(output.contains("System.Pool_Local.Unbounded_Reclaim_Pool"));
    assert!(output.contains("new Integer_Array'[0 .. N - 1 => Ut_Heap_Pool]"));
    assert!(read_back(source, "ada").contains("index"));
    let translator = Translator::new();
    for changed in [
        output.replace("0 .. N", "1 .. N"),
        output.replace("'Storage_Pool use ", "'Storage_Pool use Other_"),
        output.replace("new Integer_Array", "new Real_Array"),
    ] {
        assert_ne!(changed, output);
        assert!(translator.to_meta(&changed, "ada").is_err());
    }
}

#[test]
fn round_trips_ada_text_arrays_with_different_element_lengths() {
    let source = "function first(items) {return items[0];}\nconst words = [\"short\", \"longer\"];\nconsole.log(first(words));\nconsole.log(first([\"small\", \"larger\"]));\n";
    let output = translate(source, "javascript", "ada");
    assert!(output.contains("of Unbounded_String;"));
    assert!(
        output.contains("Text_Array'[0 => Ada.Strings.Unbounded.To_Unbounded_String (\"small\")")
    );
    assert!(read_back(source, "ada").contains("index"));
}

#[test]
fn keeps_ada_array_results_initialized_by_function_calls() {
    let source = "function make(n) {const values = new Array(n).fill(3);return values;}\nconst other = make(2);\nconsole.log(other[1]);\n";
    let output = translate(source, "javascript", "ada");
    assert!(output.contains("Integer_Array := Make (2);"));
    assert!(read_back(source, "ada").contains("index"));
}

#[test]
fn preserves_ada_control_characters_in_text_arrays_and_output() {
    let source = "const fields = [\"a\\tb\", \"\\r\\n\", \"c\x0cd\"];\nconsole.log(fields[0]);\nconsole.log(\"x\\ty\");\n";
    let output = translate(source, "javascript", "ada");
    for control in ["HT", "CR", "LF", "FF"] {
        assert!(output.contains(&format!("Ada.Characters.Latin_1.{control}")));
    }
    assert!(read_back(source, "ada").contains("index"));
}

#[test]
fn preserves_pascal_cr_lf_and_nul_in_text() {
    let source = "const field = \"a\\r\\nb\\0c\";\nconsole.log(field);\n";
    let output = translate(source, "javascript", "pascal");
    for code in [0, 10, 13] {
        assert!(output.contains(&format!("System.Chr({code})")));
    }
    read_back(source, "pascal");
}

#[test]
fn round_trips_zero_based_ada_array_literals_passed_to_subprograms() {
    let source = include_str!("../../examples/programs/collections/numeric-array-arguments.js");
    let output = translate(source, "javascript", "ada");
    assert!(output.contains("Real_Array'[0 => 1.5, 1 => 2.25, 2 => 4.0]"));
    assert!(output.contains("Real_Array'[0 => 3.5]"));
    assert!(output.contains("Total ([0 .. -1 => <>])"));
    assert!(output.contains("Integer_Array'[0 => 9, 1 => 8]"));
    assert!(read_back(source, "ada").contains("for-each value"));
    let nonzero = output.replace("[0 => 3.5]", "[1 => 3.5]");
    let error = Translator::new().to_meta(&nonzero, "ada").unwrap_err();
    assert!(
        error
            .to_string()
            .contains("Ada array literal indices must start at zero and be consecutive")
    );
}

#[test]
fn round_trips_numeric_array_arguments_in_machine_code() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/collections/numeric-array-arguments.js");
    let original = translator.to_meta(source, "javascript").unwrap();
    for language in ["arm64", "cil", "gas", "jvm", "llvm", "nasm", "wat"] {
        let written = translate(source, "javascript", language);
        let reread = translator.to_meta(&written, language).unwrap();
        assert!(same_meaning(&original, &reread), "{language}");
        let formatted = format_meta(&reread);
        assert!(formatted.contains("parameter values (type array<real>)"));
        assert!(formatted.contains("parameter values (type array)"));
        if language == "jvm" {
            assert!(written.contains(".var 0 is values [J\n    .var 1 is index J"));
        }
    }
}

#[test]
fn round_trips_fortran_assumed_shape_numeric_array_parameters() {
    let source = include_str!("../../examples/programs/collections/numeric-array-assumed-shape.js");
    let written = translate(source, "javascript", "fortran");
    assert!(written.contains("real(8), dimension(:) :: values"));
    assert!(written.contains("integer(8), dimension(:) :: items"));
    assert!(written.contains("real(8), allocatable, dimension(:) :: empty"));

    let independent = written
        .replace(
            "dimension(:) :: values",
            "dimension(:), intent(in) :: values",
        )
        .replace(", dimension(:) :: items", ", intent(in) :: items(:)");
    assert_ne!(independent, written);
    let translator = Translator::new();
    let reread = translator.to_meta(&independent, "fortran").unwrap();
    assert!(same_meaning(
        &translator.to_meta(source, "javascript").unwrap(),
        &reread,
    ));
    let formatted = format_meta(&reread);
    assert!(formatted.contains("parameter values (type array<real>)"));
    assert!(formatted.contains("parameter items (type array)"));
}

#[test]
fn round_trips_pascal_open_array_parameters_and_empty_real_vectors() {
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/780.json")).unwrap();
    let source = contract["source"].as_str().unwrap();
    let formatted = read_back(source, "pascal");
    assert!(
        formatted
            .lines()
            .any(|line| { line.contains("parameter ") && line.contains("(type array<real>)") })
    );
    assert!(formatted.contains("for-each value"));

    let written = translate(source, "javascript", "pascal");
    assert!(written.contains("(const Values: array of Double)"));
    let value_parameter = written.replace("(const Values:", "(Values:");
    let error = Translator::new()
        .to_meta(&value_parameter, "pascal")
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("Pascal open array parameters require const"),
        "{error}"
    );
}

#[test]
fn round_trips_perl_array_references_with_length_iteration_and_element_updates() {
    let source = "function total(values) { let sum = 0.0; for (const value of values) sum += value; return sum; }\nconst sample = new Array(1 + 1).fill(2.5);\nsample[0] += 1.0;\nconsole.log(sample.length);\nconsole.log(total(sample));\nconsole.log(total([1.5]));\n";
    let written = translate(source, "javascript", "perl");
    assert!(written.contains("for my $value (@{$values})"));
    assert!(written.contains("$sample->[0] = $sample->[0] + 1.0;"));
    assert!(written.contains("total([1.5])"));
    assert!(read_back(source, "perl").contains("for-each value"));

    let legacy = written.replace(
        "print(total([1.5])",
        "my @singleton = (1.5);\nprint(total(\\@singleton)",
    );
    assert!(translate(&legacy, "perl", "javascript").contains("singleton = [1.5]"));
}

#[test]
fn round_trips_zig_numeric_slice_parameters_named_arrays_and_literals() {
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/780.json")).unwrap();
    let source = contract["source"].as_str().unwrap();
    let program = format!("{source}\nconsole.log(sumSquares([1.5, 2.5]));\n");
    let written = translate(&program, "javascript", "zig");
    assert!(written.contains("fn sumSquares(values: []const f64)"));
    assert!(written.contains("sumSquares(singleton[0..])"));
    assert!(written.contains("sumSquares(&.{"));
    assert!(read_back(&program, "zig").contains("for-each value"));
    assert!(
        Translator::new()
            .to_meta(&written.replace("singleton[0..]", "singleton[1..]"), "zig")
            .is_err()
    );

    let integers = "function first(items) { return items[0]; }\nconsole.log(first([8, 9]));\n";
    assert!(translate(integers, "javascript", "zig").contains("[]const i64"));
    assert!(read_back(integers, "zig").contains("index"));
}

#[test]
fn keeps_returned_zig_numeric_arrays_alive_for_the_caller() {
    let source = "function make(n) { const result = new Array(n).fill(0); result[0] = 4; return result; }\nconst sample = make(2);\nconsole.log(sample[0]);\n";
    let written = translate(source, "javascript", "zig");
    assert!(written.contains("fn make(n: i64) []i64"));
    assert!(!written.contains("free(result)"));
    assert!(written.contains("defer common_library.releaseInput();"));
    assert!(read_back(source, "zig").contains("index"));
    let real = "function pair(a) { const values = [a, 2.5]; return values; }\nconst sample = pair(1.5);\nconsole.log(sample[1]);\n";
    let pair = translate(real, "javascript", "zig");
    assert!(pair.contains("fn pair(a: f64) []f64"));
    assert!(pair.contains("common_library.copyNumbers(f64"));
    assert!(read_back(real, "zig").contains("index"));
}

#[test]
fn forwards_writable_zig_slices_and_owns_literal_arguments() {
    let source = "function replace(items) { items[0] = 4; }\nfunction forward(data) { replace(data); }\nconst sample = [8, 9];\nforward(sample);\nforward([1]);\nconsole.log(sample[0]);\n";
    let written = translate(source, "javascript", "zig");
    assert!(written.contains("replace(items: []i64)"));
    assert!(written.contains("forward(data: []i64)"));
    assert!(written.contains("forward(common_library.copyNumbers(i64"));
    assert!(written.contains("sample = common_library.copyNumbers(i64"));
    assert!(read_back(source, "zig").contains("index"));
    let real = "function update(data, costs) { data[0] = costs[0]; return data[0]; }\nconsole.log(update([1.25], [2.5]));\n";
    assert!(
        translate(real, "javascript", "zig").contains("update(data: []f64, costs: []const f64)")
    );
    assert!(read_back(real, "zig").contains("index"));
}

#[test]
fn round_trips_real_functions_comparisons_and_remainder() {
    let temperature = include_str!("../../examples/programs/temperature-conversion.js");
    let operations = include_str!("../../examples/printing/real-machine-operators.js");
    for target in machine_target_ids().into_iter().chain(["rocq"]) {
        let result = read_back(temperature, target);
        assert!(
            result
                .lines()
                .any(|line| line.contains("parameter ") && line.contains("(type real)")),
            "{target}: {result}"
        );
        assert!(
            read_back(operations, target).contains("binary remainder (type real)"),
            "{target}"
        );
    }
}

#[test]
fn d_materializes_binary64_operands_before_the_next_operation() {
    let source = include_str!("../../examples/printing/real-binary64-edges.js");
    let written = translate(source, "javascript", "d");
    assert!(written.contains("ut_real_text(ut_binary64(0.1) + ut_binary64(0.2))"));
    assert!(written.contains("ut_binary64(ut_binary64(10000000000000000.0)"));
    read_back(source, "d");

    let source = "function utBinary64(value) { return value * 2.0; }
let total = 0.1;
total = total + 0.2;
console.log(utBinary64(total));";
    let written = translate(source, "javascript", "d");
    assert!(written.contains("static double ut_binary642(double value)"));
    assert!(written.contains("total = total + ut_binary642(0.2);"));
    read_back(source, "d");
}

#[test]
fn r_prints_reals_with_the_shortest_round_tripping_decimal() {
    let source = "const ratio = 17.828125;
const count = 3;
console.log(`ratio ${ratio} of ${count}`);";
    let written = translate(source, "javascript", "r");
    assert!(
        written
            .contains("cat(\"ratio \", ut_real_text(ratio), \" of \", ut_integer_text(count), \"\\n\", sep = \"\")")
    );
    read_back(source, "r");
    let source = format!(
        "function utRealText(value) {{ return value * 2.0; }}\n{source}\nconsole.log(utRealText(ratio));"
    );
    let written = translate(&source, "javascript", "r");
    assert!(written.contains("ut_real_text2 <- function(value)"));
    read_back(&source, "r");
    assert!(!translate("console.log(3);", "javascript", "r").contains("ut_real_text"));
}

#[test]
fn reads_real_elements_from_initializers_and_indexed_writes() {
    let example = include_str!("../../examples/programs/real-array.js");
    let filled = "const measurements = Array(3).fill(1.25);\nconsole.log(measurements[2]);\n";
    let mixed = "const start = 2;\nconst measurements = [start, 1.25];\nmeasurements[0] = start;\nconsole.log(measurements[0]);\n";
    let updated =
        "const measurements = [1, 2];\nmeasurements[0] = 1.25;\nconsole.log(measurements[0]);\n";
    for target in language_ids()
        .into_iter()
        .chain(machine_target_ids())
        .filter(|target| *target != "bash")
    {
        for source in [example, filled, mixed, updated] {
            let result = read_back(source, target);
            assert!(
                result
                    .lines()
                    .any(|line| line.contains("declaration measurements ")
                        && line.contains("(type array<real>)")),
                "{target}: {result}"
            );
            assert!(result.contains("index (type real)"), "{target}: {result}");
        }
    }
}

#[test]
fn reads_literals_with_a_point_or_an_exponent_as_reals() {
    let meta = meta("let a = 1.5;\nlet b = 1e3;\nlet c = 2;\n", "javascript");
    assert!(meta.contains("number 1.5 (type real)"), "{meta}");
    assert!(meta.contains("number 1000 (type real)"), "{meta}");
    assert!(meta.contains("number 2 (type integer)"), "{meta}");
}

#[test]
fn reads_the_slash_of_javascript_and_python_3_as_true_division() {
    let meta = meta(PYTHON, "python");
    assert!(meta.contains("binary realDivide (type real)"), "{meta}");
    assert_eq!(
        translate(PYTHON, "python", "javascript"),
        "const x = 7 / 2;\nconsole.log(x);\n"
    );
}

#[test]
fn writes_a_true_division_with_real_operands_where_the_slash_divides_integers() {
    assert_eq!(
        translate(HALVES, "javascript", "python"),
        "x = 7 / 2\ny = 1.5 * 2\nprint(x + y)\n"
    );
    assert_eq!(
        translate(HALVES, "javascript", "rust"),
        "fn main() {\n    let x: f64 = 7.0 / 2.0;\n    let y: f64 = 1.5 * 2.0;\n    println!(\"{}\", x + y);\n}\n"
    );
    assert!(translate(HALVES, "javascript", "c").contains(
        "int main(void) {\n    double x = 7.0 / 2;\n    double y = 1.5 * 2;\n    printf(\"%s\\n\", ut_real_text(x + y).text);\n}\n"
    ));
    assert!(
        translate(HALVES, "javascript", "java")
            .contains("        double x = 7.0 / 2;\n        double y = 1.5 * 2;\n")
    );
    assert!(translate(HALVES, "javascript", "go").contains("x := 7.0 / 2.0"));
}

#[test]
fn converts_integer_variables_that_meet_a_real() {
    let source = "function average(total, count) {\n  return total / count;\n}\nconsole.log(average(7, 2));\n";
    assert!(
        translate(source, "javascript", "c")
            .contains("double average(int total, int count) {\n    return (double) total / count;")
    );
    assert!(translate(source, "javascript", "rust").contains("total as f64 / count as f64"));
    assert!(translate(source, "javascript", "go").contains("float64(total) / float64(count)"));
}

#[test]
fn keeps_integer_division_apart_from_true_division() {
    let source = "a = 17\nb = 5\nprint(a // b)\nprint(a / b)\n";
    let javascript = translate(source, "python", "javascript");
    assert!(
        javascript.contains("console.log(utIntegerFloorDivide(a, b));"),
        "{javascript}"
    );
    assert!(javascript.contains("console.log(a / b);"), "{javascript}");
    let c = "int main(void) {\n    int a = 7 / 2;\n    return 0;\n}\n";
    assert!(translate(c, "c", "javascript").contains("const a = Math.trunc(7 / 2);"));
    assert!(translate(c, "c", "python").contains("a = ut_integer_divide(7, 2)"));
}

#[test]
fn reads_real_declarations_and_g_placeholders_of_c() {
    let source = "#include <stdio.h>\n\nint main(void) {\n    double y = 3;\n    printf(\"%g\\n\", y / 2);\n    return 0;\n}\n";
    assert!(
        translate(source, "c", "rust")
            .contains("let y: f64 = 3.0;\n    println!(\"{}\", y / 2.0);")
    );
    assert!(translate(source, "c", "python").contains("y = 3.0\nprint(y / 2)"));
}

#[test]
fn turns_slash_assignment_into_the_division_of_the_source_language() {
    let source = "y = 10\ny /= 4\nprint(y)\n";
    assert!(translate(source, "python", "rust").contains("let mut y: f64 = 10.0;\n    y /= 4.0;"));
}

#[test]
fn preserves_complete_exponentiation_in_strings_and_operator_precedence() {
    let translator = Translator::new();
    let fragment = |source: &str, from: &str, to: &str| {
        translator
            .translate_fragment(source, from, to, Options::default())
            .unwrap()
    };
    assert_eq!(
        fragment("console.log(`${2 ** 10}`);", "javascript", "python"),
        "print(f\"{2 ** 10}\")\n"
    );
    assert_eq!(
        fragment(
            "print(2 ** 3 ** 2)\nprint((2 ** 3) ** 2)\n",
            "python",
            "javascript"
        ),
        "console.log(2 ** 3 ** 2);\nconsole.log((2 ** 3) ** 2);\n"
    );
    assert_eq!(
        fragment("print(-2 ** 2)\n", "python", "javascript"),
        "console.log(-(2 ** 2));\n"
    );
    assert!(fragment("print(2 ** -2)\n", "python", "rust").contains("(2 as f64).powf(-2 as f64)"));
    assert!(
        translator
            .to_meta("console.log(`${2 & 10}`);", "javascript")
            .unwrap_err()
            .to_string()
            .contains("in interpolation")
    );
}

#[test]
fn a_const_array_binding_can_have_mutable_contents() {
    let translator = Translator::new();
    // `values.push(3)` is an unresolved member, which every target refuses.
    let source = "const values = [1, 2];\nvalues[0] = 3;\nconsole.log(values.length);\n";
    assert!(
        translator
            .translate_fragment(source, "javascript", "rust", Options::default())
            .unwrap()
            .contains("let mut values: Vec<i64>")
    );
    assert!(
        translator
            .translate_fragment(source, "javascript", "javascript", Options::default())
            .unwrap()
            .contains("const values")
    );
}

#[test]
fn integer_division_wrappers_keep_grouped_operands() {
    let translator = Translator::new();
    let source = include_str!("../../examples/arithmetic/division.c");
    let meta = translator.to_meta(source, "c").unwrap();
    for language in [
        "javascript",
        "javascript@es5",
        "typescript",
        "perl",
        "php@5",
        "lua@5.1",
        "matlab",
    ] {
        let written = translator
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        let read = translator.to_meta(&written, language).unwrap();
        assert!(
            universal_translator::meta::same_meaning(&meta, &read),
            "{language}: {written}"
        );
    }
}
#[test]
fn c_family_binary64_output_uses_independent_text_results() {
    let translator = Translator::new();
    let source = concat!(
        "const first = 17.828125;\n",
        "const second = 0.1 + 0.2;\n",
        "console.log(`${first} / ${second}`);\n",
        "const pair = `${second} / ${first}`;\n",
        "console.log(pair);\n"
    );
    let expected = translator
        .translate(source, "javascript", "javascript", Mode::default())
        .unwrap();
    for target in ["c", "objc"] {
        let written = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(written.contains(
            r#"printf("%s / %s\n", ut_real_text(first).text, ut_real_text(second).text);"#
        ));
        assert!(written.contains(
            r#"ut_text("%s / %s", ut_real_text(second).text, ut_real_text(first).text)"#
        ));
        let read = translator
            .translate(&written, target, "javascript", Mode::default())
            .unwrap();
        assert_eq!(read, expected, "{target}");
        let invalid = written.replacen("ut_real_text(first).text", "ut_real_text(first)", 1);
        let error = translator
            .translate(&invalid, target, "javascript", Mode::default())
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Real printing routine is redefined or used outside a printed text")
        );
    }
}

#[test]
fn ordered_real_reductions_preserve_empty_and_repeated_vectors() {
    let source = r#"function norm(data) {
  let total = 0.0;
  for (const x of data) {
    total += x * x;
  }
  return total;
}
const a = Array(0).fill(0.0);
const b = [-2.5, 0.25, 4.0];
console.log(norm(a));
console.log(norm(b));
console.log(norm(b));
"#;
    let translator = Translator::new();
    for target in ["bash", "sql"] {
        for program in [source.to_owned(), source.replace("x * x", "x")] {
            let check = |written: Option<&str>| {
                universal_translator::check_equivalence(
                    &translator,
                    (&program, "javascript"),
                    (written, target),
                    Options::default(),
                )
                .unwrap()
            };
            let result = check(None);
            assert!(result.equivalent, "{:?}", result.differences);
            let written = result.translation;
            assert!(!check(Some(&written.replacen("-2.5", "-2.75", 1))).equivalent);
            let (alternate, invalid) = if target == "bash" {
                let script = written.replace("i = 1; i <= NF; ++i", "i = NF; i >= 1; --i");
                let invalid = script.replace("i >= 1", "i > 1");
                (script, invalid)
            } else {
                let (prefix, rest) = written.split_once("ut_total + ").unwrap();
                let (expression, suffix) = rest.split_once('\n').unwrap();
                let script = format!("{prefix}{expression} + ut_total\n{suffix}");
                let invalid = script.replace("+ ut_total", "- ut_total");
                (script, invalid)
            };
            assert!(check(Some(&alternate)).equivalent);
            assert!(translator.to_meta(&invalid, target).is_err());
            let forged = if target == "bash" {
                written.replace("i <= NF", "i < NF")
            } else {
                written.replace("ORDER BY ut_key", "ORDER BY ut_key DESC")
            };
            for changed in [
                forged,
                written.replace("-2.5", "-0.1"),
                format!("{written}echo forged\n"),
            ] {
                assert!(translator.to_meta(&changed, target).is_err());
            }
        }
        for altered in [
            source.replace("return total;", "console.log(total); return total;"),
            source.replace("x * x", "x * x + 1.0"),
            source.replace("-2.5", "0.1"),
            source.replace("Array(0)", "Array(9999999)"),
        ] {
            assert!(
                translator
                    .translate(&altered, "javascript", target, Mode::default())
                    .is_err()
            );
        }
    }
}

#[test]
fn prints_gml_reals_without_the_two_place_debug_conversion() {
    let source = "console.log(17.828125);\nconsole.log(23.3125);\n";
    let written = translate(source, "javascript", "gml");
    assert!(written.contains("show_debug_message(ut_real_text(17.828125));"));
    read_back(source, "gml");
    read_back("const n = 17.828125;\nconsole.log(`result ${n}`);", "gml");
    assert!(!translate("console.log(7);", "javascript", "gml").contains("function ut_real_text"));
}

#[test]
fn refines_earlier_empty_and_integer_arrays_from_a_later_real_argument() {
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/780.json")).unwrap();
    let source = contract["sources"]["python"].as_str().unwrap();
    let translator = Translator::new();
    let original = translator.to_meta(source, "python").unwrap();
    for (target, spellings) in [
        (
            "go",
            &[
                "vector []float64",
                "squaredNorm([]float64{})",
                "[]float64{-3.0, 4.0, -12.0}",
            ][..],
        ),
        ("rust", &["vector: Vec<f64>", "vec![-3.0, 4.0, -12.0]"][..]),
    ] {
        let written = translate(source, "python", target);
        for spelling in spellings {
            assert!(written.contains(*spelling), "{written}");
        }
        assert!(same_meaning(
            &original,
            &translator.to_meta(&written, target).unwrap()
        ));
    }
}

#[test]
fn passes_c_text_arrays_with_verified_lengths_including_empty_inputs() {
    let source = r#"function last(words) { if (words.length === 0) { return "-"; } return words[words.length - 1]; } function relay(parts) { return last(parts); } console.log(relay(["a", "🍊"])); console.log(relay([])); console.log(relay([""]));"#;
    let written = translate(source, "javascript", "c");
    let translator = Translator::new();
    assert!(written.contains("const char *words[], ut_array_length ut_count"));
    assert!(written.contains(r#"relay((const char *[]){""}, 0)"#));
    assert!(written.contains(r#"relay((const char *[]){""}, 1)"#));
    assert!(same_meaning(
        &translator.to_meta(source, "javascript").unwrap(),
        &translator.to_meta(&written, "c").unwrap()
    ));
    for invalid in [r#"{"wrong"}, 0"#, "{0}, 0", r#"{""}, 2"#] {
        assert!(
            translator
                .to_meta(&written.replace(r#"{""}, 0"#, invalid), "c")
                .is_err()
        );
    }
}

#[test]
fn lowers_bounded_append_loops_to_verified_fixed_integer_storage() {
    let source = "function build() { const a = [1, 1]; for (let i = 1; i < 5; i++) { a.push(a[i - 1] + a[i]); a.push(a[i]); } return a.length; } console.log(build());";
    let t = Translator::new();
    let output = translate(source, "javascript", "c");
    assert!(output.contains("int a[10]"), "{output}");
    let original = t.to_meta(source, "javascript").unwrap();
    assert!(same_meaning(&original, &t.to_meta(&output, "c").unwrap()));
    for target in machine_target_ids().into_iter().chain([
        "java",
        "csharp",
        "csharp@5",
        "kotlin",
        "scala",
        "scala@2.9",
        "d",
        "dart",
        "groovy",
    ]) {
        let emitted = translate(source, "javascript", target);
        assert!(
            same_meaning(&original, &t.to_meta(&emitted, target).unwrap()),
            "{target}"
        );
        let dynamic = source.replace("a[i - 1]", "a.length");
        if target == "d" {
            let slice = translate(&dynamic, "javascript", target);
            assert!(
                slice.contains("a ~= [cast(long) a.length + a[i]]"),
                "{slice}"
            );
            read_back(&dynamic, target);
        } else if target == "dart" {
            let list = translate(&dynamic, "javascript", target);
            assert!(list.contains("a.add(a.length + a[i])"), "{list}");
            read_back(&dynamic, target);
        } else {
            let err = t
                .translate(&dynamic, "javascript", target, Mode::default())
                .unwrap_err();
            assert!(err.to_string().contains("array-growth"), "{err}");
        }
    }
    for edit in [
        output.replace("a[10]", "a[11]"),
        output.replace("ut_used_a = 2", "ut_used_a = 3"),
        output.replacen("return ", "ut_used_a = 2; return ", 1),
    ] {
        assert_ne!(edit, output);
        assert!(!same_meaning(&original, &t.to_meta(&edit, "c").unwrap()));
    }
    for unsafe_loop in [
        source.replace("i < 5", "i < 500000"),
        source.replace("a[i - 1]", "a[i + 1]"),
        source.replace("a[i - 1]", "a.length"),
        source.replace("const a", "let ut_used_a = 3; const a"),
    ] {
        let error = t
            .translate(&unsafe_loop, "javascript", "c", Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("array-growth"), "{error}");
    }
}

#[test]
fn allocates_returned_integer_arrays_in_the_consuming_c_caller() {
    let source = "function bins(a) { const result = new Array(a.length + 1).fill(0); for (let i = 0; i < a.length; i++) { result[i + 1] = a[i] + 1; } return result; } function last(a) { return a[a.length - 1]; } function run(data) { return last(bins(data)); } console.log(run([1, 2])); console.log(run([]));";
    let t = Translator::new();
    let output = translate(source, "javascript", "c");
    assert!(
        output.contains("void bins(int a[]") && output.contains("int result[]"),
        "{output}"
    );
    assert!(output.contains("ut_heap_i32(ut_out_bins,"), "{output}");
    assert!(same_meaning(
        &t.to_meta(source, "javascript").unwrap(),
        &t.to_meta(&output, "c").unwrap()
    ));
    let changed = output.replace("return last(ut_out_bins", "return last(data");
    assert_ne!(changed, output);
    assert!(
        t.to_meta(&changed, "c")
            .unwrap_err()
            .to_string()
            .contains("array length")
    );
    for unsafe_call in [
        source.replace(
            "return result;",
            "if (a.length > 2) {return a;} return result;",
        ),
        source.replace("last(bins(data))", "last(bins([1]))"),
    ] {
        let error = t
            .translate(&unsafe_call, "javascript", "c", Mode::default())
            .unwrap_err()
            .to_string();
        assert!(
            error.contains("array length") || error.contains("array result"),
            "{error}"
        );
    }
}

#[test]
fn finishes_reading_a_fresh_local_array_before_replacing_its_contents_in_c() {
    let source = "function flip(a) { const n = a.length; const out = new Array(n).fill(0); for(let j=0;j<n;j++){out[j]=a[n-1-j];} return out; } function run(n) { let data = new Array(n).fill(0); data[0] = 4; let i=0; while(i<3){data=flip(data);i++;} return data[n-1]; } console.log(run(2));";
    let t = Translator::new();
    let output = translate(source, "javascript", "c");
    assert!(
        output.contains("void flip(int a[]")
            && output.contains("a[ut_copy_flip] = out[ut_copy_flip]"),
        "{output}"
    );
    let original = t.to_meta(source, "javascript").unwrap();
    assert!(same_meaning(&original, &t.to_meta(&output, "c").unwrap()));
    let changed = output.replace("= out[ut_copy_flip]", "= out[0]");
    assert_ne!(changed, output);
    assert!(!same_meaning(&original, &t.to_meta(&changed, "c").unwrap()));
    for unsafe_call in [
        source.replacen("new Array(n)", "new Array(n + 1)", 1),
        source
            .replace("data[0] = 4;", "const saved = data; data[0] = 4;")
            .replace("return data[n-1];", "return saved[0];"),
        source.replace("return out;", "if(n>5){return a;}return out;"),
    ] {
        let error = t
            .translate(&unsafe_call, "javascript", "c", Mode::default())
            .unwrap_err()
            .to_string();
        assert!(
            error.contains("array length")
                || error.contains("array result")
                || error.contains("array type"),
            "{error}"
        );
    }
}

#[test]
fn carries_a_borrowed_c_array_length_across_repeated_in_place_returns() {
    let source = "function shift(a, d) { for (let i=0; i<a.length; i++) { a[i]=a[i]+d; } return a; } function run(data, n) { let values = data; if(n>0){ values=shift(values,n); } values=shift(values,1); return values[0]+values.length; } console.log(run([4,5], 2));";
    let t = Translator::new();
    for (input, scalar) in [
        (source.to_owned(), "int"),
        (source.replace("[4,5]", "[4000000000,5]"), "long long"),
    ] {
        let output = translate(&input, "javascript", "c");
        assert!(output.contains(&format!("{scalar}* shift(")), "{output}");
        assert!(
            output.contains(&format!("{scalar}* values = data;")),
            "{output}"
        );
        assert!(output.contains("shift(values, ut_count"), "{output}");
        assert!(same_meaning(
            &t.to_meta(&input, "javascript").unwrap(),
            &t.to_meta(&output, "c").unwrap()
        ));
        for edit in [
            output.replace("return a;", "return values;"),
            output.replace("shift(values, ut_count2,", "shift(values, 0,"),
            output.replacen("= shift(values,", "= shift(data,", 1),
        ] {
            assert_ne!(edit, output);
            let error = t.to_meta(&edit, "c").unwrap_err().to_string();
            assert!(error.contains("array length"), "{error}");
        }
    }
    let unsafe_call = source.replace("return a;", "if(d>4){return [0];} return a;");
    let error = t
        .translate(&unsafe_call, "javascript", "c", Mode::default())
        .unwrap_err()
        .to_string();
    assert!(
        error.contains("array length") || error.contains("array result"),
        "{error}"
    );
}

#[test]
fn retains_empty_c_arguments_even_when_no_length_is_read() {
    let source = "function pick(items, fallback) { if (fallback > 0) { return fallback; } return items[0]; } console.log(pick([], 1)); console.log(pick([0], 0));";
    let written = translate(source, "javascript", "c");
    assert!(written.contains("pick((int[]){0}, 0, 1)"), "{written}");
    assert!(written.contains("pick((int[]){0}, 1, 0)"), "{written}");
    let translator = Translator::new();
    assert!(same_meaning(
        &translator.to_meta(source, "javascript").unwrap(),
        &translator.to_meta(&written, "c").unwrap()
    ));
}

#[test]
fn reserves_exactly_the_slots_needed_for_consecutive_integer_appends() {
    let source =
        "const cells = [5]; const a = []; a.push(cells[0]); a.push(42); console.log(a.length);";
    let t = Translator::new();
    for input in [
        source.to_owned(),
        source.replace("[]; a.push(cells[0]);", "[cells[0]];"),
    ] {
        let original = t.to_meta(&input, "javascript").unwrap();
        for target in machine_target_ids().into_iter().chain([
            "c", "java", "csharp", "kotlin", "scala", "d", "dart", "groovy",
        ]) {
            let code = translate(&input, "javascript", target);
            assert!(
                same_meaning(&original, &t.to_meta(&code, target).unwrap()),
                "{target}"
            );
        }
    }
    let output = translate(source, "javascript", "c");
    assert!(output.contains("int a[2]"), "{output}");
    let original = t.to_meta(source, "javascript").unwrap();
    for edit in [
        output.replace("a[2]", "a[3]"),
        output.replacen("ut_used_a += 1", "ut_used_a += 2", 1),
        output.replacen("printf(", "ut_used_a = 0; printf(", 1),
    ] {
        assert_ne!(edit, output);
        assert!(!same_meaning(&original, &t.to_meta(&edit, "c").unwrap()));
    }
    for unsafe_value in ["a[0]", "a.length", "1.5"] {
        let error = t
            .translate(
                &source.replace("42", unsafe_value),
                "javascript",
                "c",
                Mode::default(),
            )
            .unwrap_err();
        assert!(error.to_string().contains("array-growth"), "{error}");
    }
}

#[test]
fn declares_named_pascal_result_arrays_before_forward_declarations() {
    for (literal, element) in [
        ("[1, 2]", "Int64"),
        ("[1.5, 2.5]", "Double"),
        (r#"["a", "b"]"#, "UTF8String"),
    ] {
        let source = format!(
            "function copy() {{ return values(); }}\nfunction values() {{ return {literal}; }}\nconst items = copy();\nconsole.log(items.length);"
        );
        let written = translate(&source, "javascript", "pascal");
        read_back(&source, "pascal");
        assert!(
            written.contains(&format!("= array of {element};")),
            "{written}"
        );
        assert!(
            written.find("type ").unwrap() < written.find("forward;").unwrap(),
            "{written}"
        );
    }
}

#[test]
fn resets_zero_filled_pascal_arrays_on_each_loop_iteration() {
    let source = "for (let i = 0; i < 2; i++) { const used = new Array(3).fill(0); console.log(used[1]); used[1] = 9; }";
    let written = translate(source, "javascript", "pascal");
    assert!(
        written.contains("Used := nil; SetLength(Used, 3);"),
        "{written}"
    );
    read_back(source, "pascal");
}

#[test]
fn allocates_real_matrix_results_in_the_consuming_c_caller() {
    let source = "function square(a, n) { const result = new Array(n*n).fill(0.0); result[0] = a[0]; return result; } function get(a, i) { return a[a.length-i]; } function run(data, width) { return get(square(data,width),width); } console.log(run([1.5],1));";
    let t = Translator::new();
    let output = translate(source, "javascript", "c");
    assert!(output.contains("void square(double a[]"), "{output}");
    assert!(output.contains("ut_heap_real(ut_out_square,"), "{output}");
    let expected = t.to_meta(source, "javascript").unwrap();
    assert!(same_meaning(&expected, &t.to_meta(&output, "c").unwrap()));
    for edit in [
        output.replace("return get(ut_out_square", "return get(data"),
        output.replacen("width * width", "width * 2", 1),
    ] {
        assert_ne!(edit, output);
        match t.to_meta(&edit, "c") {
            Ok(parsed) => assert!(!same_meaning(&expected, &parsed)),
            Err(error) => assert!(error.to_string().contains("array"), "{error}"),
        }
    }
}

#[test]
fn bash_real_operators_keep_their_operands_and_signed_results() {
    for expression in [
        "x % 2",
        "x ** 2",
        "-x",
        "x === 2.5",
        "x !== 2.5",
        "x < 2",
        "x <= 2",
        "x > 2",
        "x >= 2",
        "2 < x",
        "(x + 1) > (x - 1)",
    ] {
        let source = format!("const x = -7.5; console.log({expression});");
        read_back(&source, "bash");
    }
    read_back(
        "const x = -7.5; if (x < 2) { console.log(1); } else { console.log(0); }",
        "bash",
    );
    for statement in [
        "console.log(x % 0);",
        "console.log(x % x);",
        "if (x > 2) { console.log(1); } else if (x > 1) { console.log(2); }",
    ] {
        let source = format!("const x = 7.5; {statement}");
        assert!(
            Translator::new()
                .translate(&source, "javascript", "bash", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn integer_promotions_are_recovered_in_true_division() {
    for source in [
        "const x = 7; console.log(x / 2);",
        "const x = 7; const y = 2; console.log(x / y);",
    ] {
        for target in [
            "c", "cpp", "objc", "csharp", "java", "d", "ruby", "scala", "kotlin", "python@2",
            "swift", "nim", "ada", "lean", "fortran", "go", "blood", "kova",
        ] {
            let recovered = read_back(source, target);
            assert!(
                recovered.contains("binary realDivide (type real)"),
                "{target}: {recovered}"
            );
        }
    }
}

#[test]
fn shadowed_float_does_not_create_true_division() {
    let output = meta(
        "def float(n):\n    return n + 1\nx = 7\nprint(float(x) / 2)\n",
        "python@2",
    );
    assert!(output.contains("binary floorDivide"), "{output}");
    assert!(output.contains("call float"), "{output}");
}

#[path = "real_numbers/powers.rs"]
mod powers;

#[path = "real_numbers/python_lists.rs"]
mod python_lists;

#[test]
fn bash_named_integer_powers_preserve_both_signs_and_reject_unsafe_results() {
    let source = |factor, degree| {
        format!("const factor = {factor}; const degree = {degree}; console.log(factor ** degree);")
    };
    let translator = Translator::new();
    for (base, degree) in [(0, 0), (0, 3), (2, 3), (2, -3), (-2, -3)] {
        let input = source(base, degree);
        read_back(&input, "bash");
        let written = translate(&input, "javascript", "bash");
        let program = translator.to_meta(&written, "bash").unwrap();
        let result = program
            .node("main")
            .unwrap()
            .nodes("statements")
            .last()
            .unwrap()
            .node("value")
            .unwrap();
        assert_eq!(result.str("operator"), Some("power"));
        assert_eq!(result.str("type"), Some("real"));
        for side in ["left", "right"] {
            assert_eq!(result.node(side).unwrap().str("type"), Some("integer"));
        }
    }
    for (base, degree) in [(0, -1), (2, 54), (2, -2000)] {
        assert!(
            translator
                .translate(&source(base, degree), "javascript", "bash", Mode::default())
                .is_err()
        );
    }
    assert!(translate("console.log(2 ** 3);", "javascript", "bash").contains("2 ** 3"));
    read_back("console.log(2 ** -3);", "bash");
}
