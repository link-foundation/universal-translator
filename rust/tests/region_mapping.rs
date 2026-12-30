use std::sync::{Arc, Mutex};
use universal_translator::natural::natural_language_ids;
use universal_translator::translator::{language_ids, machine_target_ids};
use universal_translator::{Options, TextLayout, TranslationRegion, Translator};

#[test]
fn mapping_rereads_do_not_enter_the_public_trace() {
    let stages = Arc::new(Mutex::new(Vec::new()));
    let reported = Arc::clone(&stages);
    let reader = Translator::new().with_trace(move |stage, _| {
        reported.lock().unwrap().push(stage.to_owned());
    });
    let result = reader
        .translate_partial("print(1)\n", "python", "ruby", Options::default(), false)
        .unwrap();
    assert!(!result.region_map.is_empty());
    assert_eq!(
        *stages.lock().unwrap(),
        ["parsed", "understood", "typed", "transformed", "adapted"]
    );
    stages.lock().unwrap().clear();
    reader.to_meta("print(2)\n", "python").unwrap();
    assert_eq!(*stages.lock().unwrap(), ["parsed", "understood", "typed"]);
}

fn spelling(text: &str, range: universal_translator::ByteRange) -> &str {
    &text[range.start..range.end]
}

fn translate(source: &str, from: &str) -> universal_translator::PartialTranslation {
    Translator::new()
        .translate_partial(
            source,
            from,
            "python",
            Options {
                layout: TextLayout::Target,
                ..Options::default()
            },
            true,
        )
        .unwrap()
}

fn matching<'a>(
    pairs: &'a [TranslationRegion],
    source: &str,
    text: &str,
) -> Vec<&'a TranslationRegion> {
    pairs
        .iter()
        .filter(|pair| spelling(source, pair.source) == text)
        .collect()
}

#[test]
fn separates_statements_and_repeated_names_on_the_same_line() {
    let source = "const first = 1; console.log(first); const second = 2; console.log(second);";
    let result = translate(source, "javascript");
    assert!(result.complete);
    for name in ["first", "second"] {
        let uses = matching(&result.region_map, source, name);
        assert_eq!(uses.len(), 1);
        assert_eq!(spelling(&result.text, uses[0].target), name);
        assert_eq!(
            uses[0].source.start,
            source.find(&format!("({name})")).unwrap() + 1
        );
        assert_eq!(
            uses[0].target.start,
            result.text.find(&format!("({name})")).unwrap() + 1
        );
    }
    let declarations: Vec<_> = result
        .region_map
        .iter()
        .filter(|pair| spelling(source, pair.source).starts_with("const "))
        .map(|pair| spelling(&result.text, pair.target))
        .collect();
    assert_eq!(declarations, ["first = 1", "second = 2"]);
}

#[test]
fn maps_each_declarator_separately_when_the_keyword_is_shared() {
    let source = "const first = 1, second = 2;";
    let result = translate(source, "javascript");
    assert!(result.complete);
    for text in ["first = 1", "second = 2"] {
        let pairs = matching(&result.region_map, source, text);
        assert_eq!(pairs.len(), 1);
        assert_eq!(spelling(&result.text, pairs[0].target), text);
    }
}

#[test]
fn preserves_utf8_ranges_indentation_and_crlf_in_wrapped_fragments() {
    let source = "\r\n\treturn \"Привет 🌍\";\r\n";
    let result = translate(source, "c");
    let text = matching(&result.region_map, source, "\"Привет 🌍\"");
    assert_eq!(text.len(), 1);
    assert_eq!(spelling(&result.text, text[0].target), "\"Привет 🌍\"");
    assert_eq!(
        (text[0].source.start, text[0].source.end),
        (10, source.len() - 3)
    );
}

#[test]
fn excludes_nested_same_line_statements_from_the_parent_condition_region() {
    let source = "if (true) { console.log(1); console.log(2); }";
    let result = translate(source, "javascript");
    let headers: Vec<_> = result
        .region_map
        .iter()
        .filter(|pair| spelling(source, pair.source).starts_with("if "))
        .collect();
    assert!(!headers.is_empty());
    assert!(
        headers
            .iter()
            .all(|pair| !spelling(source, pair.source).contains("console"))
    );
    for value in ["1", "2"] {
        assert!(
            matching(&result.region_map, source, value)
                .iter()
                .any(|pair| spelling(&result.text, pair.target) == value)
        );
    }
}

#[test]
fn keeps_regions_through_bash_call_lowering_and_its_inverse() {
    let translator = Translator::new();
    let source = "function fib(n) { return n; }\nconsole.log(fib(5));\n";
    let result = translator
        .translate_partial(
            source,
            "javascript",
            "bash",
            Options {
                layout: TextLayout::Target,
                ..Options::default()
            },
            true,
        )
        .unwrap();
    let prints = matching(&result.region_map, source, "console.log(fib(5));");
    assert!(
        prints
            .iter()
            .any(|pair| spelling(&result.text, pair.target).contains("fib 5"))
    );
    assert!(
        prints
            .iter()
            .any(|pair| spelling(&result.text, pair.target).contains("echo \"$REPLY\""))
    );
    let inverse = translator
        .translate_partial(
            &result.text,
            "bash",
            "javascript",
            Options {
                layout: TextLayout::Target,
                ..Options::default()
            },
            true,
        )
        .unwrap();
    for command in ["fib 5", "echo \"$REPLY\""] {
        let at = result.text.find(command).unwrap();
        assert!(inverse.region_map.iter().any(|pair| pair.source.start <= at
            && pair.source.end > at
            && spelling(&inverse.text, pair.target).contains("console.log")));
    }
}

#[test]
fn supplies_valid_regions_for_all_reader_and_writer_families() {
    let translator = Translator::new();
    let source = "const value = 5;\nconsole.log(value + 2);\n";
    let options = Options {
        layout: TextLayout::Target,
        ..Options::default()
    };
    for language in language_ids()
        .into_iter()
        .chain(machine_target_ids())
        .chain(natural_language_ids())
    {
        let forward = translator
            .translate_partial(source, "javascript", language, options, false)
            .unwrap();
        let inverse = translator
            .translate_partial(&forward.text, language, "python", options, false)
            .unwrap();
        for (before, result) in [(source, &forward), (&forward.text, &inverse)] {
            assert!(result.complete, "{language}");
            assert!(!result.region_map.is_empty(), "{language}");
            for pair in &result.region_map {
                assert!(
                    !spelling(before, pair.source).trim().is_empty(),
                    "{language}"
                );
                assert!(
                    !spelling(&result.text, pair.target).trim().is_empty(),
                    "{language}"
                );
            }
        }
    }
}

#[test]
fn keeps_equal_operands_separate_when_sql_inlines_a_literal_elsewhere() {
    let source = "function delta(a, b) {\n    return a - b + 17;\n}\n\
                  const alpha = 17;\nconst beta = 23;\n\
                  console.log(delta(alpha, beta));\nconsole.log(delta(beta, alpha));\n\
                  console.log(17 - 17);\nconsole.log(17 - 17); console.log(17 - 17);\n";
    let result = Translator::new()
        .translate_partial(
            source,
            "javascript",
            "sql",
            Options {
                layout: TextLayout::Target,
                ..Options::default()
            },
            false,
        )
        .unwrap();
    assert!(result.complete);
    let inputs: Vec<_> = source.match_indices("17").map(|(i, _)| i).collect();
    let outputs: Vec<_> = result.text.match_indices("17").map(|(i, _)| i).collect();
    assert_eq!(outputs.len(), 9);
    let links: Vec<_> = matching(&result.region_map, source, "17")
        .into_iter()
        .filter(|pair| spelling(&result.text, pair.target) == "17")
        .map(|pair| {
            (
                inputs.binary_search(&pair.source.start).unwrap(),
                outputs.binary_search(&pair.target.start).unwrap(),
            )
        })
        .collect();
    assert_eq!(
        links,
        [
            (0, 1),
            (0, 2),
            (1, 0),
            (2, 3),
            (3, 4),
            (4, 5),
            (5, 6),
            (6, 7),
            (7, 8)
        ]
    );
}

#[test]
fn follows_each_argument_through_reordered_and_repeated_sql_parameter_uses() {
    let source = "function delta(a, b) { return b - a + b; }\n\
                  function same(n) { return n; }\n\
                  const alpha = 17;\nconst beta = 23;\n\
                  console.log(delta(alpha, alpha));\nconsole.log(delta(beta, alpha));\n\
                  console.log(same(alpha));\n";
    let translator = Translator::new();
    let options = Options {
        layout: TextLayout::Target,
        ..Options::default()
    };
    let result = translator
        .translate_partial(source, "javascript", "sql", options, false)
        .unwrap();
    assert!(result.complete);
    let inverse = translator
        .translate_partial(&result.text, "sql", "javascript", options, false)
        .unwrap();
    assert!(inverse.complete);
    let targets: Vec<_> = inverse
        .text
        .match_indices("alpha")
        .skip(1)
        .map(|(i, _)| i)
        .collect();
    assert_eq!(targets.len(), 6);
    let links: Vec<Vec<_>> = source
        .match_indices("alpha")
        .skip(1)
        .map(|(start, _)| {
            let uses: Vec<_> = matching(&result.region_map, source, "alpha")
                .into_iter()
                .filter(|p| p.source.start == start)
                .map(|p| p.target)
                .collect();
            targets
                .iter()
                .enumerate()
                .filter_map(|(i, &at)| {
                    inverse
                        .region_map
                        .iter()
                        .any(|p| {
                            p.target.start == at
                                && p.target.end == at + 5
                                && uses.contains(&p.source)
                        })
                        .then_some(i)
                })
                .collect()
        })
        .collect();
    assert_eq!(links, [vec![1], vec![0, 2], vec![3, 4], vec![5]]);
}

#[test]
fn preserves_whole_compound_arguments_and_their_separate_operands_through_sql() {
    let source = "function delta(alpha, beta) { return beta - alpha + beta; }\n\
                  const alpha = 17;\nconst beta = 23;\n\
                  console.log(delta(0 - alpha, 0 - alpha));\nconsole.log(delta(beta, alpha));\n";
    let translator = Translator::new();
    let options = Options {
        layout: TextLayout::Target,
        ..Options::default()
    };
    let forward = translator
        .translate_partial(source, "javascript", "sql", options, false)
        .unwrap();
    let inverse = translator
        .translate_partial(&forward.text, "sql", "javascript", options, false)
        .unwrap();
    assert!(forward.complete && inverse.complete);
    let inputs: Vec<_> = source.match_indices("0 - alpha").map(|(i, _)| i).collect();
    let leaves: Vec<_> = inverse
        .text
        .match_indices("0 - alpha")
        .flat_map(|(i, _)| [(i, i + 1), (i + 4, i + 9)])
        .collect();
    assert_eq!(inputs.len(), 2);
    assert_eq!(leaves.len(), 6);
    let links = |start: usize, end: usize| {
        let uses: Vec<_> = forward
            .region_map
            .iter()
            .filter(|p| p.source.start == start && p.source.end == end)
            .map(|p| p.target)
            .collect();
        leaves
            .iter()
            .enumerate()
            .filter_map(|(i, &(a, b))| {
                inverse
                    .region_map
                    .iter()
                    .any(|q| q.target.start == a && q.target.end == b && uses.contains(&q.source))
                    .then_some(i)
            })
            .collect::<Vec<_>>()
    };
    let (first, second) = (inputs[0], inputs[1]);
    assert_eq!(links(first, first + 9), [2, 3]);
    assert_eq!(links(second, second + 9), [0, 1, 4, 5]);
    assert_eq!(links(first, first + 1), [2]);
    assert_eq!(links(second, second + 1), [0, 4]);
    assert_eq!(links(first + 4, first + 9), [3]);
    assert_eq!(links(second + 4, second + 9), [1, 5]);
}

#[test]
fn maps_both_sql_bindings_when_a_helper_returns_its_second_parameter() {
    let source = "function second(a, b) { return b; }\nconst alpha = 17;\n\
                  console.log(second(alpha, alpha));\n";
    let sql = Translator::new()
        .translate_partial(
            source,
            "javascript",
            "sql",
            Options {
                layout: TextLayout::Target,
                ..Options::default()
            },
            true,
        )
        .unwrap();
    assert!(sql.complete);
    let links: Vec<_> = matching(&sql.region_map, source, "alpha")
        .into_iter()
        .map(|p| (p.source.start, p.target.start))
        .collect();
    assert_eq!(
        links,
        [
            (
                source.find("alpha,").unwrap(),
                sql.text.find("v_alpha, v_b, v_utresult").unwrap()
            ),
            (
                source.rfind("alpha").unwrap(),
                sql.text.find("v_alpha, v_utresult").unwrap()
            )
        ]
    );
}
