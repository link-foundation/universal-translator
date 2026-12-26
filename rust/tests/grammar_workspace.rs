use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use universal_translator::grammar_workspace::{
    FeatureParseOptions, GrammarHooks, GrammarReader, GrammarSource, GrammarWorkspace, SyntaxTree,
    parse_grammar_links, render_grammar_links, source_node,
};
use universal_translator::meta::{GrammarError, Node};
use universal_translator::{Mode, Translator, reconstruct_concrete};

fn descriptor(id: &str, source: &str) -> GrammarSource {
    let mut source = GrammarSource::new(id, "toy", "ebnf", source);
    source.revision = Some("v1".into());
    source
}

fn parse(
    workspace: &GrammarWorkspace,
    source: &str,
    id: Option<&str>,
) -> universal_translator::grammar_workspace::GrammarReading {
    workspace
        .parse(source, "toy", "", id, FeatureParseOptions::default())
        .unwrap()
}

#[test]
fn all_import_formats_produce_executable_lossless_concrete_trees() {
    let fixtures: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammar-interchange.json")).unwrap();
    assert_eq!(
        fixtures.len(),
        meta_language::grammar::interchange::GRAMMAR_IMPORT_FORMATS.len()
    );
    for fixture in fixtures {
        let mut workspace = GrammarWorkspace::new();
        let mut source = descriptor("one", fixture["source"].as_str().unwrap());
        source.format = fixture["format"].as_str().unwrap().into();
        workspace.import(source).unwrap();
        let result = parse(&workspace, "hello мир", None);
        assert!(
            result.outcome.ok,
            "{}: {:?}",
            fixture["format"], result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), "hello мир");
        assert_eq!(result.syntax.number("end"), Some(12.0));
        assert!(!result.syntax.nodes("productions").is_empty());
        assert_eq!(
            result.syntax.nodes("grammar")[0].str("revision"),
            Some("v1")
        );
        assert!(!parse(&workspace, "bye мир", None).outcome.ok);
        let converted = workspace.export("native", "toy", "", None).unwrap();
        let mut copy = GrammarWorkspace::new();
        let original = copy
            .import(GrammarSource::new("copy", "toy", "native", &converted))
            .unwrap()
            .grammar
            .clone()
            .unwrap();
        assert!(parse(&copy, "hello мир", None).outcome.ok);
        if fixture["format"] == "antlr" {
            assert!(parse(&copy, "hello мир", Some("copy")).outcome.ok);
            let remerged = copy.merge(&Default::default()).unwrap();
            for production in &remerged.groups[0].source_productions {
                let rule = production.alias.strip_prefix("copy:").unwrap();
                assert_eq!(Some(&production.rule), original.rule(rule));
            }
        }
    }
}

#[test]
fn nested_links_preserve_inline_atoms_and_reject_duplicate_documents() {
    let flat = "(grammar (start s))\n(rule s normal (seq (literal a) any empty (literal b)))";
    let original = parse_grammar_links(flat).unwrap();
    let nested = render_grammar_links(&original).unwrap();
    assert!(nested.starts_with("grammar-document:\n  grammar\n    start s"));
    assert!(nested.contains("    seq (literal a) any empty\n      literal b"));
    assert_eq!(parse_grammar_links(&nested).unwrap(), original);
    assert!(parse_grammar_links(&format!("{nested}{nested}")).is_err());
}

#[test]
fn native_links_preserve_concepts_source_names_and_executable_rules() {
    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammar-links.lino");
    let original = workspace
        .import(GrammarSource::new("one", "toy", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    assert!(parse(&workspace, "hello мир", Some("one")).outcome.ok);
    let output = workspace.export("links", "toy", "", Some("one")).unwrap();
    let copy = parse_grammar_links(&output).unwrap();
    assert_eq!(copy, original);
    assert_eq!(output, source);
    assert!(output.contains("    concept greeting"));
    assert!(output.contains("    source-names\n      upstream greeting"));
    workspace
        .import(GrammarSource::new("copy", "toy", "links", &output))
        .unwrap();
    assert_eq!(
        workspace.merge(&Default::default()).unwrap().groups.len(),
        1
    );
    assert!(!parse(&workspace, "bye мир", Some("copy")).outcome.ok);
}

#[test]
fn parser_generator_productions_round_trip_in_native_links() {
    let cases: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammar-parser-generators.json")).unwrap();
    for case in cases {
        let id = case["format"].as_str().unwrap();
        let links = case["links"].as_str().unwrap();
        let mut workspace = GrammarWorkspace::new();
        let original = workspace
            .import(GrammarSource::new(id, "toy", "links", links))
            .unwrap()
            .grammar
            .clone()
            .unwrap();
        let output = workspace.export("links", "toy", "", Some(id)).unwrap();
        let copy = parse_grammar_links(&output).unwrap();
        assert_eq!(copy, original);
        for (field, expected) in [("accept", true), ("reject", false)] {
            let source = case[field].as_str().unwrap();
            let reading = workspace
                .parse(
                    source,
                    "toy",
                    "",
                    Some(id),
                    FeatureParseOptions {
                        max_depth: Some(32),
                        step_limit: Some(10_000),
                        ..Default::default()
                    },
                )
                .unwrap();
            assert_eq!(reading.outcome.ok, expected, "{id}: {source}");
        }
    }
}

#[test]
fn pinned_gamemaker_syntax_round_trips_in_native_links() {
    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammars/gml/grammar.lino");
    let original = workspace
        .import(GrammarSource::new("gml", "gml", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    let output = workspace.export("links", "gml", "", Some("gml")).unwrap();
    let restored = parse_grammar_links(&output).unwrap();
    assert_eq!(restored, original);

    let samples: Vec<(String, bool)> =
        serde_json::from_str(include_str!("../../data/grammars/gml/syntax-samples.json")).unwrap();
    for (sample, accepted) in samples {
        let result = workspace
            .parse(
                &sample,
                "gml",
                "",
                Some("gml"),
                FeatureParseOptions::default(),
            )
            .unwrap();
        assert_eq!(
            result.outcome.ok, accepted,
            "{sample}: {:?}",
            result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), sample);
    }
}

#[test]
fn pinned_antlr_wat_module_syntax_round_trips_in_links() {
    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammars/wat/grammar.lino");
    let original = workspace
        .import(GrammarSource::new("wat", "wat", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    assert_eq!(original.start_rule().unwrap().name, "module");
    for (name, source, alias) in [
        ("WAT_COMMENT", "wat-comments", "WAT_COMMENT"),
        ("FXX", "wat", "MFXX"),
    ] {
        assert!(
            original
                .rule(name)
                .unwrap()
                .source_names()
                .iter()
                .any(|entry| entry.source == source && entry.name == alias)
        );
    }
    let output = workspace.export("links", "wat", "", Some("wat")).unwrap();
    let restored = parse_grammar_links(&output).unwrap();
    assert_eq!(restored, original);

    let samples: Vec<(String, bool)> =
        serde_json::from_str(include_str!("../../data/grammars/wat/syntax-samples.json")).unwrap();
    let comments: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammars/wat/comment-samples.json")).unwrap();
    let strings: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammars/wat/string-samples.json")).unwrap();
    let comments = comments.iter().chain(&strings).map(|comment| {
        (
            comment["source"].as_str().unwrap(),
            comment["ok"].as_bool().unwrap(),
        )
    });
    for (sample, accepted) in samples
        .iter()
        .map(|(sample, ok)| (sample.as_str(), *ok))
        .chain(comments)
    {
        let result = workspace
            .parse(
                sample,
                "wat",
                "",
                Some("wat"),
                FeatureParseOptions::default(),
            )
            .unwrap();
        assert_eq!(
            result.outcome.ok, accepted,
            "{sample}: {:?}",
            result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), sample);
    }
}

#[test]
fn pinned_go_global_reserved_words_round_trip_in_links() {
    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammars/go/grammar.lino");
    let original = workspace
        .import(GrammarSource::new("go", "go", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    let output = workspace.export("links", "go", "", Some("go")).unwrap();
    let restored = parse_grammar_links(&output).unwrap();
    assert_eq!(restored, original);

    let samples: Vec<serde_json::Value> = serde_json::from_str(include_str!(
        "../../data/grammars/go/reserved-word-samples.json"
    ))
    .unwrap();
    for sample in samples {
        let source = sample["source"].as_str().unwrap();
        let result = workspace
            .parse(
                source,
                "go",
                "",
                Some("go"),
                FeatureParseOptions {
                    max_depth: Some(128),
                    step_limit: Some(200_000),
                    memo_limit: Some(20_000),
                    memory_limit: Some(40_000),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!(
            result.outcome.ok,
            sample["ok"].as_bool().unwrap(),
            "{}: {:?}",
            sample["feature"],
            result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
    }
}

#[test]
fn gnu_assembly_dialects_preserve_addressing_and_directives() {
    let samples: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammars/gnu-asm/samples.json")).unwrap();
    for (target, grammar) in [
        ("gas", include_str!("../../data/grammars/gnu-asm/gas.lino")),
        (
            "arm64",
            include_str!("../../data/grammars/gnu-asm/arm64.lino"),
        ),
    ] {
        let mut workspace = GrammarWorkspace::new();
        let original = workspace
            .import(GrammarSource::new(target, target, "links", grammar))
            .unwrap()
            .grammar
            .clone()
            .unwrap();
        let output = workspace.export("links", target, "", Some(target)).unwrap();
        let restored = parse_grammar_links(&output).unwrap();
        assert_eq!(restored, original);
        for sample in samples.iter().filter(|case| case["target"] == target) {
            let source = sample["source"].as_str().unwrap();
            let result = workspace
                .parse(
                    source,
                    target,
                    "",
                    Some(target),
                    FeatureParseOptions {
                        max_depth: Some(128),
                        step_limit: Some(120_000),
                        ..Default::default()
                    },
                )
                .unwrap();
            assert_eq!(
                result.outcome.ok,
                sample["ok"].as_bool().unwrap(),
                "{target} {}: {:?}",
                sample["feature"],
                result.outcome.rejection
            );
            assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
        }
    }
}

#[test]
fn pinned_dart_templates_and_nested_comments_round_trip_in_links() {
    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammars/dart/grammar.lino");
    let original = workspace
        .import(GrammarSource::new("dart", "dart", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    let output = workspace.export("links", "dart", "", Some("dart")).unwrap();
    let restored = parse_grammar_links(&output).unwrap();
    assert_eq!(restored, original);
    let samples: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammars/dart/string-samples.json")).unwrap();
    for sample in samples {
        let source = sample["source"].as_str().unwrap();
        let result = workspace
            .parse(
                source,
                "dart",
                "",
                Some("dart"),
                FeatureParseOptions {
                    max_depth: Some(128),
                    step_limit: Some(160_000),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!(
            result.outcome.ok,
            sample["ok"].as_bool().unwrap(),
            "{}: {:?}",
            sample["feature"],
            result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
    }
}

#[test]
fn pinned_lua_long_brackets_round_trip_in_links() {
    fn strings<'a>(tree: &SyntaxTree, source: &'a str, values: &mut Vec<&'a str>) {
        if let SyntaxTree::Node { kind, children, .. } = tree {
            if kind == "string_content" {
                values.push(&source[tree.start()..tree.end()]);
                return;
            }
            for child in children {
                strings(child, source, values);
            }
        }
    }

    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammars/lua/grammar.lino");
    let original = workspace
        .import(GrammarSource::new("lua", "lua", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    let output = workspace.export("links", "lua", "", Some("lua")).unwrap();
    let restored = parse_grammar_links(&output).unwrap();
    assert_eq!(restored, original);

    let samples: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammars/lua/bracket-samples.json")).unwrap();
    for sample in samples {
        let level = usize::try_from(sample["level"].as_u64().unwrap_or_default()).unwrap();
        let source = sample["source"]
            .as_str()
            .unwrap()
            .replace('@', &"=".repeat(level));
        let expected = sample["contents"].as_array();
        let result = workspace
            .parse(
                &source,
                "lua",
                "",
                Some("lua"),
                FeatureParseOptions {
                    max_depth: Some(128),
                    step_limit: Some(160_000),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!(
            result.outcome.ok,
            expected.is_some(),
            "{}: {:?}",
            sample["feature"],
            result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
        if let Some(expected) = expected {
            let mut actual = Vec::new();
            strings(result.outcome.tree.as_ref().unwrap(), &source, &mut actual);
            assert_eq!(
                actual,
                expected
                    .iter()
                    .map(|value| value.as_str().unwrap())
                    .collect::<Vec<_>>(),
                "{}",
                sample["feature"]
            );
        }
    }
}

#[test]
fn pinned_cpp_raw_strings_round_trip_in_links() {
    fn raw_contents<'a>(tree: &SyntaxTree, source: &'a str, contents: &mut Vec<&'a str>) {
        match tree {
            SyntaxTree::Node { children, .. } => {
                for child in children {
                    raw_contents(child, source, contents);
                }
            }
            SyntaxTree::Token {
                kind: Some(kind),
                start,
                end,
                ..
            } if kind == "raw_string_content" => contents.push(&source[*start..*end]),
            _ => {}
        }
    }

    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammars/cpp/grammar.lino");
    let original = workspace
        .import(GrammarSource::new("cpp", "cpp", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    let output = workspace.export("links", "cpp", "", Some("cpp")).unwrap();
    let restored = parse_grammar_links(&output).unwrap();
    assert_eq!(restored, original);

    let samples: Vec<serde_json::Value> = serde_json::from_str(include_str!(
        "../../data/grammars/cpp/raw-string-samples.json"
    ))
    .unwrap();
    for sample in samples {
        let source = sample["source"].as_str().unwrap();
        let expected = sample["contents"].as_array();
        let result = workspace
            .parse(
                source,
                "cpp",
                "",
                Some("cpp"),
                FeatureParseOptions {
                    max_depth: Some(128),
                    step_limit: Some(800_000),
                    memo_limit: Some(35_000),
                    memory_limit: Some(60_000),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!(
            result.outcome.ok,
            expected.is_some(),
            "{}: {:?}",
            sample["feature"],
            result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
        if let Some(expected) = expected {
            let mut actual = Vec::new();
            raw_contents(result.outcome.tree.as_ref().unwrap(), source, &mut actual);
            assert_eq!(
                actual,
                expected
                    .iter()
                    .map(|value| value.as_str().unwrap())
                    .collect::<Vec<_>>(),
                "{}",
                sample["feature"]
            );
        }
    }
}

#[test]
fn pinned_sql_dollar_quotes_round_trip_in_links() {
    fn content_start(tree: &SyntaxTree) -> usize {
        if let SyntaxTree::Node { children, .. } = tree
            && let Some(child) = children.iter().find(|child| {
                !matches!(
                    child,
                    SyntaxTree::Node { trivia: true, .. } | SyntaxTree::Token { trivia: true, .. }
                )
            })
        {
            return content_start(child);
        }
        tree.start()
    }

    fn payloads<'a>(tree: &SyntaxTree, source: &'a str, values: &mut Vec<&'a str>) {
        let SyntaxTree::Node { kind, children, .. } = tree else {
            return;
        };
        if kind == "literal" {
            let text = &source[content_start(tree)..tree.end()];
            if let Some(after_dollar) = text.strip_prefix('$')
                && let Some(second_dollar) = after_dollar.find('$')
            {
                let tag_length = second_dollar + 2;
                values.push(&text[tag_length..text.len() - tag_length]);
                return;
            }
        }
        if matches!(kind.as_str(), "function_body" | "procedure_body") {
            let tags: Vec<_> = children
                .iter()
                .filter(|child| matches!(child, SyntaxTree::Node { kind, .. } if kind == "dollar_quote"))
                .collect();
            if let [open, close] = tags.as_slice() {
                values.push(&source[open.end()..content_start(close)]);
                return;
            }
        }
        for child in children {
            payloads(child, source, values);
        }
    }

    let mut workspace = GrammarWorkspace::new();
    let source = include_str!("../../data/grammars/sql/grammar.lino");
    let original = workspace
        .import(GrammarSource::new("sql", "sql", "links", source))
        .unwrap()
        .grammar
        .clone()
        .unwrap();
    let output = workspace.export("links", "sql", "", Some("sql")).unwrap();
    let restored = parse_grammar_links(&output).unwrap();
    assert_eq!(restored, original);

    let samples: Vec<serde_json::Value> = serde_json::from_str(include_str!(
        "../../data/grammars/sql/dollar-quote-samples.json"
    ))
    .unwrap();
    for sample in samples {
        let source = sample["source"].as_str().unwrap();
        let expected = sample["contents"].as_array();
        let result = workspace
            .parse(
                source,
                "sql",
                "",
                Some("sql"),
                FeatureParseOptions {
                    max_depth: Some(128),
                    step_limit: Some(800_000),
                    memo_limit: Some(35_000),
                    memory_limit: Some(60_000),
                    ..Default::default()
                },
            )
            .unwrap();
        assert_eq!(
            result.outcome.ok,
            expected.is_some(),
            "{}: {:?}",
            sample["feature"],
            result.outcome.rejection
        );
        assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
        if let Some(expected) = expected {
            let mut actual = Vec::new();
            payloads(result.outcome.tree.as_ref().unwrap(), source, &mut actual);
            assert_eq!(
                actual,
                expected
                    .iter()
                    .map(|value| value.as_str().unwrap())
                    .collect::<Vec<_>>(),
                "{}",
                sample["feature"]
            );
        }
    }
}

#[test]
fn imported_unicode_simple_folding_preserves_scalar_and_set_semantics() {
    let cases: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammar-case-folding.json")).unwrap();
    for case in cases {
        let mut workspace = GrammarWorkspace::new();
        workspace
            .import(GrammarSource::new(
                "unicode",
                "toy",
                "links",
                case["grammar"].as_str().unwrap(),
            ))
            .unwrap();
        for (field, expected) in [("accept", true), ("reject", false)] {
            for sample in case[field].as_array().unwrap() {
                let source = sample.as_str().unwrap();
                let result = workspace
                    .parse(
                        source,
                        "toy",
                        "",
                        Some("unicode"),
                        FeatureParseOptions {
                            max_depth: Some(32),
                            step_limit: Some(10_000),
                            ..Default::default()
                        },
                    )
                    .unwrap();
                assert_eq!(
                    result.outcome.ok, expected,
                    "{}: {source}: {:?}",
                    case["name"], result.outcome.rejection
                );
                assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
            }
        }
    }
}

#[test]
fn native_scanners_preserve_javascript_typescript_and_rust_syntax() {
    let cases: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammar-native-smoke.json")).unwrap();
    for case in cases {
        let language = case["language"].as_str().unwrap();
        let grammar = match language {
            "javascript" => include_str!(
                "../../vendor/meta-language-grammar/src/data/native-grammars/javascript.lino"
            ),
            "typescript" => include_str!(
                "../../vendor/meta-language-grammar/src/data/native-grammars/typescript.lino"
            ),
            "rust" => include_str!(
                "../../vendor/meta-language-grammar/src/data/native-grammars/rust.lino"
            ),
            _ => panic!("No native grammar fixture for {language}"),
        };
        let mut workspace = GrammarWorkspace::new();
        workspace
            .import(GrammarSource::new(language, language, "links", grammar))
            .unwrap();
        for sample in case["samples"].as_array().unwrap() {
            let source = sample["source"].as_str().unwrap();
            let result = workspace
                .parse(
                    source,
                    language,
                    "",
                    Some(language),
                    FeatureParseOptions {
                        max_depth: Some(128),
                        step_limit: Some(200_000),
                        memo_limit: Some(20_000),
                        memory_limit: Some(40_000),
                        ..Default::default()
                    },
                )
                .unwrap();
            assert_eq!(
                result.outcome.ok,
                sample["ok"].as_bool().unwrap(),
                "{language}: {}: {:?}",
                sample["feature"],
                result.outcome.rejection
            );
            assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), source);
        }
    }
}

#[test]
fn concrete_trees_preserve_unicode_crlf_trivia_nesting_and_failed_input() {
    let mut workspace = GrammarWorkspace::new();
    workspace.import(GrammarSource::new("one", "toy", "native", "start start\nextra repeat1(class(char(\" \"), char(\"\\r\"), char(\"\\n\")))\nrule start = normal seq(literal(\"hello\"), ref(word))\nrule word = normal literal(\"мир\")\n")).unwrap();
    let source = "hello \r\n мир";
    let reading = parse(&workspace, source, None);
    assert!(reading.outcome.ok);
    assert_eq!(reconstruct_concrete(&reading.syntax).unwrap(), source);
    assert!(
        reading
            .syntax
            .nodes("children")
            .iter()
            .any(|node| node.is("Trivia"))
    );
    assert!(
        reading
            .syntax
            .nodes("productions")
            .iter()
            .any(|node| node.str("rule") == Some("word"))
    );
    let failed = parse(&workspace, "hello ???", None);
    assert!(!failed.outcome.ok);
    assert_eq!(reconstruct_concrete(&failed.syntax).unwrap(), "hello ???");
    assert_eq!(failed.syntax.nodes("errors").len(), 1);
}

#[test]
fn bounded_recovery_preserves_missing_tokens_and_error_leaves() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(descriptor("one", "start = \"hello\", \"!\" ;"))
        .unwrap();
    for source in ["hello", "hello?"] {
        let reading = workspace
            .parse(
                source,
                "toy",
                "",
                None,
                FeatureParseOptions {
                    error_recovery: Some(true),
                    max_repairs: Some(2),
                    ..Default::default()
                },
            )
            .unwrap();
        assert!(!reading.outcome.ok);
        assert_eq!(reading.outcome.rejection.unwrap().reason, "recovered");
        assert_eq!(reconstruct_concrete(&reading.syntax).unwrap(), source);
        assert_eq!(
            reading.syntax.nodes("errors")[0].str("message"),
            Some("missing")
        );
        if source.ends_with('?') {
            assert!(reading.syntax.nodes("children").last().unwrap().is("Error"));
            assert_eq!(reading.syntax.nodes("errors").len(), 2);
        }
    }
}

#[test]
fn subsequent_merges_reuse_prior_identities_without_manual_cache_options() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(descriptor("original", "start = \"hello\" ;"))
        .unwrap();
    let first = workspace.merge(&Default::default()).unwrap();
    assert_eq!(
        workspace.merge(&Default::default()).unwrap().reused,
        ["toy@"]
    );
    workspace
        .import(descriptor("aaa", "earlier = \"hello\" ;"))
        .unwrap();
    let expanded = workspace.merge(&Default::default()).unwrap();
    assert_eq!(
        expanded.groups[0].identities["aaa:earlier"],
        first.groups[0].identities["original:start"]
    );
}

#[test]
fn updates_keep_separate_sources_editions_and_stable_merge_identities() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(descriptor("one", "start = \"hello\" ;"))
        .unwrap();
    workspace
        .import(descriptor("two", "root = \"hello\" ;"))
        .unwrap();
    let first = workspace.merge(&Default::default()).unwrap();
    assert_eq!(first.groups.len(), 1);
    assert_eq!(
        first.groups[0].identities["one:start"],
        first.groups[0].identities["two:root"]
    );
    let options = universal_translator::grammar_workspace::GrammarMergeOptions {
        previous: Some(&first),
        ..Default::default()
    };
    assert_eq!(workspace.merge(&options).unwrap().reused, ["toy@"]);
    workspace
        .update("two", "root = \"bye\" ;", Some("v2".into()))
        .unwrap();
    assert!(parse(&workspace, "bye", Some("two")).outcome.ok);
    assert!(parse(&workspace, "hello", Some("one")).outcome.ok);
    let changed = workspace.merge(&Default::default()).unwrap();
    assert_ne!(
        changed.groups[0].identities["one:start"],
        changed.groups[0].identities["two:root"]
    );
    assert_eq!(workspace.sources()[1].revision.as_deref(), Some("v2"));
    assert!(
        workspace
            .update("two", "broken =", Some("bad".into()))
            .is_err()
    );
    assert!(parse(&workspace, "bye", Some("two")).outcome.ok);
    workspace.remove("two").unwrap();
    assert_eq!(workspace.sources().len(), 1);
    let mut newer = descriptor("new", "start = \"new\" ;");
    newer.edition = "2".into();
    workspace.import(newer).unwrap();
    assert_eq!(
        workspace.merge(&Default::default()).unwrap().groups.len(),
        2
    );
    assert!(
        workspace
            .parse("new", "toy", "2", None, Default::default())
            .unwrap()
            .outcome
            .ok
    );
    assert!(!parse(&workspace, "new", None).outcome.ok);
}

#[test]
fn imports_follow_updated_dependencies_and_parser_limits_are_finite() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(descriptor("words", "word = \"hello\" ;"))
        .unwrap();
    workspace
        .import(GrammarSource::new(
            "main",
            "toy",
            "native",
            "start start\nimport words\nrule start = normal ref(word)\n",
        ))
        .unwrap();
    assert!(parse(&workspace, "hello", Some("main")).outcome.ok);
    workspace
        .update("words", "word = \"bye\" ;", Some("v2".into()))
        .unwrap();
    assert!(parse(&workspace, "bye", Some("main")).outcome.ok);
    assert!(!parse(&workspace, "hello", Some("main")).outcome.ok);
    let limited = workspace
        .parse(
            "bye",
            "toy",
            "",
            Some("main"),
            FeatureParseOptions {
                step_limit: Some(1),
                ..Default::default()
            },
        )
        .unwrap();
    assert!(!limited.outcome.ok);
    assert_eq!(limited.outcome.rejection.unwrap().reason, "stepLimit");
    assert_eq!(reconstruct_concrete(&limited.syntax).unwrap(), "bye");
    assert_eq!(
        limited.syntax.nodes("errors")[0].str("message"),
        Some("stepLimit")
    );
}

#[test]
fn transforms_reapply_to_updates_and_tracing_is_explicit() {
    let seen = Arc::new(Mutex::new(Vec::<String>::new()));
    let log = seen.clone();
    let mut workspace = GrammarWorkspace::new();
    workspace.hooks = GrammarHooks {
        before_import: vec![Arc::new(
            |source, _| Ok(source.replace("GREETING", "hello")),
        )],
        after_import: vec![Arc::new(|grammar, _| {
            meta_language::grammar::merge::rename_grammar_rule(
                &grammar,
                "start",
                "program",
                None,
                &[],
            )
            .map(|result| result.grammar)
            .map_err(|error| GrammarError::new(error.to_string()))
        })],
        before_compile: vec![Arc::new(|grammar, _| Ok(grammar))],
        after_parse: vec![Arc::new(|result, _| Ok(result))],
        before_export: vec![Arc::new(|grammar, _| Ok(grammar))],
        after_export: vec![Arc::new(|source, _| Ok(format!("{source}\n")))],
        trace: Some(Arc::new(move |stage, _| {
            log.lock().unwrap().push(stage.into())
        })),
    };
    workspace
        .import(descriptor("one", "start = \"GREETING\" ;"))
        .unwrap();
    assert!(parse(&workspace, "hello", None).outcome.ok);
    assert!(
        workspace
            .export("ebnf", "toy", "", None)
            .unwrap()
            .contains("program")
    );
    workspace
        .update("one", "start = \"GREETING\" ;", Some("v2".into()))
        .unwrap();
    assert!(parse(&workspace, "hello", None).outcome.ok);
    assert!(workspace.sources()[0].source.contains("GREETING"));
    assert_eq!(
        *seen.lock().unwrap(),
        [
            "beforeImport",
            "afterImport",
            "beforeCompile",
            "afterParse",
            "beforeExport",
            "afterExport",
            "beforeImport",
            "afterImport",
            "beforeCompile",
            "afterParse"
        ]
    );
}

fn say_reader() -> GrammarReader {
    Arc::new(|tree, source| {
        let SyntaxTree::Node { children, .. } = tree else {
            panic!("start production")
        };
        let amount = children
            .iter()
            .find(|child| matches!(child, SyntaxTree::Node { kind, .. } if kind == "amount"))
            .unwrap();
        let number: f64 = source[amount.start()..amount.end()].parse().unwrap();
        let value = source_node(Node::new("Number").with("value", number), amount, source)?;
        let print = source_node(
            Node::new("Print")
                .with("value", value)
                .with("newline", true),
            tree,
            source,
        )?;
        Ok(Node::new("SourceProgram").with("items", vec![print]))
    })
}

#[test]
fn imported_grammar_joins_the_normal_translator_pipeline() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(GrammarSource::new(
            "say",
            "javascript",
            "ebnf",
            "start = \"say \", amount, \".\" ; amount = \"5\" | \"7\" ;",
        ))
        .unwrap();
    let lower = say_reader();
    let reading = workspace.read("say 7.", "javascript", "", &lower).unwrap();
    assert_eq!(
        reconstruct_concrete(reading.node("syntax").unwrap()).unwrap(),
        "say 7."
    );
    assert!(workspace.read("say 8.", "javascript", "", &lower).is_err());
    let invalid: GrammarReader = Arc::new(|_, _| Ok(Node::new("Program")));
    assert!(
        workspace
            .read("say 7.", "javascript", "", &invalid)
            .is_err()
    );
    let workspace = Arc::new(workspace);
    let readers = BTreeMap::from([("javascript".into(), lower)]);
    let translator = Translator::new()
        .decorate_parse(|next| workspace.decorate_parser(next, readers, String::new()));
    assert_eq!(
        translator
            .translate("say 7.", "javascript", "python", Mode::Literal)
            .unwrap(),
        "print(7)\n"
    );
    assert_eq!(
        translator
            .translate("print(5)", "python", "javascript", Mode::Literal)
            .unwrap(),
        "console.log(5);\n"
    );
}

#[test]
fn bad_configuration_lossy_conversion_and_invalid_ranges_are_errors() {
    let mut workspace = GrammarWorkspace::new();
    assert!(
        workspace
            .import(descriptor("bad:id", "start = \"x\" ;"))
            .is_err()
    );
    assert!(
        workspace
            .import(GrammarSource::new("one", "toy", "unknown", "x"))
            .is_err()
    );
    assert!(workspace.update("unknown", "", None).is_err());
    assert!(workspace.remove("unknown").is_err());
    assert!(
        workspace
            .parse("", "unknown", "", None, Default::default())
            .is_err()
    );
    workspace
        .import(GrammarSource::new(
            "one",
            "toy",
            "native",
            "start start\nrule start = normal capture(\"answer\", literal(\"hello\"))\n",
        ))
        .unwrap();
    assert!(workspace.export("unknown", "toy", "", None).is_err());
    assert!(
        workspace
            .export("ebnf", "toy", "", None)
            .unwrap_err()
            .to_string()
            .contains("would lose")
    );
    let invalid = SyntaxTree::Error {
        start: 1,
        end: 2,
        text: meta_language::grammar::feature_runtime::LeafText::Text("x".into()),
        reason: None,
    };
    assert!(source_node(Node::new("Name"), &invalid, "мир").is_err());
    workspace
        .hooks
        .after_parse
        .push(Arc::new(move |mut outcome, _| {
            outcome.tree = Some(invalid.clone());
            Ok(outcome)
        }));
    assert!(
        workspace
            .parse("мир", "toy", "", None, Default::default())
            .is_err()
    );
}

#[test]
fn links_replay_aligns_all_interchange_readings() {
    use universal_translator::grammar_workspace::round_trip_grammars;
    use universal_translator::meta::Value;

    let fixtures: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/grammar-interchange.json")).unwrap();
    let mut sources = vec![descriptor("whole", "start = \"hello мир\" ;")];
    for fixture in fixtures {
        let format = fixture["format"].as_str().unwrap();
        let mut source = descriptor(format, fixture["source"].as_str().unwrap());
        source.format = format.into();
        sources.push(source);
    }
    for source in &mut sources {
        source.edition = "2026".into();
        source.url = Some("fixture.g".into());
    }
    let result =
        round_trip_grammars(&sources, "hello мир", &FeatureParseOptions::default()).unwrap();
    assert_eq!(result.links.len(), sources.len());
    assert_eq!(result.readings.len(), sources.len());
    assert_eq!(result.syntax.str("edition"), Some("2026"));
    assert_eq!(reconstruct_concrete(&result.syntax).unwrap(), "hello мир");
    let fragments = result.syntax.nodes("children");
    assert!(fragments.len() >= 3);
    for (index, reading) in result.readings.iter().enumerate() {
        let provenance = reading.syntax.nodes("grammar")[0];
        assert_eq!(provenance.str("id"), Some(sources[index].id.as_str()));
        assert_eq!(provenance.str("revision"), Some("v1"));
        assert_eq!(provenance.str("url"), Some("fixture.g"));
        assert_eq!(reconstruct_concrete(&reading.syntax).unwrap(), "hello мир");
        let leaves = reading.syntax.nodes("children");
        for fragment in &fragments {
            let indices = fragment.fields["leaves"].as_list().unwrap();
            let Value::Number(position) = &indices[index] else {
                panic!("missing leaf index")
            };
            let leaf = leaves[*position as usize];
            assert!(leaf.number("start") <= fragment.number("start"));
            assert!(leaf.number("end") >= fragment.number("end"));
        }
    }
}

#[test]
fn replay_rejects_mixed_languages_editions_duplicates_and_invalid_input() {
    use universal_translator::grammar_workspace::round_trip_grammars;
    let first = descriptor("one", "start = \"a\" ;");
    let second = descriptor("two", "start = \"a\" ;");
    let limits = FeatureParseOptions::default();
    for other in [
        GrammarSource {
            language: "other".into(),
            ..second.clone()
        },
        GrammarSource {
            edition: "other".into(),
            ..second
        },
        first.clone(),
    ] {
        assert!(round_trip_grammars(&[first.clone(), other], "a", &limits).is_err());
    }
    assert!(round_trip_grammars(&[first], "b", &limits).is_err());
    assert!(round_trip_grammars(&[], "", &limits).is_err());
}

#[test]
fn compose_preserves_aliases_and_independent_grammar_sources() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(descriptor("base", r#"start = item, "!" ; item = "a" ;"#))
        .unwrap();
    workspace
        .import(GrammarSource::new(
            "extension",
            "toy",
            "bnf",
            r#"<item> ::= "b""#,
        ))
        .unwrap();
    let document = include_str!("../../data/grammar-substitutions.lino");
    let before = workspace.export("links", "toy", "", Some("base")).unwrap();
    for (op, accepts_original) in [("extend", true), ("replace", false)] {
        let grammar = workspace
            .compose(&document.replace("extend", op), "toy", "")
            .unwrap();
        assert_eq!(grammar.start(), Some("start"));
        let names = grammar.rule("item").unwrap().source_names();
        assert!(
            names
                .iter()
                .any(|alias| alias.source == "base" && alias.name == "item")
        );
        let links = render_grammar_links(&grammar).unwrap();
        let mut copy = GrammarWorkspace::new();
        copy.import(GrammarSource::new("result", "toy", "links", &links))
            .unwrap();
        for (text, expected) in [("a!", accepts_original), ("b!", true), ("c!", false)] {
            let reading = parse(&copy, text, Some("result"));
            assert_eq!(reading.outcome.ok, expected, "{op} {text}");
            if expected {
                assert_eq!(reconstruct_concrete(&reading.syntax).unwrap(), text);
            }
        }
    }
    assert_eq!(
        workspace.export("links", "toy", "", Some("base")).unwrap(),
        before
    );
    assert!(!parse(&workspace, "b!", Some("base")).outcome.ok);
    let mut old = descriptor("old", r#"item = "c" ;"#);
    old.edition = "old".into();
    workspace.import(old).unwrap();
    for invalid in [
        "",
        "start base missing",
        "extend base item old item",
        "replace base item base item",
        "start base start\n  start extension item",
        "extend base item extension item\n  replace extension item base item",
        "extend base item extension item\n  replace base item extension item",
        "discard base item",
        "start base start extra",
    ] {
        assert!(
            workspace
                .compose(&format!("grammar-substitutions:\n  {invalid}"), "toy", "")
                .is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn shared_tree_sitter_companion_preserves_order_and_concrete_source() {
    use std::path::Path;
    use universal_translator::grammar_workspace::tree_sitter::{
        import_tree_sitter_data, write_syntax,
    };

    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    if !root.join("node_modules/web-tree-sitter").exists() {
        return;
    }
    let grammar =
        r#"{"name":"python","rules":{"module":{"type":"BLANK"},"expression":{"type":"BLANK"}}}"#;
    let nodes = r#"[{"type":"module","named":true}]"#;
    let documents = import_tree_sitter_data(grammar, nodes).unwrap();
    let data = documents.read_tree_sitter_data().unwrap();
    assert_eq!(data.grammar, grammar);
    assert_eq!(data.node_types, nodes);
    let mapping = "production-mapping:\n  (language python)\n  (module (means SourceProgram))\n";
    let coverage = documents.tree_sitter_coverage(mapping).unwrap();
    assert_eq!(coverage["unmapped"][0], "expression");
    let parser = root.join("vendor/meta-language-grammar/src/vendor/grammars/python.wasm.gz");
    let source = "# π\r\ndef f(:\n    pass\n";
    let syntax = documents
        .read_syntax(&parser, Some(mapping), source)
        .unwrap();
    assert_eq!(syntax["end"], source.len());
    assert_eq!(syntax["productions"][0]["concept"], "SourceProgram");
    assert_eq!(write_syntax(&syntax).unwrap(), source);
}

#[test]
fn mapped_executable_grammar_validates_roles_and_preserves_source() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(GrammarSource::new(
            "sample",
            "lua",
            "ebnf",
            r#"start = name ; name = "x" ;"#,
        ))
        .unwrap();
    let mapping =
        "production-mapping:\n  language lua\n  start\n    surface lua\n  name\n    means Name\n";
    let parse =
        |text: &str| workspace.parse_mapped("x", "sample", text, FeatureParseOptions::default());
    let reading = parse(mapping).unwrap();
    assert_eq!(reconstruct_concrete(&reading.syntax).unwrap(), "x");
    let roles = reading.syntax.nodes("productions");
    assert!(roles.iter().any(|node| node.str("concept") == Some("Name")));
    assert!(roles.iter().any(|node| node.str("surface") == Some("lua")));
    let classified = parse(&mapping.replace("surface lua", "syntax routine")).unwrap();
    assert!(
        classified
            .syntax
            .nodes("productions")
            .iter()
            .any(|node| node.str("syntaxRole") == Some("routine"))
    );
    for changed in [
        mapping.replace("surface lua", "syntax unknown-role"),
        mapping.replace("language lua", "language r"),
        mapping.replace("means Name", "means unknown-role"),
        mapping.replace("  name", "  missing"),
        mapping.replace("surface lua", "surface r"),
    ] {
        assert!(parse(&changed).is_err());
    }
}

#[test]
fn rewrites_only_complete_mapped_spans_and_checks_the_result() {
    let mut workspace = GrammarWorkspace::new();
    workspace
        .import(GrammarSource::new(
            "comparison",
            "sql",
            "ebnf",
            r#"start = "'π!='" , comparison , comparison ; comparison = "!=" | "<>" ;"#,
        ))
        .unwrap();
    let mapping = "production-mapping:\n  language sql\n  comparison\n    syntax operator\n";
    let rewrite = |role: &str, to: &str| {
        workspace.rewrite_syntax("'π!='!=!=", "comparison", mapping, role, "!=", to)
    };
    assert_eq!(rewrite("operator", "<>").unwrap(), "'π!='<><>");
    assert!(rewrite("operator", "<").is_err());
    assert!(rewrite("string", "<>").is_err());
}
