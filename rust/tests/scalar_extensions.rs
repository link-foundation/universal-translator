use universal_translator::meta::same_meaning;
use universal_translator::{Mode, Translator};

#[test]
fn elixir_reduction_bounds_lower_nested_integer_arithmetic() {
    let source = "items = [14, 4]
total = 0
{total} = for n <- 0..((rem(div(Enum.fetch!(items, 0), 2), 5) - 1))//1, reduce: {total} do
  {total} ->
    total = total + n
    {total}
end
IO.puts(total)
";
    let code = Translator::new()
        .translate(source, "elixir", "javascript", Mode::default())
        .unwrap();
    assert!(code.contains("Math.trunc(items[0] / 2) % 5"), "{code}");
}

#[test]
fn elixir_interpolation_lowers_list_indices_and_integer_arithmetic() {
    let source = "items = [2, 4]\nIO.puts(\"n=#{Enum.fetch!(items, rem(div(6, 2), 2))}\")\n";
    let code = Translator::new()
        .translate(source, "elixir", "javascript", Mode::default())
        .unwrap();
    assert!(code.contains("n=${items[Math.trunc(6 / 2) % 2]}"), "{code}");
}

#[test]
fn crystal_wide_decimal_literals() {
    let t = Translator::new();
    let wide = t
        .to_meta("puts 4_294_967_296_i64 + 2_i64\n", "crystal")
        .unwrap();
    let plain = t.to_meta("puts 4294967296 + 2\n", "crystal").unwrap();
    assert!(same_meaning(&wide, &plain));
    for invalid in ["1.5_i64", "2_i64extra", "2_i64_"] {
        assert!(t.to_meta(&format!("puts {invalid}\n"), "crystal").is_err());
    }
    assert!(t.to_meta("puts 2_i64\n", "ruby").is_err());
}

fn verify(source: &str, targets: &[&str]) {
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    for &id in targets {
        let code = t
            .from_meta(&meta, id, Some("javascript"), Mode::default())
            .unwrap();
        let back = t.to_meta(&code, id).unwrap();
        assert!(same_meaning(&meta, &back), "{id}: {code}");
    }
}
#[test]
fn rattle_borrows_do_not_change_the_printed_value() {
    let translator = Translator::new();
    let source = r#"fn main() {
    let mut value: i64 = 7;
    println!("{}", value);
}"#;
    let expected = translator.to_meta(source, "rattle").unwrap();
    for arg in ["&value", "&mut value"] {
        let actual = translator
            .to_meta(&source.replace(", value", &format!(", {arg}")), "rattle")
            .unwrap();
        assert!(same_meaning(&expected, &actual), "{arg}");
    }
}

#[test]
fn unicode_scalar_runtime_operations() {
    for source in [
        include_str!("../../examples/programs/library-member-resolution.js"),
        include_str!("../../examples/programs/string-length.js"),
        include_str!("../../examples/programs/substring.js"),
        include_str!("../../examples/programs/string-comparison.js"),
        include_str!("../../examples/programs/reverse-a-string.js"),
        include_str!("../../examples/programs/palindrome-detection.js"),
        include_str!("../../examples/programs/count-occurrences-of-a-substring.js"),
    ] {
        verify(source, &["blood", "crystal", "elixir", "kova", "rattle"]);
    }
}

#[test]
fn early_returns_exit_one_function() {
    for source in [
        include_str!("../../examples/programs/factorial.js"),
        include_str!("../../examples/programs/ackermann-function.js"),
        include_str!("../../examples/programs/mutual-recursion.js"),
        include_str!("../../examples/programs/primality-by-trial-division.js"),
    ] {
        verify(source, &["elixir"]);
    }
}

#[test]
fn array_construction_iteration_and_indexed_updates() {
    for source in [
        include_str!("../../examples/programs/loops-foreach.js"),
        include_str!("../../examples/programs/greatest-element-of-a-list.js"),
        include_str!("../../examples/programs/linear-search.js"),
        include_str!("../../examples/programs/sum-and-product-of-an-array.js"),
        include_str!("../../examples/programs/bubble-sort.js"),
        include_str!("../../examples/programs/sieve-of-eratosthenes.js"),
    ] {
        verify(source, &["blood", "crystal", "elixir", "kova", "rattle"]);
    }
}

#[test]
fn comprehension_rebinding() {
    verify(
        "let x = 1; for(let i=0;i<3;i++){ x = x + i; } console.log(x);",
        &["elixir"],
    );
}

#[test]
fn process_inputs_and_text_files() {
    for source in [
        include_str!("../../examples/programs/user-input-text.js"),
        include_str!("../../examples/programs/command-line-arguments.js"),
        include_str!("../../examples/programs/read-a-file-line-by-line.js"),
        include_str!("../../examples/programs/write-entire-file.js"),
    ] {
        verify(
            source,
            &[
                "crystal", "elixir", "rattle", "fortran", "matlab", "bash", "kova", "blood",
            ],
        );
    }
}

#[test]
fn gml_arguments_and_text_files() {
    for source in [
        include_str!("../../examples/programs/command-line-arguments.js"),
        include_str!("../../examples/programs/read-a-file-line-by-line.js"),
        include_str!("../../examples/programs/write-entire-file.js"),
    ] {
        verify(source, &["gml"]);
    }
}

#[test]
fn real_function_signatures_and_arrays() {
    for source in [
        include_str!("../../examples/programs/temperature-conversion.js"),
        include_str!("../../examples/programs/real-array.js"),
    ] {
        verify(
            source,
            &["bash", "blood", "crystal", "elixir", "kova", "rattle"],
        );
    }
}

#[test]
fn mixed_numeric_operations() {
    verify(
        "const n=3; console.log(n+1.5);",
        &["kova", "blood", "rattle"],
    );
}

#[test]
fn nested_io_calls() {
    let source =
        "function leaf(n) { console.log(n); }\nfunction nested(n) { leaf(n); }\nnested(1);";
    verify(source, &["blood", "kova"]);
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    for (id, signature, call) in [
        (
            "blood",
            "fn nested(n: i64) needs { std.sys.Stdio } fails { std.sys.IoError }",
            "leaf(n)?",
        ),
        (
            "kova",
            "fn nested(n: i64, io: std::Io) !std::IoError",
            "try leaf(n, io)",
        ),
    ] {
        let code = t
            .from_meta(&meta, id, Some("javascript"), Mode::default())
            .unwrap();
        if id == "kova" {
            let legacy = code
                .replace("n: i64, io: std::Io", "io: std::Io, n: i64")
                .replace("leaf(n, io)", "leaf(io, n)")
                .replace("nested(1, io)", "nested(io, 1)");
            assert!(same_meaning(&meta, &t.to_meta(&legacy, id).unwrap()));
        }
        assert!(code.contains(signature) && code.contains(call), "{code}");
    }
}

#[test]
fn text_array_backends() {
    let source = include_str!("../../examples/programs/reverse-a-string.js");
    verify(
        source,
        &["gml", "fortran", "matlab", "lean", "rocq", "bash"],
    );
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    for (id, fragment) in [
        ("bash", r#"characters=("${REPLY_BYTES[@]}")"#),
        ("fortran", "ut_map_key_text(characters(index + 1))"),
        ("rocq", "ut_scalar_characters_item characters index"),
    ] {
        let code = t
            .from_meta(&meta, id, Some("javascript"), Mode::default())
            .unwrap();
        assert!(code.contains(fragment), "{code}");
    }
}

#[test]
fn objective_c_text_files() {
    for source in [
        include_str!("../../examples/programs/read-a-file-line-by-line.js"),
        include_str!("../../examples/programs/write-entire-file.js"),
    ] {
        verify(source, &["objc"]);
    }
}
#[test]
fn recursive_procedures() {
    verify(
        include_str!("../../examples/programs/towers-of-hanoi.js"),
        &["blood", "crystal", "elixir", "kova", "rattle"],
    );
}
#[test]
fn typed_abs_helpers() {
    verify(
        include_str!("../../examples/programs/library-member-resolution.js"),
        &["bash", "lean", "rocq"],
    );
    verify(
        "const delta = -2.25; console.log(Math.abs(delta));",
        &["bash", "lean", "rocq", "blood", "kova", "rattle"],
    );
}

#[test]
fn named_workers_and_tcp_streams() {
    let t = Translator::new();
    for source in [
        include_str!("../../examples/programs/objects-and-concurrency/concurrent-computing.py"),
        include_str!("../../examples/programs/objects-and-concurrency/sockets.py"),
    ] {
        let meta = t.to_meta(source, "python").unwrap();
        for id in [
            "elixir", "crystal", "rattle", "blood", "kova", "lean", "rocq", "matlab", "gml", "bash",
        ] {
            let code = t
                .from_meta(&meta, id, Some("python"), Mode::default())
                .unwrap();
            if id == "kova" && source.contains("thread_start") {
                assert!(code.contains("taskgroup (io) {"));
                assert_eq!(code.matches(" = spawn ").count(), 2);
            }
            let back = t.to_meta(&code, id).unwrap();
            assert!(same_meaning(&meta, &back), "{id}: {code}");
        }
    }
}

#[test]
fn reject_ungrouped_or_effectful_kova_workers() {
    let t = Translator::new();
    for source in [
        "def compute():\n    return 7\n\nprint(thread_join(thread_start(compute)))",
        "def compute():\n    print(7)\n    return 7\n\nh = thread_start(compute)\nprint(thread_join(h))",
    ] {
        let program = format!("from common_library import thread_start, thread_join\n\n{source}\n");
        let meta = t.to_meta(&program, "python").unwrap();
        assert!(
            t.from_meta(&meta, "kova", Some("python"), Mode::default())
                .is_err()
        );
    }
}

#[test]
fn rebind_real_arrays_alongside_integer_results() {
    let t = Translator::new();
    for initial in ["weights()", "[0.5]"] {
        let source = "function bounds() { return [1, 2]; } function weights() { return [0.25, 0.75]; } const limits = bounds(); let a = INITIAL; a = weights(); console.log(limits[1]); console.log(a[0]);".replace("INITIAL", initial);
        let meta = t.to_meta(&source, "javascript").unwrap();
        for id in ["c", "objc"] {
            let code = t
                .from_meta(&meta, id, Some("javascript"), Mode::default())
                .unwrap();
            assert!(code.contains("void *ut_heap_adopt"));
            assert!(same_meaning(&meta, &t.to_meta(&code, id).unwrap()));
            let changed = code.replace(
                "ut_heap_replace(a, weights())",
                "ut_heap_replace(a, bounds())",
            );
            assert!(t.to_meta(&changed, id).is_err());
        }
    }
}

#[test]
fn distinct_numeric_c_array_results() {
    verify(
        include_str!("../../examples/programs/collections/numeric-array-results.js"),
        &["c", "objc"],
    );
}

#[test]
fn array_growth_and_numeric_parameters_in_scalar_profiles() {
    use universal_translator::{Options, check_equivalence};
    for source in [
        include_str!("../../examples/programs/collections/array-growth.js"),
        include_str!("../../examples/programs/collections/numeric-array-arguments.js"),
        include_str!("../../examples/programs/collections/numeric-array-assumed-shape.js"),
        include_str!("../../examples/programs/collections/numeric-array-counts.js"),
        include_str!("../../examples/programs/collections/numeric-array-lengths.js"),
        include_str!("../../examples/programs/collections/numeric-array-results.js"),
    ] {
        verify(source, &["blood", "crystal", "elixir", "kova", "rattle"]);
    }
    let translator = Translator::new();
    for (source, from) in [
        (
            include_str!("../../examples/programs/collections/empty-array-growth.rs"),
            "rust",
        ),
        (
            include_str!("../../examples/programs/library/cpp-stream-extraction.cpp"),
            "cpp",
        ),
    ] {
        let meta = translator.to_meta(source, from).unwrap();
        let code = translator
            .from_meta(&meta, "crystal", Some(from), Mode::default())
            .unwrap();
        assert!(code.contains("[] of Int64"));
        assert!(code.contains(".push("));
        let check = check_equivalence(
            &translator,
            (source, from),
            (Some(&code), "crystal"),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{from}: {:?}", check.differences);
    }
}

#[test]
fn crystal_seeds_decimal_accumulation_with_a_signed_64_bit_integer() {
    let fixture: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/469.json")).unwrap();
    let translator = Translator::new();
    let meta = translator
        .to_meta(fixture["source"].as_str().unwrap(), "javascript")
        .unwrap();
    let code = translator
        .from_meta(&meta, "crystal", Some("javascript"), Mode::default())
        .unwrap();
    assert!(code.contains("number = 0_i64"), "{code}");
    assert!(code.contains("first = decimal(ut_read_line())"), "{code}");
    assert!(same_meaning(
        &meta,
        &translator.to_meta(&code, "crystal").unwrap()
    ));
}

#[test]
fn rejects_crystal_int64_conversions_that_would_truncate_real_values() {
    let translator = Translator::new();
    for source in [
        "items = [Int64.new(1.9)]",
        "x = 1.9\nitems = [1_i64, Int64.new(x)]",
        "items = [1_i64]\nitems[0] = Int64.new(2.5)",
        "items = [1_i64]\nitems.push(Int64.new(2.5))",
        "puts example(1, Int64.new(2.5))",
    ] {
        let error = translator
            .to_meta(&format!("{source}\n"), "crystal")
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Int64.new needs one integer operand"),
            "{source}: {error}"
        );
    }
}

#[test]
fn widens_crystal_sizes_inside_interpolated_array_indices() {
    let source = r#"ends = [4_i64, 6_i64]
counts = [10_i64, 20_i64, 30_i64]
puts "last #{counts[ends.size.to_i64]}"
"#;
    let translator = Translator::new();
    let translate =
        |code: &str| translator.translate(code, "crystal", "javascript", Mode::default());
    assert!(translate(source).unwrap().contains("counts[ends.length]"));
    assert!(translate(&source.replace("to_i64", "to_i32")).is_err());
}

#[test]
fn reads_crystal_integer_conversions_in_array_literals_and_updates() {
    use universal_translator::{Options, check_equivalence};
    let source =
        "const n = 4; const items = [n, n + 1]; items[1] = items[0] + 2; console.log(items[1]);";
    let check = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "crystal"),
        Options::default(),
    )
    .unwrap();
    assert!(check.translation.contains("Int64.new(n)"));
    assert!(check.equivalent, "{:?}", check.differences);
}

#[test]
fn crystal_integer_arrays_have_the_same_width_for_empty_inputs() {
    let source = "function copy(a) { const buffer = new Array(a.length).fill(0); for (let i = 0; i < a.length; i++) { buffer[i] = a[i]; } return buffer.length; } console.log(copy([7, -3])); console.log(copy([]));";
    let translator = Translator::new();
    let meta = translator.to_meta(source, "javascript").unwrap();
    let code = translator
        .from_meta(&meta, "crystal", Some("javascript"), Mode::default())
        .unwrap();
    assert!(code.contains("Array.new(a.size, 0_i64)"), "{code}");
    assert!(code.contains("[7_i64, -3_i64]"), "{code}");
    assert!(code.contains("buffer[i] = Int64.new(a[i])"), "{code}");
    assert!(code.contains("[] of Int64"), "{code}");
    assert!(same_meaning(
        &meta,
        &translator.to_meta(&code, "crystal").unwrap()
    ));
}

#[test]
fn copies_named_and_indexed_text_stored_into_a_list() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = r#"const words = ["", ""]; const word = "elm"; words[0] = word; words[1] = words[0]; console.log(word); console.log(words[1]);"#;
    for to in ["blood", "kova"] {
        let check = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
        assert!(check.translation.contains("words[0] = word.clone()"));
        assert!(check.translation.contains("words[1] = words[0].clone()"));
    }
}

#[test]
fn copies_borrowed_text_array_elements_only_when_retained() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = r#"function first(words) { const second = words[1]; console.log(second); return words[0]; } console.log(first(["hi", "there"]));"#;
    let mutation = r#"function replace(words) { words[0] = "changed"; return words[0]; } console.log(replace(["old"]));"#;
    for to in ["blood", "crystal", "elixir", "kova", "rattle"] {
        let check = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
        if matches!(to, "blood" | "kova") {
            assert!(check.translation.contains("words[0].clone()"));
            assert!(check.translation.contains("words[1].clone()"));
        }
        assert!(
            translator
                .translate(mutation, "javascript", to, Mode::default())
                .is_err(),
            "{to}"
        );
    }
}

#[test]
fn uses_mutable_locals_for_fresh_array_arguments_only() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "function change(a) { a[0] = a[1]; return a[0]; } console.log(change([1, 2])); console.log(change(new Array(2).fill(3)));";
    let shared = format!(
        "{source} const values = [4, 5]; console.log(change(values)); console.log(values[0]);"
    );
    let collision = "function change(a, initialA) { a[0] = initialA; return a[0]; } console.log(change([1], 2));";
    for to in ["blood", "elixir", "kova", "rattle"] {
        let check = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(check.translation.contains(" = initial_a"), "{to}");
        assert!(check.equivalent, "{to}: {:?}", check.differences);
        for input in [shared.as_str(), collision] {
            let error = translator
                .translate(input, "javascript", to, Mode::default())
                .unwrap_err();
            assert!(
                error.to_string().contains("mutated-array-parameter"),
                "{error}"
            );
        }
    }
}

#[test]
fn transfers_a_fresh_input_through_replacements_without_other_readers() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = "function update(items, n) { items[0] = items[0] + n; return items; } function compute(data) { let values = data; values = update(values, 2); values = update(values, 3); return values[0]; } console.log(compute([1]));";
    let live = source.replace("return values[0]", "return data[0]");
    let saved = source
        .replace(
            "let values = data;",
            "let values = data; const previous = values;",
        )
        .replace("return values[0]", "return previous[0]");
    let shared = source.replace(
        "console.log(compute([1]));",
        "const shared = [1]; console.log(compute(shared)); console.log(shared[0]);",
    );
    for to in ["blood", "elixir", "kova", "rattle"] {
        let check = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(check.translation.contains(" = initial_items"), "{to}");
        assert!(check.equivalent, "{to}: {:?}", check.differences);
        for input in [&live, &saved, &shared] {
            let error = translator
                .translate(input, "javascript", to, Mode::default())
                .unwrap_err();
            assert!(
                error.to_string().contains("mutated-array-parameter"),
                "{error}"
            );
        }
    }
}

#[test]
fn retains_the_elixir_input_when_a_separate_local_is_updated() {
    let source = "defmodule Main do
  def change(initial_a) do
    a = initial_a
    a = List.replace_at(a, 0, 2)
    Enum.fetch!(initial_a, 0) + Enum.fetch!(a, 0)
  end
  def main() do
    IO.puts(change([1]))
  end
end
Main.main()
";
    let meta = Translator::new().to_meta(source, "elixir").unwrap();
    let function = meta.nodes("functions")[0];
    assert_eq!(
        function.nodes("parameters")[0].str("name"),
        Some("initial-a")
    );
    assert_eq!(
        function.node("body").unwrap().nodes("statements")[0].str("name"),
        Some("a")
    );
}

#[test]
fn typed_empty_arrays_and_read_only_parameters() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/collections/empty-array-growth.rs");
    let mutation = "function change(a) { a[0] = 1; return a[0]; } const values = [0]; console.log(change(values));";
    for (id, declaration, append) in [
        ("blood", "let values: Vec<i64> = []", "values.push(3)"),
        (
            "elixir",
            "values = []",
            "values = List.insert_at(values, -1, 3)",
        ),
        ("kova", "var values = List<i64>.new()", "values->push(3)"),
        (
            "rattle",
            "let mut values: Vec<i64> = vec![]",
            "values.push(3)",
        ),
    ] {
        let code = translator
            .translate(source, "rust", id, Mode::default())
            .unwrap();
        assert!(code.contains(declaration));
        assert!(code.contains(append));
        let check = check_equivalence(
            &translator,
            (source, "rust"),
            (Some(&code), id),
            Options::default(),
        )
        .unwrap();
        assert!(check.equivalent, "{id}: {:?}", check.differences);
        let incompatible = translator
            .translate(
                "const a = [1]; a.push(1.5);",
                "javascript",
                id,
                Mode::default(),
            )
            .unwrap_err();
        assert!(
            incompatible
                .to_string()
                .contains("incompatible-array-growth")
        );
        let error = translator
            .translate(mutation, "javascript", id, Mode::default())
            .unwrap_err();
        assert!(error.to_string().contains("mutated-array-parameter"));
    }
}

#[test]
fn elixir_loop_carries_appended_list_and_distinguishes_insertions() {
    let translator = Translator::new();
    let source = "const nums = [1]; for(let i = 0; i < 3; i += 1) { nums.push(i); } console.log(nums.length);";
    let meta = translator.to_meta(source, "javascript").unwrap();
    let code = translator
        .from_meta(&meta, "elixir", Some("javascript"), Mode::default())
        .unwrap();
    assert!(code.contains("reduce: {nums}"));
    assert!(code.contains("nums = List.insert_at(nums, -1, i)"));
    assert!(same_meaning(
        &meta,
        &translator.to_meta(&code, "elixir").unwrap()
    ));
    for replacement in ["nums, 0, i", "nums, -1.0, i", "nums, i"] {
        let changed = code.replace("nums, -1, i", replacement);
        assert!(!same_meaning(
            &meta,
            &translator.to_meta(&changed, "elixir").unwrap()
        ));
    }
}

#[test]
fn elixir_byte_operations_round_trip_c_and_cpp_streams() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    for (source, from) in [
        (
            include_str!("../../examples/programs/library/c-stdio-stream.c"),
            "c",
        ),
        (
            include_str!("../../examples/programs/library/cpp-stream-extraction.cpp"),
            "cpp",
        ),
    ] {
        let report = check_equivalence(
            &translator,
            (source, from),
            (None, "elixir"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{from}: {:?}", report.differences);
        let code = report.translation;
        assert!(code.contains("IO.binread(:stdio, 1)"));
        assert!(code.contains("IO.binwrite(:stdio, <<value>>)"));
        for changed in [
            code.replace(":eof -> -1", ":eof -> 0"),
            code.replace("IO.binwrite", "IO.write"),
        ] {
            assert!(translator.to_meta(&changed, "elixir").is_err());
        }
    }
}

#[test]
fn binary_streams_and_guarded_c_arguments_preserve_exit_and_eof() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    for (source, blood, kova) in [
        (
            include_str!("../../examples/programs/library/c-command-line.c"),
            "std.sys.Process.exit(7)",
            "return 7",
        ),
        (
            include_str!("../../examples/programs/library/c-stdio-stream.c"),
            "byte != -1",
            "byte != -1",
        ),
    ] {
        for (id, marker) in [("blood", blood), ("kova", kova)] {
            let code = translator
                .translate(source, "c", id, Mode::default())
                .unwrap();
            let check = |translation: &str| {
                check_equivalence(
                    &translator,
                    (source, "c"),
                    (Some(translation), id),
                    Options::default(),
                )
                .unwrap()
                .equivalent
            };
            assert!(code.contains(marker), "{id}: {code}");
            assert!(check(&code));
            assert!(!check(
                &code.replace(marker, &marker.replace('7', "8").replace("-1", "8"))
            ));
        }
    }
}

#[test]
fn crystal_and_elixir_keep_true_floor_and_truncating_division_distinct() {
    let translator = Translator::new();
    for (from, source, crystal, elixir) in [
        (
            "javascript",
            "const first = -7; console.log(first / 2); console.log(Math.trunc(first / 2)); console.log(first % 2);",
            &["puts first / 2", "quotient = first // second"][..],
            &["first / 2", "div(first, 2)", "rem(first, 2)"][..],
        ),
        (
            "python",
            "first = -7\nprint(first // 2)\nprint(first % 2)\n",
            &["puts first // 2", "puts first % 2"][..],
            &["div(first, second)"][..],
        ),
    ] {
        let meta = translator.to_meta(source, from).unwrap();
        for (id, snippets) in [("crystal", crystal), ("elixir", elixir)] {
            let code = translator
                .from_meta(&meta, id, Some(from), Mode::default())
                .unwrap();
            for &snippet in snippets {
                assert!(code.contains(snippet), "{id}: {code}");
            }
            let back = translator.to_meta(&code, id).unwrap();
            assert!(same_meaning(&meta, &back), "{id}: {code}");
        }
    }
}

#[test]
fn bash_and_perl_distinguish_boolean_operands_from_integer_bits() {
    verify(
        "const base = true; console.log(base === false); console.log(base !== false); console.log(base && false); console.log(base || false); console.log(true === base); console.log(1 + 0);",
        &["bash", "perl"],
    );
}

#[test]
fn blood_keeps_integer_type_under_real_conversion() {
    let t = Translator::new();
    let meta = t
        .to_meta("const base = 7; console.log(base + 2.5);", "javascript")
        .unwrap();
    let code = t
        .from_meta(&meta, "blood", Some("javascript"), Mode::default())
        .unwrap();
    let back = t.to_meta(&code, "blood").unwrap();
    let statements = back.node("main").unwrap().nodes("statements");
    let value = statements.last().unwrap().node("value").unwrap();
    assert_eq!(value.node("left").unwrap().str("type"), Some("integer"));
}

#[test]
fn signed_real_remainders_are_distinct_from_floor_modulo() {
    let source = "const base = -7.5; console.log(base % 2); console.log(7 % -2.5); console.log(base % -2.25); console.log(7.5 % 2.25);";
    verify(
        source,
        &[
            "python", "python@2", "lua", "lua@5.1", "ruby", "crystal", "elixir", "perl", "r",
        ],
    );
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    let python = t
        .from_meta(&meta, "python", Some("javascript"), Mode::default())
        .unwrap();
    let changed = python.replace("math.fmod(first, second)", "first % second");
    if let Ok(back) = t.to_meta(&changed, "python") {
        assert!(!same_meaning(&meta, &back));
    }
}

#[test]
fn crystal_and_elixir_filesystem_and_character_helpers_require_exact_bodies() {
    let source = r#"import { readCharacter, appendFile, isFile, isDirectory, isSymlink, listDirectory, realPath, fileSize, makeDirectory, removeDirectory, removeFile, renamePath, tryTruncateFile } from './common-library.mjs';
makeDirectory("docs");
appendFile("a", readCharacter());
const names = listDirectory("docs");
if (isDirectory("docs") && isFile("a") && !isSymlink("a")) {
  const target = realPath("a");
  if (tryTruncateFile("a", fileSize("a") - 1)) {
    renamePath("a", "b");
    removeFile("b");
  }
}
removeDirectory("docs");
"#;
    let t = Translator::new();
    let meta = t.to_meta(source, "javascript").unwrap();
    for (target, read) in [
        ("crystal", "STDIN.read_char.to_s"),
        ("elixir", "IO.read(:stdio, 1)"),
    ] {
        let code = t
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap();
        let back = t.to_meta(&code, target).unwrap();
        assert!(same_meaning(&meta, &back), "{target}");
        let changed = code.replace(read, r#""constant""#);
        assert_ne!(code, changed);
        if let Ok(back) = t.to_meta(&changed, target) {
            assert!(!same_meaning(&meta, &back));
        }
    }
}

#[test]
fn rocq_text_list_allocation_and_update_require_the_loaded_runtime() {
    let t = Translator::new();
    let source =
        r#"let words = new Array(3).fill("old"); words[1] = "new"; console.log(words[1]);"#;
    let code = t
        .translate(source, "javascript", "rocq", Mode::default())
        .unwrap();
    assert!(code.contains(r#"HostIO.text_filled 3 "old""#));
    assert!(code.contains(r#"HostIO.text_with_item words 1 "new""#));
    assert!(code.contains("HostIO.text_item words 1"));
    let model = t.to_meta(source, "javascript").unwrap();
    let readback = t.to_meta(&code, "rocq").unwrap();
    assert!(same_meaning(&model, &readback));
    for invalid in [
        code.replace("Load common_library_io.", ""),
        code.replace(r#"3 "old""#, "3"),
        code.replace(r#"3 "old""#, r#"ut_struct_zero 3 "old""#),
        code.replace(r#"1 "new""#, "1"),
        code.replace(r#"1 "new""#, r#"1 "new" tt"#),
    ] {
        assert!(t.to_meta(&invalid, "rocq").is_err());
    }
    let changed = t.to_meta(&code.replace("new", "changed"), "rocq").unwrap();
    assert!(!same_meaning(&model, &changed));
}

#[test]
fn round_trips_an_interpolated_elixir_path_inside_a_file_operation() {
    let translator = Translator::new();
    let source = r#"import { fileSize } from './common-library.mjs';
const root = "dir/";
console.log(fileSize(root + "input.txt"));
"#;
    let elixir = translator
        .translate(source, "javascript", "elixir", Mode::default())
        .unwrap();
    assert!(
        elixir.contains("ut_file_size(\"#{root}input.txt\")"),
        "{elixir}"
    );
    let js = translator
        .translate(&elixir, "elixir", "javascript", Mode::default())
        .unwrap();
    assert!(js.contains("fileSize(`${root}input.txt`)"), "{js}");
}

#[test]
fn rattle_borrows_resolved_paths_and_preserves_directory_loop_bounds() {
    let translator = Translator::new();
    for (source, spelling) in [
        (
            r#"import { realPath, writeFile, appendFile } from './common-library.mjs';
const path = realPath("book");
writeFile(path, "first");
appendFile(path, "second");
"#,
            "ut_write_file(&path, \"first\");",
        ),
        (
            r#"import { listDirectory } from './common-library.mjs';
const names = listDirectory(".");
for (let i = 0; i < names.length; i++) {
  console.log(names.length);
}
"#,
            "for i in 0..names.len() as i64",
        ),
    ] {
        let rattle = translator
            .translate(source, "javascript", "rattle", Mode::default())
            .unwrap();
        assert!(rattle.contains(spelling), "{rattle}");
        verify(source, &["rattle"]);
    }
}

#[test]
fn line_only_comments_in_scalar_dialects() {
    let t = Translator::new();
    let source = "/* first\nsecond */\nconsole.log(\"kept\");\n";
    for id in ["blood", "kova"] {
        let code = t
            .translate(source, "javascript", id, Mode::default())
            .unwrap();
        assert!(!code.contains("/*"), "{code}");
        assert!(
            code.contains("// first") && code.contains("// second"),
            "{code}"
        );
        assert!(
            t.translate(&code, id, "javascript", Mode::default())
                .unwrap()
                .contains("kept")
        );
    }
}

#[test]
fn scalar_dialects_retain_text_list_elements() {
    let t = Translator::new();
    for source in [
        "const words = [\"a\", \"b\"];\nconsole.log(words[1]);\n",
        "const words = new Array(3).fill(\"abc\");\nconsole.log(words[1]);\n",
    ] {
        let expected = t.to_meta(source, "javascript").unwrap();
        for (id, ty) in [("blood", "Vec<str>"), ("kova", "List<String>")] {
            let code = t
                .translate(source, "javascript", id, Mode::default())
                .unwrap();
            assert!(code.contains(ty), "{code}");
            assert!(
                same_meaning(&expected, &t.to_meta(&code, id).unwrap()),
                "{code}"
            );
        }
    }
}

#[test]
fn text_push_copies_borrowed_values_and_preserves_the_source() {
    use universal_translator::{Options, check_equivalence};
    let t = Translator::new();
    for id in ["blood", "kova", "rattle", "elixir"] {
        for initial in [r#"["oak"]"#, "[]"] {
            let source = format!(
                r#"const items = {initial}; const word = "elm"; items.push(word); items.push(items[0]); console.log(word); console.log(items[1]);"#
            );
            let code = t
                .translate(&source, "javascript", id, Mode::default())
                .unwrap();
            let check = check_equivalence(
                &t,
                (&source, "javascript"),
                (Some(&code), id),
                Options::default(),
            )
            .unwrap();
            assert!(check.equivalent, "{id}: {:?}", check.differences);
            if matches!(id, "blood" | "kova") {
                assert!(code.contains("push(word.clone())"), "{code}");
                assert!(code.contains("push(items[0].clone())"), "{code}");
            }
        }
        for mixed in [
            r#"const a = [1]; a.push("two");"#,
            r#"const a = ["one"]; a.push(2);"#,
        ] {
            let error = t
                .translate(mixed, "javascript", id, Mode::default())
                .unwrap_err();
            assert!(
                error.to_string().contains("incompatible-array-growth"),
                "{error}"
            );
        }
    }
}
