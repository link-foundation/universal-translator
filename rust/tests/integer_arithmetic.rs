//! Shared rounding contracts and full helper-algorithm recognition.
use universal_translator::formal::lowering::lower_program;
use universal_translator::meta::{Node, same_meaning, walk};
use universal_translator::natural::natural_language_ids;
use universal_translator::{Mode, Options, Translator, check_equivalence};
const FLOOR: &str = "print(-7 // 3)\nprint(-7 % 3)\n";
const TRUNC: &str =
    "int main(void) { printf(\"%d\\n\", -7 / 3); printf(\"%d\\n\", -7 % 3); return 0; }";

#[test]
fn reports_unlowered_rounding_operations_before_machine_code_generation() {
    let translator = Translator::new();
    for (token, operator) in [("//", "floorDivide"), ("%", "modulo")] {
        let source = format!("print(-7 {token} 3)\n");
        let program = translator.to_meta(&source, "python").unwrap();
        let error = lower_program(&program).unwrap_err();
        assert_eq!(
            error.to_string(),
            format!("Machine targets cannot lower the binary operator \"{operator}\"")
        );
    }
}

fn operators(tree: &Node) -> Vec<String> {
    let mut found = vec![];
    walk(tree, |n| {
        if n.is("Binary") {
            found.push(n.str("operator").unwrap_or_default().to_owned());
        }
    });
    found
}
fn equivalent(t: &Translator, meta: &Node, language: &str) {
    let written = t
        .from_meta(meta, language, None, Mode::ContextDependent)
        .unwrap();
    let read = t.to_meta(&written, language).unwrap();
    assert!(same_meaning(meta, &read), "{language}: {written}\n{read:?}");
}

#[test]
fn preserves_exact_decimal_integers_from_english_in_python_fragments() {
    let translator = Translator::new();
    for (source, expected) in [
        ("1000111222333444555", "1000111222333444555"),
        ("-9007199254740993", "-9007199254740993"),
        (
            "000123456789012345678901234567890",
            "123456789012345678901234567890",
        ),
        ("9007199254740991", "9007199254740991"),
        ("1.5e2", "150.0"),
    ] {
        let english = format!("set x to {source} plus 1");
        let result = translator
            .translate_partial(&english, "english", "python", Options::default(), true)
            .unwrap();
        assert!(result.complete);
        assert_eq!(result.text, format!("x = {expected} + 1\n"));

        let meta = translator.to_meta(&english, "english").unwrap();
        let python = translator.to_meta(&result.text, "python").unwrap();
        let first_value = |program: &Node| {
            program.node("main").unwrap().nodes("statements")[0]
                .node("value")
                .unwrap()
                .clone()
        };
        assert!(same_meaning(&first_value(&meta), &first_value(&python)));
        equivalent(&translator, &meta, "english");
    }
}

#[test]
fn preserves_python_integers_through_c_fragments() {
    let translator = Translator::new();
    for digits in [
        "1000111222333444544",
        "-9007199254740993",
        "9223372036854775807",
    ] {
        let written = translator
            .translate_partial(
                &format!("i={digits}"),
                "python",
                "c",
                Options::default(),
                true,
            )
            .unwrap();
        assert!(written.complete);
        assert_eq!(written.text, format!("long long i = {digits}LL;\n"));
        for language in ["c", "cpp", "objc"] {
            let read = translator
                .translate_partial(&written.text, language, "python", Options::default(), true)
                .unwrap();
            assert!(read.complete);
            assert_eq!(read.text, format!("i = {digits}\n"));
        }
    }
}

#[test]
fn keeps_wide_integers_in_typed_arguments_and_real_arrays() {
    let translator = Translator::new();
    let argument = translator
        .translate(
            "def identity(x):\n    return x\nprint(identity(1000111222333444555))\n",
            "python",
            "fortran",
            Mode::ContextDependent,
        )
        .unwrap();
    assert!(argument.contains("identity(1000111222333444555_8)"));
    let array = translator
        .translate(
            "values = [1000111222333444555, 1.5]\n",
            "python",
            "javascript",
            Mode::ContextDependent,
        )
        .unwrap();
    assert!(array.contains("[1000111222333444555.0, 1.5]"));
}

#[test]
fn distinguishes_source_rounding_and_remainder_signs() {
    let t = Translator::new();
    for (language, source) in [
        ("python", FLOOR),
        ("python@2", "print(-7 / 3)\nprint(-7 % 3)\n"),
        ("ruby", "puts(-7 / 3)\nputs(-7 % 3)\n"),
        ("ruby", "a = -7\nputs(a.div(3))\nputs(-7 % 3)\n"),
        ("lua", FLOOR),
        ("r", "print(-7 %/% 3)\nprint(-7 %% 3)\n"),
    ] {
        assert_eq!(
            operators(&t.to_meta(source, language).unwrap()),
            ["floorDivide", "modulo"],
            "{language}"
        );
    }
    assert_eq!(
        operators(&t.to_meta(TRUNC, "c").unwrap()),
        ["divide", "remainder"]
    );
    assert_eq!(
        operators(&t.to_meta("print(-7 % 3);", "perl").unwrap()),
        ["modulo"]
    );
}

#[test]
fn keeps_generated_floor_helpers_recognizable_when_translating_c_integer_zero() {
    let t = Translator::new();
    let source = t
        .translate(
            &format!("{FLOOR}print(1 // -3)\nprint(-6 % 3)\n"),
            "python",
            "c",
            Mode::default(),
        )
        .unwrap();
    for to in ["javascript", "typescript"] {
        let result = check_equivalence(&t, (&source, "c"), (None, to), Options::default()).unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn preserves_wide_c_scalar_arguments_intermediate_products_and_formatted_results() {
    let source = "function combine(first, second) { let total = first * second; return Math.floor(total / 3); } console.log(combine(176214841, 13)); console.log(combine(9007199254740991, 1));";
    let t = Translator::new();
    let result =
        check_equivalence(&t, (source, "javascript"), (None, "c"), Options::default()).unwrap();
    let invalid =
        r#"int main(void) { double a = 0.1; printf("%lld\n", (long long) (a)); return 0; }"#;
    assert!(
        t.to_meta(invalid, "c")
            .unwrap_err()
            .to_string()
            .contains("needs an integer operand")
    );
    let output = result.translation;
    for part in [
        "long long combine(long long first, long long second)",
        "long long total = first * second",
        "long long ut_integer_floor_divide",
        "%lld",
    ] {
        assert!(output.contains(part), "{output}");
    }
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn c_family_normalizes_integer_zero_and_preserves_real_negative_zero() {
    let t = Translator::new();
    let source = r#"int main(void) {
        printf("%d\n", -1 / 3);
        printf("%d\n", -6 % 3);
        printf("%f\n", -0.0 / 3.0);
        return 0;
    }"#;
    for from in ["c", "cpp", "objc"] {
        for to in ["javascript", "javascript@es5", "typescript"] {
            let written = t.translate(source, from, to, Mode::default()).unwrap();
            assert!(written.contains("-0.0 / 3"), "{written}");
            assert_eq!(
                operators(&t.to_meta(&written, to).unwrap()),
                ["divide", "add", "remainder", "add", "realDivide"],
                "{written}"
            );
            let verified =
                check_equivalence(&t, (source, from), (None, to), Options::default()).unwrap();
            assert!(verified.equivalent, "{:?}", verified.differences);
            let without_correction = written.replace(" % 3 + 0", " % 3");
            assert_ne!(without_correction, written);
            assert!(
                !check_equivalence(
                    &t,
                    (source, from),
                    (Some(&without_correction), to),
                    Options::default()
                )
                .unwrap()
                .equivalent
            );
        }
    }
    let javascript = "console.log(Math.trunc(-1 / 3));\nconsole.log(-6 % 3);\n";
    let typescript = t
        .translate(javascript, "javascript", "typescript", Mode::default())
        .unwrap();
    assert_eq!(
        operators(&t.to_meta(&typescript, "typescript").unwrap()),
        ["divide", "remainder"]
    );
}
#[test]
fn round_trips_both_contracts_through_shared_helper_algorithms() {
    let t = Translator::new();
    for (source, from) in [(FLOOR, "python"), (TRUNC, "c")] {
        let meta = t.to_meta(source, from).unwrap();
        for language in [
            "javascript",
            "javascript@es5",
            "typescript",
            "python",
            "python@2",
            "ruby",
            "lua",
            "lua@5.1",
            "r",
            "perl",
            "php",
            "php@5",
            "c",
            "cpp",
            "csharp",
            "java",
            "go",
            "rust",
            "nim",
            "fortran",
            "rocq",
            "nasm",
            "gas",
            "arm64",
            "cil",
            "jvm",
            "llvm",
            "wat",
        ]
        .into_iter()
        .chain(natural_language_ids())
        {
            equivalent(&t, &meta, language);
        }
    }
}

#[test]
fn recognizes_previously_emitted_helpers_with_the_local_result_name() {
    let t = Translator::new();
    let meta = t.to_meta(FLOOR, "python").unwrap();
    let written = t
        .from_meta(&meta, "javascript", None, Mode::default())
        .unwrap();
    assert!(written.contains("quotient"));
    let legacy = written.replace("quotient", "result");
    let read = t.to_meta(&legacy, "javascript").unwrap();
    assert!(same_meaning(&meta, &read));
}
#[test]
fn preserves_floor_and_modulo_compound_assignments() {
    let t = Translator::new();
    let meta = t
        .to_meta(
            "value = -7\nvalue //= 3\nvalue %= 2\nprint(value)\n",
            "python",
        )
        .unwrap();
    assert_eq!(operators(&meta), ["floorDivide", "modulo"]);
    for language in ["javascript", "python", "perl", "rust"] {
        equivalent(&t, &meta, language);
    }
}
#[test]
fn real_slash_remains_true_division() {
    let t = Translator::new();
    for (language, source) in [
        ("ruby", "puts(-7.0 / 3)\n"),
        ("python@2", "print(-7.0 / 3)\n"),
    ] {
        assert_eq!(
            operators(&t.to_meta(source, language).unwrap()),
            ["realDivide"]
        );
    }
    assert!(
        t.translate("print(7.0 // 3)\n", "python", "c", Mode::default())
            .unwrap_err()
            .to_string()
            .contains("Real floorDivide")
    );
}
#[test]
fn fresh_names_and_complete_unshadowed_algorithms() {
    let t = Translator::new();
    let meta=t.to_meta("def ut_integer_floor_divide(first, second):\n    return first + second\n\nprint(-7 // 3)\n","python").unwrap();
    equivalent(&t, &meta, "javascript");
    let written = t
        .translate(FLOOR, "python", "javascript", Mode::default())
        .unwrap();
    for invalid in [
        written.replace("quotient -= 1", "quotient += 1"),
        written.replace("return quotient;", "return\nquotient;"),
        format!("{written}\nconst escaped = utIntegerFloorDivide;"),
        format!("{written}\nfunction shadow(utIntegerFloorDivide) {{ return 1; }}"),
        format!("{written}\nfunction utIntegerFloorDivide(first, second) {{ return 1; }}"),
        written.replace(
            "utIntegerFloorDivide(-7, 3)",
            "utIntegerFloorDivide(-7, 3, 9)",
        ),
    ] {
        assert!(
            t.to_meta(&invalid, "javascript")
                .unwrap()
                .nodes("functions")
                .iter()
                .any(|f| f.str("name") == Some("ut-integer-floor-divide")),
            "{invalid}"
        );
    }
}

#[test]
fn reads_integer_truth_tests_as_explicit_predicates_after_inference() {
    let translator = Translator::new();
    for (language, source, count) in [
        (
            "python",
            "def odd(n: int):\n    if n % 2:\n        return 1\n    return 0\nprint(odd(-3))\n",
            1,
        ),
        ("python@2", "n = 2\nwhile n:\n    n -= 1\n", 1),
        ("python", "x = 2\nif x and not (x % 2):\n    print(x)\n", 2),
        ("javascript", "let n = 2; while (n) { n -= 1; }", 1),
        ("python", "x = True\nif x:\n    print(1)\n", 0),
        ("ruby", "if 0\n  puts(1)\nend\n", 0),
    ] {
        let meta = translator.to_meta(source, language).unwrap();
        assert_eq!(
            operators(&meta)
                .iter()
                .filter(|op| *op == "notEqual")
                .count(),
            count,
            "{source}"
        );
        if count > 0 {
            for target in ["go", "rust"] {
                equivalent(&translator, &meta, target);
            }
        }
    }
}

#[test]
fn resolves_a_forwarded_boolean_before_lowering_integer_conditions() {
    let translator = Translator::new();
    let input = "function pick(ok) { if (ok) { return 7; } return 3; } function relay(flag) { return pick(flag); } console.log(relay(true));";
    let program = translator.to_meta(input, "javascript").unwrap();
    assert_eq!(
        program.nodes("functions")[0].nodes("parameters")[0].str("type"),
        Some("boolean")
    );
    assert!(operators(&program).is_empty());
    for to in ["python", "go", "rust"] {
        equivalent(&translator, &program, to);
    }
}

#[test]
fn widens_integer_array_folds_even_when_every_digit_is_small() {
    let source = "function digits(a) { let total = 0; for (let i = 0; i < a.length; i++) { total = total * 10 + a[i]; } return total; } console.log(digits([3,0,0,0,0,0,0,0,0,0]));";
    let t = Translator::new();
    let result =
        check_equivalence(&t, (source, "javascript"), (None, "c"), Options::default()).unwrap();
    assert!(result.translation.contains("long long total = 0LL"));
    assert!(result.translation.contains("%lld"));
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn keeps_large_products_wide_through_c_arrays_and_calls() {
    let source = "function store(a) { const result = new Array(1).fill(0); result[0] = a[0] * 100; return result[0]; } console.log(store([50000000]));";
    let t = Translator::new();
    let result =
        check_equivalence(&t, (source, "javascript"), (None, "c"), Options::default()).unwrap();
    for part in [
        "long long result[",
        "long long a[]",
        "(long long[]){50000000LL}",
    ] {
        assert!(result.translation.contains(part), "{}", result.translation);
    }
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn widens_integer_place_values_updated_by_a_constant_factor_in_c() {
    let source = "function power(n) { let value = 1; for (let i=0;i<n;i++) {value*=10;} return value; } console.log(power(10));";
    let t = Translator::new();
    let result =
        check_equivalence(&t, (source, "javascript"), (None, "c"), Options::default()).unwrap();
    assert!(result.translation.contains("long long value = 1LL"));
    assert!(result.translation.contains("%lld"));
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn widens_local_multiply_adds_that_build_a_number_from_small_digits() {
    let source = "let value = 0; for (let i = 0; i < 10; i++) { value = value * 10 + 3; } console.log(value);";
    let t = Translator::new();
    for (to, ty) in [
        ("c", "long long"),
        ("objc", "long long"),
        ("cpp", "std::int64_t"),
        ("java", "long"),
    ] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(
            result.translation.contains(&format!("{ty} value")),
            "{}",
            result.translation
        );
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn recognizes_java_array_fills_after_checking_wide_indices() {
    let t = Translator::new();
    let source = r#"function label(n) { const cells = new Array(n * n).fill(""); const marks = new Array(n).fill(3); return `${cells[0]}${marks[0]}`; } console.log(label(3)); console.log(3000000000);"#;
    for to in ["java", "java@1.4", "java@5"] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(
            result.translation.contains("Math.toIntExact")
                || result.translation.contains("Integer.parseInt")
        );
        assert!(result.equivalent, "{:?}", result.differences);
        let partial = result.translation.replace(" < n * n;", " < n;");
        assert!(!same_meaning(
            &t.to_meta(source, "javascript").unwrap(),
            &t.to_meta(&partial, to).unwrap()
        ));
    }
}

#[test]
fn widens_chained_products_on_either_side_of_an_integer_multiplication() {
    let t = Translator::new();
    for product in ["k * k * k * k * k", "k * ((k * k) * (k * k))"] {
        let source = format!("function power(k) {{ return {product}; }} console.log(power(249));");
        for (to, ty) in [
            ("c", "long long"),
            ("objc", "long long"),
            ("cpp", "std::int64_t"),
            ("java", "long"),
            ("java@1.4", "long"),
        ] {
            let result = check_equivalence(
                &t,
                (source.as_str(), "javascript"),
                (None, to),
                Options::default(),
            )
            .unwrap();
            assert!(
                result.translation.contains(&format!("{ty} power")),
                "{}",
                result.translation
            );
            assert!(result.equivalent, "{:?}", result.differences);
        }
    }
}

#[test]
fn widens_self_addition_across_calls_with_small_literals() {
    let source = "function grow(value) { for (let i = 0; i < 32; i++) { value += value; } return value; } console.log(grow(1));";
    let t = Translator::new();
    for (to, ty) in [
        ("c", "long long"),
        ("objc", "long long"),
        ("cpp", "std::int64_t"),
        ("java", "long"),
        ("java@1.4", "long"),
    ] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(
            result.translation.contains(&format!("{ty} value")),
            "{}",
            result.translation
        );
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn widens_a_scaled_recurrence_carried_through_a_temporary() {
    let source = "function lucas(b) { let a = 1; let c = 1; for (let i = 2; i < 15; i++) { const next = b * c + a; a = c; c = next; } return c; } console.log(lucas(9));";
    let t = Translator::new();
    for (to, expected) in [
        ("r", "lucas(9)"),
        ("c", "long long lucas"),
        ("objc", "long long lucas"),
        ("cpp", "std::int64_t lucas"),
        ("java", "long lucas"),
        ("java@1.4", "long lucas"),
    ] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(
            result.translation.contains(expected),
            "{}",
            result.translation
        );
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn widens_products_before_taking_a_computed_remainder() {
    let source = "function reduce(q) { const divisor = q * q; let value = divisor - 1; value = value * q % divisor; return value; } console.log(reduce(2000));";
    let t = Translator::new();
    let r = check_equivalence(&t, (source, "javascript"), (None, "r"), Options::default()).unwrap();
    assert!(r.translation.contains("reduce(2000)"), "{}", r.translation);
    assert!(r.equivalent, "{:?}", r.differences);
    for (to, ty) in [
        ("c", "long long"),
        ("objc", "long long"),
        ("cpp", "std::int64_t"),
        ("java", "long"),
        ("java@1.4", "long"),
    ] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(
            result.translation.contains(&format!("{ty} value")),
            "{}",
            result.translation
        );
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn widens_integer_array_products_accumulated_into_a_slot() {
    let source = "const factors = [30000, 30000]; const sums = [0]; for (let i=0; i<3; i++) { sums[0] += factors[0] * factors[1]; } console.log(sums[0]);";
    let t = Translator::new();
    for (to, storage) in [
        ("c", "long long sums["),
        ("objc", "long long sums["),
        ("cpp", "std::vector<std::int64_t> sums"),
        ("java", "long[] sums"),
    ] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(
            result.translation.contains(storage),
            "{}",
            result.translation
        );
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn checks_wide_array_positions_using_java_14_apis() {
    let source = "const table = [3000000000]; let i = 0; table[i] += 1; console.log(table[i]);";
    let t = Translator::new();
    let result = check_equivalence(
        &t,
        (source, "javascript"),
        (None, "java@1.4"),
        Options::default(),
    )
    .unwrap();
    assert!(result.translation.contains("long[] table"));
    assert!(
        result
            .translation
            .contains("Integer.parseInt(Long.toString(i))")
    );
    assert!(!result.translation.contains("toIntExact"));
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn reads_qualified_type_in_widened_cpp_range_loop() {
    let translator = Translator::new();
    let source = "const data = [1, 2]; let n = 0; for (const byte of data) n = n * 256 + byte; console.log(n);";
    let tree = translator.to_meta(source, "javascript").unwrap();
    let written = translator
        .from_meta(&tree, "cpp", None, Mode::default())
        .unwrap();
    assert!(written.contains("for (std::int64_t byte : data)"));
    equivalent(&translator, &tree, "cpp");
}

#[test]
fn restores_bash_calls_in_subscripts_and_assigned_values_in_order() {
    use universal_translator::{Mode, Translator, translator::meaning_difference};
    let translator = Translator::new();
    for assignment in [
        "a[1] = Math.floor(n / 2)",
        "a[Math.floor(n / 5)] = 3",
        "a[Math.floor(n / 5)] = Math.floor(n / 2) + a[Math.floor(n / 7)]",
    ] {
        let source = format!("const a = [4, 5]; const n = 6; {assignment}; console.log(a[1]);");
        let expected = translator.to_meta(&source, "javascript").unwrap();
        let written = translator
            .translate(&source, "javascript", "bash", Mode::default())
            .unwrap();
        assert!(!written.contains("ut_integer_floor_divide$"), "{written}");
        let read = translator.to_meta(&written, "bash").unwrap();
        assert_eq!(meaning_difference(&expected, &read), None, "{written}");
    }
}

#[test]
fn negative_values_in_adjacent_template_slots() {
    let t = Translator::new();
    let python = "x = [0, 1]\nx[0] = -1\nif x[0] == -2:\n    print(3)\n";
    for id in ["minimal-punjabi", "minimal-gujarati"] {
        let words = t
            .translate(python, "python", id, Mode::ContextDependent)
            .unwrap();
        assert_eq!(
            t.translate(&words, id, "python", Mode::ContextDependent)
                .unwrap(),
            python
        );
    }
}

#[test]
fn rust_module_integer_widths_and_imports() {
    let source = include_str!("../../dev/log/issues/56/pulls/68/main.rs");
    let translator = Translator::new();
    let result = translator
        .translate_partial(source, "rust", "python", Options::default(), true)
        .unwrap();
    assert!(result.complete, "{:?}", result.errors);
    assert_eq!(
        result.text,
        translator
            .translate(source, "rust", "python", Mode::ContextDependent)
            .unwrap()
    );
    assert!(
        translator
            .unsupported_concepts(source, "rust", "python", Options::default())
            .unwrap()
            .is_empty()
    );
    assert!(result.text.contains("from link_cli import LinkStorage"));
    assert!(result.text.contains("nonlocal seed"));
    assert!(result.text.contains("seed &= (1 << 64) - 1"));
    assert!(result.text.contains("class Graph(Store):"));
}

#[test]
fn rust_module_recovery_keeps_imported_methods() {
    let source = "use vendor::{Reader as Input, Writer};\npub fn read(r: Input) { r.lock(); }\ncustom_declaration!(future_api);\npub fn write(w: Writer) { w.insert(1); }";
    let t = Translator::new();
    let result = t
        .translate_partial(source, "rust", "python", Options::default(), false)
        .unwrap();
    assert_eq!(result.read_lines, 3);
    assert_eq!(result.errors.len(), 1);
    assert_eq!(result.errors[0].line, 3);
    assert!(result.text.contains("r.lock()"));
    assert!(result.text.contains("w.insert(1)"));
    assert!(
        t.translate(source, "rust", "python", Mode::ContextDependent)
            .is_err()
    );
}

#[test]
fn rust_scoped_module_receivers() {
    let source = "pub fn add() {use crate::lib::Blob; Blob::new().insert(1); }";
    let t = Translator::new();
    let result = t
        .translate(source, "rust", "python", Mode::ContextDependent)
        .unwrap();
    assert!(result.contains("    from lib import Blob"));
    assert!(result.contains("Blob.new().insert(1)"));
}

#[test]
fn integer_power_recognition_respects_the_exponent_domain() {
    let translator = Translator::new();
    let written = translator
        .translate("console.log(7 ** 2);", "javascript", "c", Mode::default())
        .unwrap();
    assert!(written.contains("ut_integer_power(7, 2)"));
    let edited = written.replace("(7, 2)", "(7, -2)");
    let program = translator.to_meta(&edited, "c").unwrap();
    assert_eq!(program.nodes("functions").len(), 1);
    assert!(!operators(&program).iter().any(|op| op == "power"));
    let error = translator
        .translate(
            "console.log(2 ** 4294967296);",
            "javascript",
            "rust",
            Mode::default(),
        )
        .unwrap_err();
    assert!(error.to_string().contains("must fit u32"));
}

#[path = "integer_arithmetic/operator_inventory.rs"]
mod operator_inventory;

#[path = "integer_arithmetic/signed_real_remainder.rs"]
mod signed_real_remainder;

#[test]
fn widens_products_before_remainder_and_checks_array_offsets() {
    let source = "function draw(seed) {
        const table = new Array(2).fill(0);
        let state = seed;
        for (let i = 0; i < 2; i++) {
            state = state * 48271 % 2147483647;
            table[i] = state;
        }
        return table[1];
    }
    console.log(draw(100000));";
    let t = Translator::new();
    for (to, allocation, factor) in [
        ("csharp", "new long[2L]", "48271L"),
        ("csharp@5", "new long[2L]", "48271L"),
        ("kotlin", "LongArray(Math.toIntExact(2L))", "48271L"),
        ("crystal", "Array.new(2_i64, 0_i64)", "48271_i64"),
    ] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        let code = result.translation;
        assert!(code.contains(allocation) && code.contains(factor), "{code}");
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn keeps_kotlin_size_and_text_comparisons_wide() {
    let source = r#"function pick(a, word) {
        if (word !== "" && a.length === 1) { return a[0]; }
        return 0;
    }
    console.log(pick([4000000000000000], "first"));"#;
    let t = Translator::new();
    let result = check_equivalence(
        &t,
        (source, "javascript"),
        (None, "kotlin"),
        Options::default(),
    )
    .unwrap();
    let code = result.translation;
    for token in [
        "longArrayOf(4000000000000000L)",
        "a.size.toLong() == 1L",
        "ut_scalar_compare(left: String, right: String): Long",
    ] {
        assert!(code.contains(token), "{code}");
    }
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn passes_large_nim_literals_to_native_int_parameters() {
    let source = "function first(n) { return n; } console.log(first(4000000000000000)); console.log(first(-2147483649)); console.log(first(2147483647));";
    let t = Translator::new();
    let result = check_equivalence(
        &t,
        (source, "javascript"),
        (None, "nim"),
        Options::default(),
    )
    .unwrap();
    for token in [
        "first(system.int(4000000000000000))",
        "first(system.int(-2147483649))",
        "first(2147483647)",
    ] {
        assert!(result.translation.contains(token), "{}", result.translation);
    }
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn widens_fibonacci_sums_stored_back_into_an_integer_array() {
    let source = "function fib(n) {
        const terms = new Array(n + 1).fill(0);
        terms[1] = 1;
        for (let i = 2; i < n + 1; i++) {
            terms[i] = terms[i - 1] + terms[i - 2];
        }
        return terms[n];
    }
    console.log(fib(47));";
    let t = Translator::new();
    for (to, allocation) in [
        ("csharp", "new long["),
        ("csharp@5", "new long["),
        ("kotlin", "LongArray("),
        ("crystal", "0_i64"),
    ] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(
            result.translation.contains(allocation),
            "{}",
            result.translation
        );
        assert!(result.equivalent, "{:?}", result.differences);
    }
}

#[test]
fn checks_capacity_before_recovering_appends_through_jvm_index_conversions() {
    let source = "function build() {
        const a = [1, 1];
        for (let i = 1; i < 47; i++) {
            a.push(a[i - 1] + a[i]);
        }
        return a[47];
    }
    console.log(build());";
    let t = Translator::new();
    for to in ["java", "java@1.4", "java@5", "kotlin"] {
        let result =
            check_equivalence(&t, (source, "javascript"), (None, to), Options::default()).unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let altered = result.translation.replacen("48L", "49L", 1);
        assert_ne!(altered, result.translation);
        let wrong = check_equivalence(
            &t,
            (source, "javascript"),
            (Some(&altered), to),
            Options::default(),
        )
        .unwrap();
        assert!(!wrong.equivalent, "{to}");
    }
}

#[test]
fn recursive_bash_bits_require_condition_only_observations() {
    let shell = r#"test_bit() {
  local n=$1
  if (( n > 1 )); then
    test_bit $(( (n / 2) )); return
  fi
  REPLY=1; return
}
if (( (!$(test_bit 4; echo $REPLY)) )); then
  printf '%s\n' 7
fi
"#;
    let t = Translator::new();
    let result = |text: &str| {
        let meta = t.to_meta(text, "bash").unwrap();
        meta.nodes("functions")[0]
            .str("returnType")
            .unwrap()
            .to_owned()
    };
    assert_eq!(result(shell), "boolean");
    assert_eq!(result(shell.split("if (( (!").next().unwrap()), "integer");
    assert_eq!(
        result(&format!("{shell}test_bit 5\nprintf '%s\\n' \"$REPLY\"\n")),
        "integer"
    );
    assert_eq!(result(&shell.replace("REPLY=1", "REPLY=3")), "integer");
    assert_eq!(
        result(&shell.replace(
            "test_bit $(( (n / 2) )); return",
            "REPLY=$(( 1 + $(test_bit 1; echo $REPLY) )); return"
        )),
        "integer"
    );
}
