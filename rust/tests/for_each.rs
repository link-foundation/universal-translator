//! The for-each loop of the meta language: ForEach { variable, array, body }.
//! Languages with a for-each syntax write it natively, the others write the
//! counting loop over a fresh index. The JavaScript twin is
//! js/tests/for-each.test.js.

use universal_translator::Mode;
use universal_translator::meta::{Node, walk};
use universal_translator::natural::natural_language_ids;
use universal_translator::translator::{Translator, language_ids, meaning_difference};

#[test]
fn fresh_index_skips_all_occupied_names() {
    let used = ["index", "position", "slot", "place"]
        .into_iter()
        .map(str::to_owned)
        .chain((2..=10).map(|n| format!("index-{n}")))
        .collect();
    assert_eq!(
        universal_translator::meta::for_each::fresh_name(&used),
        "index-11"
    );
}

const SOURCE: &str = "const numbers = [3, 4, 5];
let total = 0;
for (const number of numbers) {
  total += number;
}
console.log(total);
";

fn kinds(meta: &Node) -> Vec<String> {
    let mut found = Vec::new();
    walk(meta, |node| found.push(node.kind.clone()));
    found
}

fn translate(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate(source, from, to, Mode::ContextDependent)
        .unwrap_or_else(|error| panic!("{from} -> {to}: {error}"))
}

fn the_loop(meta: &Node) -> Node {
    meta.node("main")
        .expect("a main block")
        .nodes("statements")
        .into_iter()
        .find(|statement| statement.is("ForEach"))
        .expect("a ForEach statement")
        .clone()
}

#[test]
fn reads_rust_copied_numeric_vector_elements_only_in_iteration_context() {
    let rust = r#"fn main() {
      let data = vec![1.25, 2.5];
      for x in data.iter().copied() { println!("{}", x); }
      println!("{}", data[0]);
    }"#;
    let translator = Translator::new();
    let each = the_loop(&translator.to_meta(rust, "rust").unwrap());
    assert_eq!(each.node("array").unwrap().str("name"), Some("data"));
    assert_eq!(each.str("type"), Some("real"));
    assert!(translate(rust, "rust", "python").contains("for x in data:"));
    for other in [
        "data.iter(1).copied()",
        "data.iter().copied(1)",
        "unknown.iter().copied()",
    ] {
        let changed = rust.replace("data.iter().copied()", other);
        let each = the_loop(&translator.to_meta(&changed, "rust").unwrap());
        assert!(each.node("array").unwrap().is("Call"));
    }
}

#[test]
fn reads_nested_unbraced_loops_from_100_doors() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/564.json")).unwrap();
    for language in ["javascript", "typescript"] {
        let python = translate(task["source"].as_str().unwrap(), language, "python");
        assert!(python.contains(
            "for pass_ in range(1, 101):\n    door = pass_ - 1\n    while door < 100:\n        doors[door] = 1 - doors[door]\n        door += pass_\n"
        ));
    }
}

#[test]
fn reads_exactly_one_for_of_body_despite_its_semicolon() {
    let python = translate(
        "const values = [1, 2];\nfor (const value of values) /* keep */ console.log(value);\nconsole.log(3);\n",
        "javascript",
        "python",
    );
    assert!(python.contains("for value in values: # keep\n    print(value)\nprint(3)\n"));
}

#[test]
fn reads_for_of_as_a_for_each_over_the_array() {
    let meta = Translator::new().to_meta(SOURCE, "javascript").unwrap();
    let each = the_loop(&meta);
    assert_eq!(each.str("variable"), Some("number"));
    assert_eq!(
        each.node("array").and_then(|array| array.str("name")),
        Some("numbers")
    );
    assert!(!kinds(&meta).contains(&"CountingLoop".to_owned()));
}

#[test]
fn reads_a_range_loop_as_a_counting_loop() {
    let meta = Translator::new()
        .to_meta(
            "let total = 0;\nfor (let index = 0; index < 3; index++) {\n  total += index;\n}\n",
            "javascript",
        )
        .unwrap();
    assert!(kinds(&meta).contains(&"CountingLoop".to_owned()));
    assert!(!kinds(&meta).contains(&"ForEach".to_owned()));
}

#[test]
fn keeps_the_signed_step_in_python_ranges_and_preserves_it_on_read_back() {
    let translator = Translator::new();
    let source = concat!(
        "values = [0] * 6\nfor index in range(0, 6, 2,):\n    values[index] = 4\n",
        "for index in range(5, 0, -2):\n    print(values[index])\n"
    );
    let meta = translator.to_meta(source, "python").unwrap();
    let steps: Vec<_> = meta
        .node("main")
        .unwrap()
        .nodes("statements")
        .into_iter()
        .filter(|node| node.is("CountingLoop"))
        .map(|node| node.node("step").unwrap().number("value").unwrap())
        .collect();
    assert_eq!(steps, [2.0, -2.0]);
    let written = translator
        .from_meta(&meta, "python", Some("python"), Mode::ContextDependent)
        .unwrap();
    assert!(written.contains("range(0, 6, 2)"));
    assert!(written.contains("range(5, 0, -2)"));
    let read_back = translator.to_meta(&written, "python").unwrap();
    assert!(meaning_difference(&meta, &read_back).is_none());
    let go = translator
        .from_meta(&meta, "go", Some("python"), Mode::ContextDependent)
        .unwrap();
    assert!(go.contains("range utIntegerRange(5, 0, -2)"));
    assert!(meaning_difference(&meta, &translator.to_meta(&go, "go").unwrap()).is_none());
}

#[test]
fn uses_the_direction_of_the_stride_to_convert_lua_inclusive_limits() {
    let translator = Translator::new();
    let source = concat!(
        "for index in range(-4, 8, 3):\n    print(index)\n",
        "for index in range(7, 0, -2):\n    print(index)\n",
    );
    let meta = translator.to_meta(source, "python").unwrap();
    for language in ["lua", "lua@5.1"] {
        let written = translate(source, "python", language);
        assert!(written.contains("for index = -4, 7, 3 do"));
        assert!(written.contains("for index = 7, 1, -2 do"));
        let read_back = translator.to_meta(&written, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }
}

#[test]
fn requires_an_exact_nonzero_integer_stride_and_safe_lua_loop_arithmetic() {
    let translator = Translator::new();
    for (python, lua) in [
        ("1, 4, 0", "1, 3, 0"),
        ("1, 4, stride", "1, 3, stride"),
        ("1.5, 4, 2", "1.5, 3, 2"),
        (
            "9007199254740990, 9007199254740991, 2",
            "9007199254740990, 9007199254740990, 2",
        ),
        (
            "-9007199254740991, -9007199254740988, 3",
            "-9007199254740991, -9007199254740989, 3",
        ),
    ] {
        for language in ["lua", "lua@5.1"] {
            let error = translator
                .translate(
                    &format!("for index in range({python}):\n    print(index)\n"),
                    "python",
                    language,
                    Mode::ContextDependent,
                )
                .unwrap_err();
            assert!(
                error.to_string().contains("Lua stepped ranges require"),
                "{error}"
            );
            let error = translator
                .to_meta(
                    &format!("for index = {lua} do\n  print(index)\nend\n"),
                    language,
                )
                .unwrap_err();
            assert!(
                error.to_string().contains("Lua stepped ranges require"),
                "{error}"
            );
        }
    }
}

#[test]
fn reads_the_variable_stride_in_the_independent_python_100_doors_program() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/564.json")).unwrap();
    let translator = Translator::new();
    let meta = translator
        .to_meta(task["sources"]["python"].as_str().unwrap(), "python")
        .unwrap();
    let main = meta.node("main").unwrap().nodes("statements");
    let stride_loop = main[1].node("body").unwrap().nodes("statements");
    let step = stride_loop[0].node("step").unwrap();
    assert!(step.is_name("stride"));
    assert_eq!(step.str("type"), Some("integer"));
    let written = translator
        .from_meta(&meta, "python", Some("python"), Mode::ContextDependent)
        .unwrap();
    assert!(written.contains("range(stride, 101, stride)"));
}

#[test]
fn writes_and_reads_a_lazy_signed_range_in_modern_javascript_and_typescript() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/564.json")).unwrap();
    let translator = Translator::new();
    let meta = translator
        .to_meta(task["sources"]["python"].as_str().unwrap(), "python")
        .unwrap();
    for language in ["javascript", "typescript"] {
        let written = translator
            .from_meta(&meta, language, Some("python"), Mode::ContextDependent)
            .unwrap();
        assert!(written.contains("for (let door of utIntegerRange(stride, 101, stride))"));
        let read_back = translator.to_meta(&written, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }
    let error = translator
        .from_meta(
            &meta,
            "javascript@es5",
            Some("python"),
            Mode::ContextDependent,
        )
        .unwrap_err();
    assert!(error.to_string().contains("does not support stepped-range"));
}

#[test]
fn captures_signed_controls_and_verifies_go_and_rust_helpers() {
    let source = "ut_integer_range = 9\nstride = -2\nlimit = 0\nfor term in range(7, limit, stride):\n    print(term)\n    limit = 6\n    stride = 1\n    term = 42\nprint(ut_integer_range)\n";
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/564.json")).unwrap();
    let translator = Translator::new();
    for (language, helper) in [("go", "utIntegerRange2"), ("rust", "ut_integer_range2")] {
        for input in [
            source,
            task["sources"]["python"].as_str().unwrap(),
            "stride = 2\nfor term in range(1, 4, stride):\n    print(1)\n",
        ] {
            let meta = translator.to_meta(input, "python").unwrap();
            let written = translator
                .from_meta(&meta, language, Some("python"), Mode::ContextDependent)
                .unwrap();
            let read = translator.to_meta(&written, language).unwrap();
            assert!(meaning_difference(&meta, &read).is_none());
        }
        let written = translate(source, "python", language);
        assert!(written.contains(&format!("{helper}(7, limit, stride)")));
        assert!(written.contains("range() arg 3 must not be zero"));
        assert!(
            translator
                .to_meta(&written.replace("step > 0", "step < 0"), language)
                .is_err()
        );
        assert!(
            translator
                .translate(
                    "for term in range(0, 3, 0.5):\n    print(term)\n",
                    "python",
                    language,
                    Mode::default()
                )
                .is_err()
        );
    }
}

#[test]
fn only_treats_the_verified_helper_as_a_signed_range_in_its_own_loop_header() {
    let translator = Translator::new();
    let source = concat!(
        "ut_integer_range = 9\nfor index in range(5, 0, -2):\n",
        "    print(index)\nprint(ut_integer_range)\n"
    );
    let javascript = translate(source, "python", "javascript");
    assert!(javascript.contains("function* utIntegerRange2("));
    assert!(javascript.contains("of utIntegerRange2(5, 0, -2)"));
    let ordinary = translator
        .to_meta(
            "let utIntegerRange = [0];\nfor (let number of utIntegerRange) console.log(number);\n",
            "javascript",
        )
        .unwrap();
    assert!(kinds(&ordinary).contains(&"ForEach".to_owned()));
    for replacement in ["utIntegerRange2(5, 0, -2).values", "utIntegerRange2(5, 0)"] {
        let edited = javascript.replace("utIntegerRange2(5, 0, -2)", replacement);
        assert!(translator.to_meta(&edited, "javascript").is_err());
    }
}

#[test]
fn keeps_the_exclusive_bounds_and_step_in_controlled_language_loops() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/564.json")).unwrap();
    let translator = Translator::new();
    let meta = translator
        .to_meta(task["sources"]["python"].as_str().unwrap(), "python")
        .unwrap();
    for profile in natural_language_ids() {
        let written = translator
            .from_meta(&meta, profile, Some("python"), Mode::ContextDependent)
            .unwrap_or_else(|error| panic!("{profile}: {error}"));
        let back = translator.to_meta(&written, profile).unwrap();
        assert!(meaning_difference(&meta, &back).is_none(), "{profile}");
    }
    let signed = translate(
        "for index in range(7, 0, -2):\n    print(index)\n",
        "python",
        "english",
    );
    assert!(signed.contains("For each index from 7 to 0 exclusive in steps of -2, repeat this:"));
    let japanese = translate(
        "for index in range(7, 0, -2):\n    print(index)\n",
        "python",
        "japanese",
    );
    assert!(japanese.contains("「range」 (7) (0) (-2)"));
}

#[test]
fn reads_nim_countdown_and_visual_basic_step() {
    let translator = Translator::new();
    let python = translator
        .to_meta("for term in range(7, -1, -2):\n    print(term)\n", "python")
        .unwrap();
    let nim = "for term in system.countdown(7, 0, 2):\n  echo term\n";
    let vb = "Module Countdown\n    Sub Main()\n        For term As Long = 7 To 0 Step -2\n            Console.WriteLine(term)\n        Next\n    End Sub\nEnd Module\n";
    for (language, source) in [("nim", nim), ("vb", vb)] {
        let meta = translator.to_meta(source, language).unwrap();
        assert_eq!(meaning_difference(&python, &meta), None, "{language}");
    }
    for (language, source) in [
        ("nim", nim.replace(", 2)", ", 0)")),
        ("vb", vb.replace("Step -2", "Step 0")),
    ] {
        let error = translator.to_meta(&source, language).unwrap_err();
        assert!(error.to_string().contains("literal integer stride"));
    }
}

#[test]
fn reads_python_for_in_over_an_array() {
    let translator = Translator::new();
    let meta = translator
        .to_meta(
            "numbers = [3, 4]\nfor number in numbers:\n    print(number)\n",
            "python",
        )
        .unwrap();
    assert_eq!(the_loop(&meta).str("variable"), Some("number"));
    let counting = translator
        .to_meta("for index in range(3):\n    print(index)\n", "python")
        .unwrap();
    assert!(kinds(&counting).contains(&"CountingLoop".to_owned()));
}

#[test]
fn types_the_loop_variable_with_the_element_type() {
    let meta = Translator::new().to_meta(SOURCE, "javascript").unwrap();
    assert_eq!(the_loop(&meta).str("type"), Some("integer"));
}

#[test]
fn writes_the_loop_natively_in_the_languages_that_have_one() {
    for (language, line) in [
        ("javascript", "for (const number of numbers) {"),
        ("python", "for number in numbers:"),
        ("java", "for (int number : numbers) {"),
        ("go", "for _, number := range numbers {"),
        ("rust", "for &number in &numbers {"),
        ("kotlin", "for (number in numbers) {"),
        ("php", "foreach ($numbers as $number) {"),
        ("csharp", "foreach (int number in numbers) {"),
        ("lua", "for _, number in ipairs(numbers) do"),
    ] {
        let written = translate(SOURCE, "javascript", language);
        assert!(written.contains(line), "{language}: {written}");
    }
}

#[test]
fn writes_a_counting_loop_over_a_fresh_index_without_a_for_each() {
    let c = translate(SOURCE, "javascript", "c");
    assert!(c.contains(
        "for (int index = 0; index < (int) (sizeof numbers / sizeof numbers[0]); index++) {"
    ));
    assert!(c.contains("int number = numbers[index];"));
    let pascal = translate(SOURCE, "javascript", "pascal");
    assert!(pascal.contains("Number := Numbers[Index];"));
}

#[test]
fn picks_an_index_that_no_name_of_the_program_uses() {
    let c = translate(&SOURCE.replace("total", "index"), "javascript", "c");
    assert!(c.contains("for (int position = 0;"));
    assert!(c.contains("int number = numbers[position];"));
}

#[test]
fn writes_a_counting_loop_when_the_body_changes_the_loop_variable() {
    let python = translate(
        "const numbers = [3, 4];\nfor (let number of numbers) {\n  number += 1;\n  console.log(number);\n}\n",
        "javascript",
        "python",
    );
    assert!(!python.contains("for number in numbers"));
    assert!(python.contains("numbers[index]"));
}

#[test]
fn round_trips_javascript_through_the_meta_language() {
    let translator = Translator::new();
    let meta = translator.to_meta(SOURCE, "javascript").unwrap();
    let written = translator
        .from_meta(
            &meta,
            "javascript",
            Some("javascript"),
            Mode::ContextDependent,
        )
        .unwrap();
    assert!(written.contains("for (const number of numbers) {"));
    let back = translator.to_meta(&written, "javascript").unwrap();
    assert_eq!(meaning_difference(&meta, &back), None);
}

#[test]
fn keeps_its_meaning_through_every_grammar_language() {
    let translator = Translator::new();
    let meta = translator.to_meta(SOURCE, "javascript").unwrap();
    for language in language_ids() {
        let text = translator
            .from_meta(&meta, language, Some("javascript"), Mode::ContextDependent)
            .unwrap();
        let back = translator
            .to_meta(&text, language)
            .unwrap_or_else(|error| panic!("{language}: {error}"));
        assert_eq!(
            (language, meaning_difference(&meta, &back)),
            (language, None)
        );
    }
}

#[test]
fn writes_a_sentence_in_the_controlled_languages_that_have_one() {
    let translator = Translator::new();
    let meta = translator.to_meta(SOURCE, "javascript").unwrap();
    let english = translator
        .from_meta(&meta, "english", Some("javascript"), Mode::ContextDependent)
        .unwrap();
    assert!(english.contains("For each number in numbers, repeat this"));
    let back = translator.to_meta(&english, "english").unwrap();
    assert_eq!(meaning_difference(&meta, &back), None);
}

#[test]
fn lowers_the_loop_in_the_controlled_languages_without_a_sentence() {
    let translator = Translator::new();
    let meta = translator.to_meta(SOURCE, "javascript").unwrap();
    let german = translator
        .from_meta(&meta, "german", Some("javascript"), Mode::ContextDependent)
        .unwrap();
    let back = translator.to_meta(&german, "german").unwrap();
    assert_eq!(meaning_difference(&meta, &back), None);
}

#[test]
fn keeps_bounded_arrays_before_the_ada_procedure_body() {
    let ada = "procedure Main is
    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;
    samples : constant Integer_Array (0 .. 2) := [3, -1, 3];
begin
    for pos in Long_Long_Integer range 0 .. samples'Length - 1 loop
        Put (samples (pos), 0); New_Line;
    end loop;
end Main;
";
    let js = translate(ada, "ada", "javascript");
    assert!(js.contains("samples = [3, -1, 3]"));
    assert!(js.contains("samples[pos]"));
    assert!(
        Translator::new()
            .translate(
                &ada.replace("0 .. 2", "1 .. 3"),
                "ada",
                "javascript",
                Mode::ContextDependent
            )
            .is_err()
    );
}

#[test]
fn preserves_a_compound_constant_numerator_in_fortran_integer_division() {
    let source = "console.log(Math.trunc((1280000 + 112) / 225));\n";
    let fortran = translate(source, "javascript", "fortran");
    assert!(fortran.contains("mod((1280000 + 112), 225)"));
    assert_eq!(translate(&fortran, "fortran", "javascript"), source);
}

#[test]
fn makes_only_the_truncated_constant_shell_sort_gap_explicit_in_fortran() {
    let source = "let gap = Math.trunc(7 / 2);
gap = Math.trunc(gap / 2);
console.log(gap + Math.trunc(6 / 2));
";
    let fortran = translate(source, "javascript", "fortran");
    assert!(fortran.contains("gap = ((7 - mod(7, 2)) / 2)"));
    assert!(fortran.contains("gap = gap / 2"));
    assert!(fortran.contains("gap + 6 / 2"));
    assert_eq!(translate(&fortran, "fortran", "javascript"), source);
}

#[test]
fn preserves_fortran_literal_division_in_calls_to_user_defined_scale() {
    let source =
        "function scale(a, b) { return a * b; }\nconsole.log(scale(Math.trunc(17 / 5), 2));\n";
    let fortran = translate(source, "javascript", "fortran");
    assert!(fortran.contains("function scale_("));
    assert!(fortran.contains("scale_(((17_8 - mod(17_8, 5_8)) / 5_8), 2_8)"));
    assert!(translate(&fortran, "fortran", "javascript").contains("scale(Math.trunc(17 / 5), 2)"));
}

#[test]
fn avoids_shadowing_the_fortran_parity_intrinsic() {
    let source = "function parity(n) { return n % 2; }\nconsole.log(parity(4));\n";
    let fortran = translate(source, "javascript", "fortran");
    assert!(fortran.contains("function parity_("));
    assert!(fortran.contains("parity_(4"));
    assert!(translate(&fortran, "fortran", "javascript").contains("parity(4)"));
}

#[test]
fn rejects_constant_writes_but_preserves_shadowed_locals_and_elements() {
    for language in ["javascript", "typescript"] {
        assert!(
            Translator::new()
                .translate(
                    "const x = 1;\nwhile (x < 2) { x++; }",
                    language,
                    "python",
                    Mode::Literal
                )
                .is_err()
        );
        let source = "const x = [2];
x[0] = 4;
if (x[0] > 0) {
    let x = 1;
    x += 2;
    console.log(x);
}";
        assert!(translate(source, language, "python").contains("x[0] = 4"));
    }
}

#[test]
fn repeated_indexed_calls_keep_the_full_array() {
    let source = "function product(first, table, second) {
  return table[first + second];
}
const sample = [7, 11, 13];
for (let idx = 0; idx < 2; idx += 1) {
  console.log(product(idx, sample, 1));
}
";
    for (language, call) in [
        ("rust", "product(idx, sample.clone(), 1)"),
        ("fortran", "product_(idx, sample, 1_8)"),
        ("bash", r#"product "$idx" "${sample[*]}" 1"#),
    ] {
        let written = translate(source, "javascript", language);
        assert!(written.contains(call), "{written}");
        let back = translate(&written, language, "javascript");
        assert!(back.contains("product(idx, sample, 1)"), "{back}");
    }
}

#[test]
fn bash_copies_every_element_of_array_results() {
    let source = "function sumDifference(left, right) { return [left + right, left - right]; }
const values = sumDifference(9, 3);
console.log(values[1]);
";
    let bash = translate(source, "javascript", "bash");
    assert!(bash.contains(r#"values=("${REPLY[@]}")"#), "{bash}");
    let back = translate(&bash, "bash", "javascript");
    assert!(back.contains("values = sumDifference(9, 3)"), "{back}");
    assert!(back.contains("values[1]"), "{back}");
}

#[test]
fn bash_integer_array_literals_only_accept_decimal_words() {
    let source = "function last(data) {return data[1];}\nconsole.log(last([7, -11, 13]));\n";
    let bash = translate(source, "javascript", "bash");
    assert!(bash.contains("last '7 -11 13'"));
    assert!(translate(&bash, "bash", "javascript").contains("last([7, -11, 13])"));
    for bad in ["7 * 13", "7  13", "0x10", "7 08"] {
        let input = bash.replace("7 -11 13", bad);
        assert!(
            Translator::new()
                .translate(&input, "bash", "javascript", Mode::ContextDependent)
                .is_err()
        );
    }
}

#[test]
fn bash_round_trips_real_array_arguments_and_forwarding() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    for source in [
        include_str!("../../examples/programs/collections/numeric-array-arguments.js"),
        include_str!("../../examples/programs/collections/numeric-array-assumed-shape.js"),
        include_str!("../../examples/programs/collections/numeric-array-counts.js"),
        include_str!("../../examples/programs/collections/numeric-array-lengths.js"),
    ] {
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "bash"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(result.translation.contains("values=($1)"));
        if source.contains("function squares") {
            assert!(result.translation.contains(r#""${samples[*]}""#));
            assert!(result.translation.contains("'1.5 -2.25 4.0'"));
            assert!(result.translation.contains("awk"));
        }
    }
}

#[test]
fn objc_directory_listing_uses_indexed_iteration_and_round_trips() {
    let input = r#"import { listDirectory } from './common-library.mjs';
const entries = listDirectory("docs");
for (const entry of entries) {
  console.log(entry);
}
"#;
    let translator = Translator::new();
    let code = translator
        .translate(input, "javascript", "objc", Mode::default())
        .unwrap();
    assert!(code.contains("ut_file_length(entries)"), "{code}");
    assert!(code.contains("entries["), "{code}");
    let meta = translator.to_meta(input, "javascript").unwrap();
    let back = translator.to_meta(&code, "objc").unwrap();
    assert!(meaning_difference(&meta, &back).is_none());
}

#[test]
fn objc_direct_directory_listing_evaluates_once_without_capturing_names() {
    let input = r#"import { listDirectory } from './common-library.mjs';
const utListing1 = "docs";
for (const entry of listDirectory(utListing1)) {
  console.log(entry);
}
"#;
    let translator = Translator::new();
    let code = translator
        .translate(input, "javascript", "objc", Mode::default())
        .unwrap();
    assert_eq!(code.matches("listDirectory(").count(), 1, "{code}");
    assert!(
        code.contains("utListing2 = listDirectory(utListing1)"),
        "{code}"
    );
    assert!(code.contains("ut_file_length(utListing2)"), "{code}");
    assert!(code.contains("utListing2["), "{code}");
    let meta = translator.to_meta(input, "javascript").unwrap();
    let back = translator.to_meta(&code, "objc").unwrap();
    assert!(meaning_difference(&meta, &back).is_none());
}

#[test]
fn objc_directory_binding_used_after_iteration_is_preserved() {
    let input = r#"import { listDirectory } from './common-library.mjs';
const utListing1 = listDirectory("docs");
for (const entry of utListing1) {
  console.log(entry);
}
console.log(utListing1.length);
"#;
    let translator = Translator::new();
    let code = translator
        .translate(input, "javascript", "objc", Mode::default())
        .unwrap();
    let meta = translator.to_meta(input, "javascript").unwrap();
    let back = translator.to_meta(&code, "objc").unwrap();
    assert!(meaning_difference(&meta, &back).is_none());
}

#[test]
fn snapshots_literal_before_the_loop_changes_an_element_input() {
    let translator = Translator::new();
    let source = r#"fn main() { let mut utiteration1 = 1; for n in vec![2, utiteration1, 4] { utiteration1 += n; } println!("{}", utiteration1); }"#;
    let input = translator.to_meta(source, "rust").unwrap();
    for target in [
        "fortran", "llvm", "wat", "nasm", "arm64", "gas", "cil", "jvm",
    ] {
        let output = translate(source, "rust", target);
        assert!(output.contains("utiteration2"), "{target}");
        if target == "fortran" {
            assert!(output.contains("utiteration2 = [2_8, utiteration1, 4_8]"));
        }
        assert_eq!(
            meaning_difference(&input, &translator.to_meta(&output, target).unwrap()),
            None,
            "{target}"
        );
    }
    let named = "const utiteration1 = [2,4]; for (const n of utiteration1) console.log(n); console.log(utiteration1[1]);";
    let meta = translator.to_meta(named, "javascript").unwrap();
    let statements = meta.node("main").unwrap().nodes("statements");
    assert!(statements[0].is("Declaration"));
    assert!(statements[1].node("array").unwrap().is("Name"));
}
