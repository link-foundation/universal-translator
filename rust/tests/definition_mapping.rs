//! The Rust twin of js/tests/definition-mapping.test.js.
use universal_translator::{Options, PartialTranslation, Translator};

fn translate(source: &str, from: &str, to: &str) -> PartialTranslation {
    let result = Translator::new()
        .translate_partial(source, from, to, Options::default(), false)
        .unwrap();
    assert!(
        result.errors.is_empty(),
        "{from} to {to}: {:?}",
        result.errors
    );
    result
}

fn targets(result: &PartialTranslation, row: usize) -> Vec<usize> {
    result
        .line_map
        .iter()
        .filter_map(|&(a, b)| (a == row).then_some(b))
        .collect()
}

#[test]
fn bash_operators_and_adjacent_string_delimiters_align_separately() {
    let source =
        include_str!("../../examples/programs/translated/repeat-a-string/repeat-a-string.groovy");
    let result = translate(source, "groovy", "bash");
    assert_eq!(targets(&result, 4), [7]);
    assert_eq!(targets(&result, 9), [12, 13]);
    assert_eq!(targets(&result, 10), [14, 15]);
}

#[test]
fn pascal_declarations_and_assignments_share_the_implicit_perl_declaration() {
    let source = include_str!("../../examples/programs/translated/linear-search/linear-search.pas");
    let result = translate(source, "pascal", "perl");
    for row in 5..=8 {
        assert_eq!(targets(&result, row), [row]);
        assert_eq!(targets(&result, row + 8), [row]);
    }
    for row in [9, 10, 19] {
        assert_eq!(targets(&result, row), [9]);
    }
}

#[test]
fn fortran_and_ada_array_bindings_link_to_the_collapsed_loop() {
    let source = include_str!("../../examples/programs/translated/linear-search/linear-search.f90");
    let result = translate(source, "fortran", "perl");
    assert_eq!(targets(&result, 4), [5]);
    for row in [8, 9, 16] {
        assert_eq!(targets(&result, row), [9]);
    }
    let source = include_str!("../../examples/programs/translated/linear-search/linear-search.adb");
    let result = translate(source, "ada", "perl");
    for row in [14, 24] {
        assert_eq!(targets(&result, row), [9]);
    }
}

#[test]
fn typed_programs_pair_their_explicit_declarations_within_a_binding() {
    let source = include_str!("../../examples/programs/translated/linear-search/linear-search.pas");
    let result = translate(source, "pascal", "fortran");
    for row in 5..=10 {
        assert!(targets(&result, row).contains(&(row - 1)));
    }
    assert!(!targets(&result, 9).contains(&9));
    assert!(!targets(&result, 10).contains(&8));
}

#[test]
fn ada_output_maps_to_the_nasm_data_definition_and_its_use() {
    let source = include_str!(
        "../../examples/programs/translated/sum-digits-of-an-integer/sum-digits-of-an-integer.adb"
    );
    let result = translate(source, "ada", "nasm");
    let rows = targets(&result, 23);
    assert!(rows.contains(&10));
    assert!(rows.contains(&67));
}

#[test]
fn shared_data_links_to_both_uses_in_either_direction() {
    for id in ["nasm", "gas", "arm64", "llvm", "wat"] {
        let source = "console.log(\"hello\");\nconsole.log(\"hello\");\n";
        let forward = translate(source, "javascript", id);
        let row = forward
            .text
            .lines()
            .position(|line| line.contains("hello"))
            .unwrap();
        let uses: Vec<_> = forward
            .line_map
            .iter()
            .filter_map(|&(a, b)| (b == row).then_some(a))
            .collect();
        assert_eq!(uses, [0, 1], "{id}");
        let reverse = translate(&forward.text, id, "javascript");
        assert_eq!(targets(&reverse, row), [0, 1], "{id}");
    }
}

#[test]
fn machine_locals_share_their_first_implicit_assignments_in_both_directions() {
    let source = include_str!("../../examples/programs/translated/linear-search/linear-search.pl");
    for (id, first) in [
        ("jvm", 8),
        ("cil", 13),
        ("llvm", 13),
        ("wat", 12),
        ("nasm", 17),
        ("gas", 13),
        ("arm64", 13),
    ] {
        let forward = translate(source, "perl", id);
        let back = translate(&forward.text, id, "perl");
        for reverse in [false, true] {
            let rows = |row| -> Vec<_> {
                if reverse {
                    return targets(&back, row);
                }
                forward
                    .line_map
                    .iter()
                    .filter_map(|&(a, b)| (b == row).then_some(a))
                    .collect()
            };
            if id == "cil" {
                assert_eq!(rows(first), [5, 6, 7, 8, 9], "{id} reverse={reverse}");
            } else {
                for (i, row) in [5, 6, 7, 8, 9, 9].into_iter().enumerate() {
                    assert_eq!(rows(first + i), [row], "{id} reverse={reverse}, local {i}");
                }
            }
        }
    }
}

#[test]
fn aligns_separate_pascal_names_to_their_own_perl_assignments() {
    let input = include_str!("../../examples/programs/translated/linear-search/linear-search.pas")
        .replace("Wanted", "My_Value")
        .replace("Position", "MyValue");
    let result = translate(&input, "pascal", "perl");
    assert!(
        result
            .text
            .contains("my $My_Value = 53;\nmy $MyValue = -1;")
    );
    for row in [6, 7] {
        assert_eq!(targets(&result, row), [row]);
        assert_eq!(targets(&result, row + 8), [row]);
    }
}

const SCALE: &str = "function scaleValue(inputValue) {\n    const innerValue = inputValue * 2;\n    return innerValue;\n}\nconst firstValue = 42;\nconst lastValue = scaleValue(firstValue);\nconsole.log(lastValue);\n";

#[test]
fn links_routine_headers_parameter_slots_and_their_setup_both_ways() {
    let cases: &[(&str, &[&str])] = &[
        (
            "nasm",
            &[
                "scale_value:",
                "%push scale_value",
                "%define %$input_value ",
                "mov %$input_value, rdi",
            ],
        ),
        (
            "gas",
            &[
                ".type scale_value, @function",
                "scale_value:",
                ".set scale_value.input_value",
                "movq %rdi, scale_value.input_value",
            ],
        ),
        (
            "arm64",
            &[
                ".type scale_value, %function",
                "scale_value:",
                ".set scale_value.input_value",
                "str x0, [x29, #scale_value.input_value",
            ],
        ),
        (
            "jvm",
            &[".method public static scaleValue(", ".var 0 is inputValue"],
        ),
        ("cil", &[".method public static int64 ScaleValue("]),
        (
            "llvm",
            &[
                "define i64 @scale_value(",
                "%input_value.addr = alloca",
                "store i64 %input_value, ptr %input_value.addr",
            ],
        ),
        ("wat", &["(func $scale_value "]),
        (
            "fortran",
            &[
                "recursive integer(8) function scale_value(",
                "integer(8), value :: input_value",
            ],
        ),
        (
            "agda",
            &["f-scale-value : ", "f-scale-value a-input-value = "],
        ),
    ];
    for &(id, markers) in cases {
        let forward = translate(SCALE, "javascript", id);
        let back = translate(&forward.text, id, "javascript");
        for &marker in markers {
            let row = forward
                .text
                .lines()
                .position(|line| line.trim().starts_with(marker))
                .unwrap_or_else(|| panic!("{id} missing {marker}"));
            assert!(forward.line_map.contains(&(0, row)), "{id} {marker}");
            assert!(back.line_map.contains(&(row, 0)), "{id} {marker}");
        }
    }
}

#[test]
fn uses_the_actual_shell_and_perl_parameter_binding_row() {
    for (id, row) in [("bash", 2), ("perl", 4)] {
        let input = translate(SCALE, "javascript", id);
        let forward = translate(&input.text, id, "nasm");
        let back = translate(&forward.text, "nasm", id);
        for (line, owner) in [(11, row - 1), (12, row), (17, row), (18, row + 1)] {
            let peers: Vec<_> = forward
                .line_map
                .iter()
                .filter_map(|&(a, b)| (b == line).then_some(a))
                .collect();
            assert_eq!(peers, [owner], "{id} {line}");
            assert_eq!(targets(&back, line), [owner], "{id} {line}");
        }
    }
}
