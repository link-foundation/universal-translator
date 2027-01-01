use universal_translator::natural::natural_language_ids;
use universal_translator::translator::machine_target_ids;
use universal_translator::{Options, TextLayout, Translator};

fn options() -> Options {
    Options {
        layout: TextLayout::Target,
        ..Options::default()
    }
}

#[test]
fn partial_fragments_and_untranslated_notes_keep_their_original_lines() {
    let source = "const first = 5;\nconsole.log(first + 2);\nconst broken = ;\nconst second = 9;\nconsole.log(second * 3);\n";
    let translator = Translator::new();
    for target in ["python", "bash", "english", "russian"] {
        let result = translator
            .translate_partial(source, "javascript", target, options(), false)
            .unwrap();
        assert!(!result.complete, "{target}");
        let lines: Vec<_> = result.text.lines().collect();
        for (line, statement) in [
            (1, "console.log(first + 2);"),
            (4, "console.log(second * 3);"),
        ] {
            let expected = translator
                .translate_fragment(statement, "javascript", target, Options::default())
                .unwrap();
            let mapped: Vec<_> = result
                .line_map
                .iter()
                .filter(|(from, _)| *from == line)
                .map(|(_, to)| lines[*to].trim())
                .collect();
            assert_eq!(mapped, [expected.trim()], "{target}: {line}");
        }
        assert!(
            result
                .line_map
                .iter()
                .any(|(from, to)| *from == 2 && lines[*to].contains("const broken = ;")),
            "{target}"
        );
    }
}

#[test]
fn split_prose_retains_its_source_region() {
    let translator = Translator::new()
        .with_comment_translator(|_, _, _| Ok("Первая строка.\nВторая строка.\n".to_owned()));
    let result = translator
        .translate_partial(
            "Fly to the moon.\n",
            "english",
            "russian",
            Options::default(),
            false,
        )
        .unwrap();
    assert!(result.complete);
    assert_eq!(result.prose, [(1, 1)]);
    assert_eq!(result.line_map, [(0, 0), (0, 1)]);
}

#[test]
fn independent_statements_map_to_their_full_expansion_in_every_machine_target() {
    let source = "const value = 5;\nconsole.log(value + 2);\n";
    let translator = Translator::new();
    for target in machine_target_ids() {
        let result = translator
            .translate_partial(source, "javascript", target, options(), false)
            .unwrap();
        assert!(result.complete, "{target}");
        let mapped = |source| {
            result
                .line_map
                .iter()
                .copied()
                .filter_map(|(from, to)| (from == source).then_some(to))
                .collect::<Vec<_>>()
        };
        let declaration = mapped(0);
        let print = mapped(1);
        // LLVM folds the literal into its store instruction.
        assert!(
            declaration.len() >= if target == "llvm" { 1 } else { 2 },
            "{target}: {declaration:?}"
        );
        assert!(print.len() >= 3, "{target}: {print:?}");
        assert!(
            !declaration.iter().any(|line| print.contains(line)),
            "{target}"
        );
        let lines = result.text.lines().collect::<Vec<_>>();
        assert!(
            declaration
                .iter()
                .chain(&print)
                .all(|line| !lines[*line].trim().is_empty()),
            "{target}"
        );
        assert_eq!(
            result.text,
            translator
                .translate_with(source, "javascript", target, options())
                .unwrap(),
            "{target}"
        );
        let restored = translator
            .translate_partial(&result.text, target, "python", options(), false)
            .unwrap();
        assert!(restored.complete, "{target}");
        assert_eq!(restored.text, "value = 5\nprint(value + 2)\n", "{target}");
        for (statement, instruction) in &result.line_map {
            assert!(
                restored.line_map.contains(&(*instruction, *statement)),
                "{target}: missing {instruction} → {statement}: {:?}",
                restored.line_map
            );
        }
    }
}

#[test]
fn nested_array_instructions_stay_with_their_literal_when_a_stack_slot_is_reused() {
    let source = "const a = [[11, 12], [21, 22]];\nconst b = [31, 32];\n";
    let translator = Translator::new();
    let machine = translator
        .translate_partial(source, "javascript", "arm64", options(), false)
        .unwrap();
    assert!(machine.complete);
    let mut expected = machine
        .line_map
        .iter()
        .map(|&(statement, instruction)| (instruction, statement))
        .collect::<Vec<_>>();
    let restored = translator
        .translate_partial(&machine.text, "arm64", "javascript", options(), false)
        .unwrap();
    assert!(restored.complete);
    assert_eq!(restored.text, source);
    // Hoisted stack declarations precede either initializer. Order the
    // transposed pairs by source line, just like the reverse mapping.
    assert_eq!(restored.line_map[..2], [(9, 0), (10, 1)]);
    expected.sort_unstable();
    assert_eq!(restored.line_map, expected);
}

#[test]
fn machine_arrays_conditions_loops_and_interpolated_calls_keep_their_owners() {
    let source = include_str!("../../examples/translation/machine-mapping.js");
    let translator = Translator::new();
    let direct = translator
        .translate_partial(source, "javascript", "python", options(), false)
        .unwrap();
    let direct_lines = direct.text.lines().collect::<Vec<_>>();
    for target in machine_target_ids() {
        let machine = translator
            .translate_partial(source, "javascript", target, options(), false)
            .unwrap();
        let restored = translator
            .translate_partial(&machine.text, target, "python", options(), false)
            .unwrap();
        assert!(machine.complete && restored.complete, "{target}");
        let content = |text: &str| {
            text.lines()
                .filter(|line| !line.trim().is_empty())
                .collect::<Vec<_>>()
                .join("\n")
        };
        assert_eq!(content(&restored.text), content(&direct.text), "{target}");
        let restored_lines = restored.text.lines().collect::<Vec<_>>();
        for (from, instruction) in &machine.line_map {
            let expected = direct
                .line_map
                .iter()
                .filter_map(|(line, mapped)| (line == from).then_some(direct_lines[*mapped].trim()))
                .collect::<Vec<_>>();
            assert!(
                restored
                    .line_map
                    .iter()
                    .any(|(line, mapped)| line == instruction
                        && expected.contains(&restored_lines[*mapped].trim())),
                "{target}: missing {instruction} → {from}: {:?}",
                restored.line_map
            );
        }
    }
}

#[test]
fn the_complete_fibonacci_interpolation_maps_to_call_and_echo() {
    let source = include_str!("../../examples/translation/mapping.java");
    let translator = Translator::new();
    let bash = translator
        .translate_partial(source, "java", "bash", options(), true)
        .unwrap();
    let print = source
        .lines()
        .position(|line| line.contains("System.out.println"))
        .unwrap();
    let call = bash
        .text
        .lines()
        .position(|line| line.trim() == "fibonacci \"$index\"")
        .unwrap();
    let echo = bash
        .text
        .lines()
        .position(|line| line.contains("echo \"fibonacci($index) = $REPLY\""))
        .unwrap();
    assert_eq!(
        bash.line_map
            .iter()
            .copied()
            .filter(|(line, _)| *line == print)
            .collect::<Vec<_>>(),
        vec![(print, call), (print, echo)]
    );
    let restored = translator
        .translate_partial(&bash.text, "bash", "java", options(), true)
        .unwrap();
    let target = restored
        .text
        .lines()
        .position(|line| line.contains("System.out.println"))
        .unwrap();
    assert_eq!(
        restored
            .line_map
            .iter()
            .copied()
            .filter(|(line, _)| *line == call || *line == echo)
            .collect::<Vec<_>>(),
        vec![(call, target), (echo, target)]
    );
}

#[test]
fn java_print_maps_to_both_bash_command_and_echo_and_back() {
    let java = "class Main {\n    static int fib(int n) {\n        return n;\n    }\n    public static void main(String[] args) {\n        System.out.println(fib(5));\n    }\n}\n";
    let translator = Translator::new();
    let bash = translator
        .translate_partial(java, "java", "bash", options(), true)
        .unwrap();
    let call = bash.text.lines().position(|line| line == "fib 5").unwrap();
    let echo = bash
        .text
        .lines()
        .position(|line| line.starts_with("echo "))
        .unwrap();
    assert_eq!(
        bash.line_map
            .iter()
            .copied()
            .filter(|(source, _)| *source == 5)
            .collect::<Vec<_>>(),
        vec![(5, call), (5, echo)]
    );
    let java = translator
        .translate_partial(&bash.text, "bash", "java", options(), true)
        .unwrap();
    let print = java
        .text
        .lines()
        .position(|line| line.contains("System.out.println"))
        .unwrap();
    assert_eq!(
        java.line_map
            .iter()
            .copied()
            .filter(|(source, _)| *source == call || *source == echo)
            .collect::<Vec<_>>(),
        vec![(call, print), (echo, print)]
    );
}

#[test]
fn every_controlled_natural_language_maps_statements_in_both_directions() {
    let source = "const x = 1;\nconsole.log(x + 2);\n";
    let translator = Translator::new();
    for id in natural_language_ids() {
        let natural = translator
            .translate_partial(source, "javascript", id, options(), true)
            .unwrap();
        assert!(natural.complete, "{id}");
        assert_eq!(natural.line_map, vec![(0, 0), (1, 1)], "to {id}");
        let python = translator
            .translate_partial(&natural.text, id, "python", options(), true)
            .unwrap();
        assert_eq!(python.text, "x = 1\nprint(x + 2)\n", "from {id}");
        assert_eq!(python.line_map, vec![(0, 0), (1, 1)], "from {id}");
    }
}

#[test]
fn source_lines_survive_fragment_wrappers_and_split_statements() {
    let translator = Translator::new();
    let python = translator
        .translate_partial(
            "\n\nconst x = 1; console.log(x);\n",
            "javascript",
            "python",
            options(),
            true,
        )
        .unwrap();
    assert_eq!(python.text, "x = 1\nprint(x)\n");
    assert_eq!(python.line_map, vec![(2, 0), (2, 1)]);
    let russian = translator
        .translate_partial("return 1;\n", "c", "russian", options(), true)
        .unwrap();
    assert!(russian.complete);
    assert_eq!(russian.line_map, vec![(0, 0)]);
}

#[test]
fn repeated_sql_recovery_comments_keep_their_original_byte_ranges() {
    let source = "console.log(17);\r\nconst broken = ;\r\n".repeat(2);
    let result = Translator::new()
        .translate_partial(&source, "javascript", "sql", options(), false)
        .unwrap();
    assert!(!result.complete);
    assert_eq!(result.line_map, [(0, 0), (1, 1), (2, 2), (3, 3)]);
    let notes = result
        .region_map
        .iter()
        .filter(|pair| result.text[pair.target.start..pair.target.end].contains("const broken = ;"))
        .map(|pair| pair.source)
        .collect::<Vec<_>>();
    assert_eq!(
        notes.iter().map(|range| range.start).collect::<Vec<_>>(),
        [18, 54]
    );
    for range in notes {
        assert_eq!(&source[range.start..range.end], "const broken = ;");
    }
}

#[test]
fn equal_arguments_chained_operands_and_interpolated_fields_stay_distinct_in_every_registered_profile()
 {
    fn references(text: &str) -> Vec<universal_translator::ByteRange> {
        text.match_indices("alpha")
            .skip(1)
            .map(|(start, name)| universal_translator::ByteRange {
                start,
                end: start + name.len(),
            })
            .collect()
    }
    let translator = Translator::new();
    let source = "function delta(a, b) { return a - b; }\nconst alpha = 17;\nconsole.log(delta(alpha, alpha));\nconsole.log(alpha - alpha + alpha - alpha);\nconsole.log(`a=${alpha}, b=${alpha}, diff=${alpha - alpha}`);\n";
    let mut profiles = Vec::new();
    for language in universal_translator::translator::languages() {
        profiles.push(language.id.to_owned());
        for version in language.versions {
            profiles.push(format!("{}@{}", language.id, version.version));
        }
    }
    profiles.extend(natural_language_ids().into_iter().map(str::to_owned));
    for language in profiles.iter().map(String::as_str) {
        let forward = translator
            .translate_partial(source, "javascript", language, options(), false)
            .unwrap();
        let back = translator
            .translate_partial(&forward.text, language, "javascript", options(), false)
            .unwrap();
        let actual = references(&back.text);
        assert_eq!(actual.len(), 10, "{language}");
        for (index, occurrence) in references(source).into_iter().enumerate() {
            let expanded = forward
                .region_map
                .iter()
                .filter(|pair| pair.source == occurrence)
                .map(|pair| pair.target)
                .collect::<Vec<_>>();
            let matches = back
                .region_map
                .iter()
                .filter(|pair| actual.contains(&pair.target) && expanded.contains(&pair.source))
                .map(|pair| pair.target)
                .collect::<Vec<_>>();
            assert!(
                !matches.is_empty() && matches.iter().all(|&span| span == actual[index]),
                "{language}: {matches:?}"
            );
        }
    }
}

#[test]
fn indented_natural_expressions_after_unicode_and_crlf_use_byte_offsets() {
    let source = "Если истина, сделать это:\r\n  Написать «😀猫» и закончить строку.\r\n  Написать 19 плюс 19 и закончить строку.\r\n";
    let result = Translator::new()
        .translate_partial(source, "russian", "javascript", options(), false)
        .unwrap();
    let targets = result
        .text
        .match_indices("19")
        .map(|(start, _)| start)
        .collect::<Vec<_>>();
    assert_eq!(targets.len(), 2);
    for (index, (start, _)) in source.match_indices("19").enumerate() {
        let pairs = result
            .region_map
            .iter()
            .filter(|pair| pair.source.start == start && pair.source.end == start + 2)
            .map(|pair| (pair.target.start, pair.target.end))
            .collect::<Vec<_>>();
        assert_eq!(pairs, [(targets[index], targets[index] + 2)]);
    }
}

#[test]
fn keeps_generated_integer_helpers_out_of_lexical_fallback_mappings() {
    let translator = Translator::new();
    let partial = "console.log(17);\r\nconst broken = ;\r\nconsole.log(17);\r\n";
    let authored = "function ut_integer_text(value) {\n  return value;\n}\nconsole.log(ut_integer_text(17));\n";
    for target in ["r", "lua@5.1"] {
        let result = translator
            .translate_partial(partial, "javascript", target, options(), false)
            .unwrap();
        assert!(!result.complete);
        assert_eq!(result.line_map, [(0, 6), (1, 7), (2, 8)], "{target}");
        let normal = translator
            .translate_partial(authored, "javascript", target, Options::default(), false)
            .unwrap();
        assert!(normal.complete);
        assert!(
            normal
                .text
                .lines()
                .next()
                .unwrap()
                .contains("ut_integer_text2")
        );
        assert!(normal.line_map.iter().all(|&(_, row)| row >= 6), "{target}");
        assert!(normal.line_map.contains(&(0, 6)));
        assert!(normal.line_map.contains(&(1, 7)));
    }
}
