//! Recount the same complete solutions as experiments/issue-16-formal-readings.mjs.
use serde_json::Value;
use universal_translator::Translator;
use universal_translator::formal::{
    languages::language_syntax,
    lexer::{TokenType, tokenize},
    parser::parse_program,
};
use universal_translator::meta::walk;

fn verify_plus(t: &Translator, source: &str, language: &str, expected: &str) {
    let mut readings = vec![];
    let program = t.to_meta(source, language).unwrap();
    walk(&program, |n| {
        let tag = if n.is("Binary") && n.str("operator") == Some("add") {
            "add"
        } else if n.is("Interpolation") {
            "join"
        } else {
            return;
        };
        readings.push((tag, n.str("type").unwrap().to_owned()));
    });
    let tag = if expected == "text" { "join" } else { "add" };
    assert_eq!(readings, [(tag, expected.to_owned())], "{language}");
}

#[test]
fn recounts_competing_formal_readings_in_pinned_contracts() {
    let corpus: Value =
        serde_json::from_str(include_str!("../fixtures/formal-readings.json")).unwrap();
    let t = Translator::new();
    let keys = [
        "negative", "subtract", "array", "read", "write", "integer", "text",
    ];
    for language in ["javascript", "python"] {
        let syntax = language_syntax(language).unwrap();
        let mut totals = [0usize; 7];
        let mut pages = std::collections::BTreeSet::new();
        for row in corpus["programs"]
            .as_array()
            .unwrap()
            .iter()
            .filter(|r| r["language"] == language)
        {
            let page = row["page"].as_u64().unwrap();
            assert!(pages.insert(page));
            let source = row["source"].as_str().unwrap();
            let tokens = tokenize(source, &syntax).unwrap();
            let count = |symbol: &str| {
                tokens
                    .iter()
                    .filter(|t| t.kind == TokenType::Symbol && t.value == symbol)
                    .count()
            };
            let mut counts = [0usize; 5];
            let mut adds = 0;
            let tree = parse_program(source, &syntax).unwrap();
            walk(&tree, |n| match n.kind.as_str() {
                "Number" if n.number("value").is_some_and(|v| v < 0.0) => counts[0] += 1,
                "Binary" if n.str("operator") == Some("subtract") => counts[1] += 1,
                "ArrayLiteral" => counts[2] += 1,
                "Index" => counts[3] += 1,
                "IndexAssignment" => counts[4] += 1,
                "Binary" if n.str("operator") == Some("add") => adds += 1,
                _ => {}
            });
            assert_eq!(count("-"), counts[0] + counts[1], "{page} {language}");
            assert_eq!(
                count("["),
                counts[2] + counts[3] + counts[4],
                "{page} {language}"
            );
            for (i, value) in counts.into_iter().enumerate() {
                assert_eq!(
                    row["counts"][keys[i]], value,
                    "{page} {language} {}",
                    keys[i]
                );
                totals[i] += value;
            }
            if let Some(plus) = row["plus"].as_str() {
                assert_eq!((count("+"), adds), (1, 1));
                verify_plus(&t, source, language, plus);
                totals[match plus {
                    "integer" => 5,
                    "text" => 6,
                    _ => panic!("unknown plus reading"),
                }] += 1;
            }
        }
        assert_eq!(pages.len(), 10);
        for (key, total) in keys.into_iter().zip(totals) {
            assert!(total > 0);
            assert_eq!(corpus["totals"][language][key], total, "{language} {key}");
        }
    }
}
