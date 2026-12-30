//! Language detection on the committed goldens: every factorial program,
//! machine code included, is detected as the language it is written in.
//! The JavaScript twin is js/tests/detect-goldens.test.js.

use std::fs;
use std::path::PathBuf;

use universal_translator::Translator;

fn programs() -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("examples/programs")
}

/// The file extension of every language, as examples/programs/native-programs.mjs
/// names them (`  python: '.py',`).
fn extensions() -> Vec<(String, String)> {
    let script = fs::read_to_string(programs().join("native-programs.mjs")).expect("the script");
    let start = script
        .find("export const extensions = {")
        .expect("the extensions");
    script[start..]
        .lines()
        .skip(1)
        .take_while(|line| !line.starts_with('}'))
        .filter_map(|line| {
            let (language, rest) = line.trim().split_once(": '")?;
            Some((language.to_owned(), rest.strip_suffix("',")?.to_owned()))
        })
        .collect()
}

fn golden(extension: &str) -> String {
    fs::read_to_string(
        programs()
            .join("translated/factorial")
            .join(format!("factorial{extension}")),
    )
    .expect("the golden")
}

#[test]
fn detects_every_golden() {
    let translator = Translator::new();
    let languages = extensions();
    assert!(languages.len() >= 40, "{languages:?}");
    for (language, extension) in &languages {
        let detected = translator.detect_language(&golden(extension), 5);
        assert_eq!(detected[0].id, *language, "{extension}");
    }
    let source = fs::read_to_string(programs().join("factorial.js")).expect("source");
    assert_eq!(translator.detect_language(&source, 5)[0].id, "javascript");
}

#[test]
fn tells_objective_c_from_c_by_its_import() {
    let detected = Translator::new().detect_language(&golden(".m"), 5);
    assert_eq!(
        [detected[0].id.as_str(), detected[1].id.as_str()],
        ["objc", "c"]
    );
}

#[test]
fn reads_machine_code_whole_only() {
    let detected = Translator::new().detect_language(&golden(".wat"), 5);
    assert_eq!(detected[0].id, "wat");
    assert!(detected[0].reads);
    assert_eq!(detected[0].coverage, 1.0);
    assert_eq!(
        detected.iter().filter(|candidate| candidate.reads).count(),
        1
    );
}

#[test]
fn breaks_code_ties_by_corpus_presence_after_checking_whole_readings() {
    let translator = Translator::new();
    let detected = translator.detect_language("c", 5);
    let first: Vec<_> = detected
        .iter()
        .take(4)
        .map(|d| (d.id.as_str(), d.reads, d.score))
        .collect();
    assert_eq!(
        first,
        [
            ("english", true, 100.0),
            ("julia", true, 100.0),
            ("python", true, 100.0),
            ("java", true, 100.0)
        ]
    );
    // A line-leading remainder operator is legal in Rust and Rattle.
    // Both complete readings outrank Python's first-line assignment.
    let detected = translator.detect_language("x = 1\n% hello", 5);
    let readings: Vec<_> = detected
        .iter()
        .take(4)
        .map(|d| (d.id.as_str(), d.reads))
        .collect();
    assert_eq!(
        readings,
        [
            ("matlab", true),
            ("rust", true),
            ("rattle", true),
            ("python", false)
        ]
    );
    // The period rules out a complete remainder expression.
    let detected = translator.detect_language("x = 1\n% done.", 5);
    assert_eq!(
        (detected[0].id.as_str(), detected[0].reads),
        ("matlab", true)
    );
    assert_eq!(
        (detected[1].id.as_str(), detected[1].reads),
        ("python", false)
    );
}

/// "_" alone, or a word that starts with it, is one word: the tokenizer
/// moves past it and the reading ends with an ordinary error.
#[test]
fn reads_perl_argument_lists_as_natural_text_without_hanging() {
    let translator = Translator::new();
    for text in ["_", "_x", "@_", "my ($number) = @_;"] {
        let error = translator.parse_fragment(text, "english").expect_err(text);
        assert!(
            error.message.contains("No sentence template matches"),
            "{error}"
        );
        let reading = translator.parse_partial(text, "english").expect(text);
        assert_eq!(reading.coverage, 0.0, "{text}");
    }
}

// Compare both private lookups with js/tests/frequency-exports.test.js.
#[path = "../src/corpus_frequencies.rs"]
mod corpus_frequencies;

#[test]
fn frequency_lookups_use_only_the_corpus_keys() {
    use corpus_frequencies::{code_task_frequency, reading_counts};

    for id in ["constructor", "__proto__", "toString", "unknown"] {
        assert_eq!(code_task_frequency(id), 0);
        assert_eq!(reading_counts(id, "мир", []), None);
        assert_eq!(reading_counts("russian", "мир", [id]), None);
    }
    let world = "concept:world";
    let peace = "concept:peace";
    assert_eq!(code_task_frequency("javascript"), 1093);
    assert_eq!(
        reading_counts("russian", "мира", [peace, world, peace]),
        Some(vec![10, 119, 10])
    );
    assert_eq!(reading_counts("russian", "мир", []), Some(vec![]));
    assert_eq!(reading_counts("russian", "мир", [world, "unknown"]), None);
    assert_eq!(reading_counts("russian", "unknown", [peace]), None);
}
