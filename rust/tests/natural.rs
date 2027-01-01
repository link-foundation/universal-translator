//! Controlled natural languages in Rust: every task in every language must
//! match the files under examples/programs/natural byte for byte, read back
//! to the same meaning and keep the rules of its controlled language. The
//! JavaScript twin is js/tests/natural.test.js.

use std::fs;
use std::path::{Path, PathBuf};

use universal_translator::Mode;
use universal_translator::natural::{
    check_description, check_text, natural_language, natural_language_ids, read_natural,
    semantic_primes,
};
use universal_translator::translator::{Translator, meaning_difference, natural_languages};

fn programs() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs")
}

/// Every task with a JavaScript program and a natural folder.
fn tasks() -> Vec<String> {
    let mut tasks: Vec<String> = fs::read_dir(programs().join("natural"))
        .expect("natural folder")
        .map(|entry| {
            entry
                .expect("entry")
                .file_name()
                .to_string_lossy()
                .into_owned()
        })
        .collect();
    tasks.sort();
    tasks
}

struct Text {
    task: String,
    language: String,
    path: PathBuf,
}

/// Every file natural/<task>/<task>.<language>.txt.
fn texts() -> Vec<Text> {
    let mut texts = Vec::new();
    for task in tasks() {
        let folder = programs().join("natural").join(&task);
        let mut files: Vec<PathBuf> = fs::read_dir(&folder)
            .expect("task folder")
            .map(|entry| entry.expect("entry").path())
            .collect();
        files.sort();
        for path in files {
            let file = path.file_name().unwrap().to_string_lossy().into_owned();
            let language = file
                .strip_prefix(&format!("{task}."))
                .and_then(|rest| rest.strip_suffix(".txt"))
                .expect("task.language.txt")
                .to_owned();
            texts.push(Text {
                task: task.clone(),
                language,
                path,
            });
        }
    }
    texts
}

#[test]
fn every_language_and_standard_is_described() {
    let ids = natural_language_ids();
    for id in [
        "english",
        "chinese",
        "hindi",
        "spanish",
        "french",
        "arabic",
        "bengali",
        "portuguese",
        "russian",
        "urdu",
        "indonesian",
        "german",
        "japanese",
        "marathi",
        "telugu",
        "turkish",
        "tamil",
        "vietnamese",
        "korean",
        "italian",
        "persian",
        "swahili",
        "tagalog",
        "thai",
        "polish",
        "ukrainian",
        "hausa",
        "hebrew",
        "gujarati",
        "punjabi",
        "dutch",
    ] {
        assert!(ids.contains(&id), "{id}");
    }
    for (id, label) in [
        (
            "english-asd-ste100",
            "ASD-STE100 Simplified Technical English",
        ),
        ("english-ace", "Attempto Controlled English"),
        ("english-gellish", "Gellish Formal English"),
        ("dutch-gellish", "Gellish Formeel Nederlands"),
        ("english-sbvr", "SBVR Structured English"),
        ("english-plain-language", "Plain language, ISO 24495-1"),
        ("minimal-english", "Minimal English"),
        ("minimal-french", "Minimal French"),
        ("minimal-polish", "Minimal Polish"),
        ("minimal-arabic", "Minimal Arabic"),
        ("minimal-bengali", "Minimal Bengali"),
        ("minimal-chinese", "Minimal Chinese"),
        ("minimal-dutch", "Minimal Dutch"),
        ("minimal-german", "Minimal German"),
        ("minimal-gujarati", "Minimal Gujarati"),
        ("minimal-hausa", "Minimal Hausa"),
        ("minimal-hebrew", "Minimal Hebrew"),
        ("minimal-hindi", "Minimal Hindi"),
        ("minimal-indonesian", "Minimal Indonesian"),
        ("minimal-italian", "Minimal Italian"),
        ("minimal-japanese", "Minimal Japanese"),
        ("minimal-korean", "Minimal Korean"),
        ("minimal-marathi", "Minimal Marathi"),
        ("minimal-persian", "Minimal Persian"),
        ("minimal-portuguese", "Minimal Portuguese"),
        ("minimal-punjabi", "Minimal Punjabi"),
        ("minimal-russian", "Minimal Russian"),
        ("minimal-spanish", "Minimal Spanish"),
        ("minimal-swahili", "Minimal Swahili"),
        ("minimal-tagalog", "Minimal Tagalog"),
        ("minimal-tamil", "Minimal Tamil"),
        ("minimal-telugu", "Minimal Telugu"),
        ("minimal-thai", "Minimal Thai"),
        ("minimal-turkish", "Minimal Turkish"),
        ("minimal-ukrainian", "Minimal Ukrainian"),
        ("minimal-urdu", "Minimal Urdu"),
        ("minimal-vietnamese", "Minimal Vietnamese"),
        ("english-e-prime", "E-Prime"),
        ("english-basic-english", "Basic English"),
        ("english-special-english", "VOA Special English"),
        ("english-globish", "Globish"),
        ("english-british", "English (British)"),
    ] {
        let language = natural_language(id).unwrap();
        assert!(language.label.contains(label), "{id}: {}", language.label);
    }
    assert_eq!(
        natural_language("english").unwrap().profile.as_deref(),
        Some("cnl-default")
    );
    assert!(
        natural_language("english-ace")
            .unwrap()
            .label
            .contains("Attempto Controlled English")
    );
    assert_eq!(
        natural_language("english-ace").unwrap().base.as_deref(),
        Some("english")
    );
    assert_eq!(natural_languages().len(), ids.len());
}

#[test]
fn lists_the_65_semantic_primes_with_english_exponents() {
    let primes = semantic_primes().unwrap();
    assert_eq!(primes.len(), 65);
    for prime in primes {
        assert!(
            prime
                .exponents
                .get("english")
                .is_some_and(|words| !words.is_empty()),
            "{}",
            prime.prime
        );
        assert!(!prime.category.is_empty(), "{}", prime.prime);
    }
}

#[test]
fn keeps_the_rules_of_every_language_description() {
    for id in natural_language_ids() {
        assert_eq!(check_description(id).unwrap(), Vec::<String>::new(), "{id}");
    }
}

#[test]
fn every_task_in_every_natural_language() {
    let translator = Translator::new();
    let texts = texts();
    assert_eq!(texts.len(), tasks().len() * natural_language_ids().len());
    let mut failures = Vec::new();
    let mut current: Option<(String, universal_translator::meta::Node)> = None;
    for Text {
        task,
        language,
        path,
    } in &texts
    {
        if current.as_ref().is_none_or(|(name, _)| name != task) {
            let source = fs::read_to_string(programs().join(format!("{task}.js")))
                .expect("JavaScript program");
            current = Some((
                task.clone(),
                translator.to_meta(&source, "javascript").unwrap(),
            ));
        }
        let meta = &current.as_ref().unwrap().1;
        let expected = fs::read_to_string(path).unwrap();
        match translator.from_meta(meta, language, None, Mode::default()) {
            Ok(text) if text == expected => {}
            Ok(text) => failures.push(format!(
                "{task} {language}: written differently\n--- expected\n{expected}--- actual\n{text}"
            )),
            Err(error) => failures.push(format!("{task} {language}: {error}")),
        }
        // The translator types what the sentences read: prose has one
        // division, which the operand types make real or whole again.
        match translator.to_meta(&expected, language) {
            Ok(back) => {
                if let Some(difference) = meaning_difference(meta, &back) {
                    failures.push(format!("{task} {language}: read back {difference}"));
                }
            }
            Err(error) => failures.push(format!("{task} {language}: {error}")),
        }
        match check_text(&expected, language) {
            Ok(problems) if problems.is_empty() => {}
            Ok(problems) => failures.push(format!("{task} {language}: {problems:?}")),
            Err(error) => failures.push(format!("{task} {language}: {error}")),
        }
    }
    assert!(
        failures.is_empty(),
        "{} failures:\n{}",
        failures.len(),
        failures.join("\n")
    );
}

#[test]
fn spells_a_real_past_1e21_with_its_exponent_and_reads_it_back() {
    let translator = Translator::new();
    let program = "const x = 1e21;\nconsole.log(x / 1e-7);\n";
    let words = translator
        .translate(program, "javascript", "english", Mode::default())
        .unwrap();
    assert!(words.contains("1e+21"), "{words}");
    assert!(words.contains("1e-7"), "{words}");
    assert!(!words.contains(".0"), "{words}");
    assert_eq!(
        meaning_difference(
            &translator.to_meta(&words, "english").unwrap(),
            &translator.to_meta(program, "javascript").unwrap()
        ),
        None
    );
}

#[test]
fn translates_between_words_and_programming_languages() {
    let translator = Translator::new();
    let words = translator
        .translate(
            "console.log(\"Hi\");",
            "javascript",
            "english",
            Mode::default(),
        )
        .unwrap();
    let python = translator
        .translate(&words, "english", "python", Mode::default())
        .unwrap();
    assert!(python.contains("print(\"Hi\")"), "{python}");
    let source = fs::read_to_string(programs().join("factorial.js")).unwrap();
    let spanish = translator
        .translate(&source, "javascript", "spanish", Mode::default())
        .unwrap();
    assert!(spanish.contains("factorial"), "{spanish}");
    assert_eq!(
        meaning_difference(
            &translator.to_meta(&spanish, "spanish").unwrap(),
            &translator.to_meta(&source, "javascript").unwrap()
        ),
        None
    );
    let error = translator
        .from_meta_with(
            &translator.to_meta(&source, "javascript").unwrap(),
            "english",
            None,
            universal_translator::Options {
                mode: Mode::default(),
                common_library: true,
                ..Default::default()
            },
        )
        .unwrap_err();
    assert!(
        error
            .message
            .contains("Natural languages have no common library")
    );
}

#[test]
fn limits_sentence_length_asd_ste100() {
    let long = format!("Write {}.", vec!["x"; 25].join(" plus "));
    let problems = check_text(&long, "english-asd-ste100").unwrap();
    assert!(problems.join(",").contains("words"), "{problems:?}");
}

#[test]
fn forbids_forms_of_to_be_e_prime() {
    let problems = check_text("If x is 0, do this:", "english-e-prime").unwrap();
    assert!(
        problems.join(",").contains("forbidden \"is\""),
        "{problems:?}"
    );
}

#[test]
fn forbids_shall_plain_language() {
    let problems = check_text("The total shall be 0.", "english-plain-language").unwrap();
    assert!(
        problems.join(",").contains("forbidden \"shall\""),
        "{problems:?}"
    );
}

#[test]
fn requires_an_allowed_first_word_ace() {
    let problems = check_text("Perhaps write x.", "english-ace").unwrap();
    assert!(
        problems.join(",").contains("starts with \"Perhaps\""),
        "{problems:?}"
    );
}

#[test]
fn rejects_sentences_outside_the_grammar() {
    let error = read_natural("Dance with the moon.", "english").unwrap_err();
    assert!(error.contains("No sentence template matches"), "{error}");
    let error = read_natural("Otherwise, do this:\n  Do nothing.\n", "english").unwrap_err();
    assert!(error.contains("Otherwise without a condition"), "{error}");
}

#[test]
fn distinguishes_a_neutral_name_from_another_names_localized_spelling() {
    let translator = Translator::new();
    let program = "const digits = 7; const digit = 3; const lastDigit = digit; console.log(digits - lastDigit);";
    for language in ["indonesian", "minimal-indonesian"] {
        let words = translator
            .translate(program, "javascript", language, Mode::default())
            .unwrap();
        assert_eq!(
            meaning_difference(
                &translator.to_meta(program, "javascript").unwrap(),
                &translator.to_meta(&words, language).unwrap()
            ),
            None,
            "{words}"
        );
    }
}

#[test]
fn literal_names_single_interpolation_and_array_growth() {
    let translator = Translator::new();
    for source in [
        "const dog = 1; const Dog = 2; const DOG = 4; const Δ = 3; console.log(dog + Dog + DOG + Δ);",
        "let n = 2; const text = `${n + 3}`; console.log(text);",
        "const data = []; data.push(1 + 2); data.push(data[0]); console.log(data.length);",
        "const heads = [0]; const documents = [3]; console.log(documents[heads[0]]);",
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        for language in natural_language_ids() {
            let written = translator
                .translate(source, "javascript", language, Mode::default())
                .unwrap();
            let problems = check_text(&written, language).unwrap();
            assert!(problems.is_empty(), "{language}: {problems:?}");
            let read = translator.to_meta(&written, language).unwrap();
            assert_eq!(
                meaning_difference(&expected, &read),
                None,
                "{language}: {written}"
            );
        }
    }
}

#[test]
fn function_references_nested_calls_and_captured_names() {
    let translator = Translator::new();
    for source in [
        "function compose(f, g) { return (x) => f(g(x)); } function inc(x) { return x + 1; } console.log(compose(inc, inc)(4));",
        "const add = (x, y) => x + y; const get = () => add(3, 5); console.log(get());",
        "function ping() { console.log(2); } function act(f) { f(); } act(ping);",
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        for language in natural_language_ids() {
            let written = translator
                .translate(source, "javascript", language, Mode::default())
                .unwrap();
            let problems = check_text(&written, language).unwrap();
            assert!(problems.is_empty(), "{language}: {problems:?}");
            let read = translator.to_meta(&written, language).unwrap();
            assert_eq!(
                meaning_difference(&expected, &read),
                None,
                "{language}: {written}"
            );
        }
    }
    let source =
        "function twice(f) { f(); f(); } twice(() => { console.log(1); console.log(2); });";
    let err = translator
        .translate(source, "javascript", "english", Mode::default())
        .unwrap_err();
    assert!(err.to_string().contains("statement-closure"), "{err}");
}

#[test]
fn reads_independent_hebrew_greetings() {
    let translator = Translator::new();
    let expected = translator.to_meta("print(\"שלום\")", "python").unwrap();
    for (id, source) in [
        ("hebrew", "הדפס «שלום» ואז עבור לשורה חדשה."),
        ("minimal-hebrew", "אמור «שלום» בשורה אחת."),
    ] {
        let actual = translator.to_meta(source, id).unwrap();
        assert_eq!(meaning_difference(&expected, &actual), None, "{id}");
    }
}

#[test]
fn class_parameters_are_distinct_from_member_names_in_every_language() {
    let translator = Translator::new();
    let source = "class Jar {
  constructor(size) { this.count = size; }
  grow(step) { this.count = this.count + step; }
  value() { return this.count; }
}
const box = new Jar(8);
box.grow(2);
console.log(box.value());";
    let expected = translator.to_meta(source, "javascript").unwrap();
    for language in natural_language_ids() {
        let words = translator
            .translate(source, "javascript", language, Mode::default())
            .unwrap();
        let read = translator.to_meta(&words, language).unwrap();
        assert_eq!(
            meaning_difference(&expected, &read),
            None,
            "{language}: {words}"
        );
    }
    let words = translator
        .translate(source, "javascript", "english", Mode::default())
        .unwrap();
    assert!(words.contains("“Jar”"));
    assert!(
        translator
            .to_meta(&words.replacen("“Jar”", "“not a name”", 1), "english")
            .is_err()
    );
    let missing = words
        .lines()
        .filter(|line| !line.contains("object-field"))
        .collect::<Vec<_>>()
        .join("\n");
    assert!(translator.to_meta(&missing, "english").is_err());
}

#[test]
fn every_controlled_traversal_and_arithmetic_update_keeps_the_profile_rules() {
    for id in natural_language_ids() {
        let language = natural_language(id).unwrap();
        for key in ["increase", "decrease", "for-each"] {
            let variants = language.templates.get(key).unwrap();
            assert!(!variants.is_empty(), "{id}/{key}");
            for variant in variants {
                let mut source = variant
                    .replace("{name}", "x")
                    .replace("{value}", "2")
                    .replace("{variable}", "x")
                    .replace("{array}", "xs");
                if key == "for-each" {
                    source.push_str(&language.block_end);
                    source.push_str("\n  ");
                    source.push_str(
                        &language.templates.get("print-line").unwrap()[0].replace("{value}", "x"),
                    );
                }
                source.push_str(&language.sentence_end);
                assert!(
                    check_text(&source, id).unwrap().is_empty(),
                    "{id}: {source}"
                );
                let program = read_natural(&source, id).unwrap();
                let statement = program.node("main").unwrap().nodes("statements")[0];
                if key == "for-each" {
                    assert!(statement.is("ForEach"), "{id}: {source}");
                    assert_eq!(statement.node("array").unwrap().str("name"), Some("xs"));
                } else {
                    assert!(statement.is("Assignment"), "{id}: {source}");
                    let operator = if key == "increase" { "add" } else { "subtract" };
                    assert_eq!(
                        statement.node("value").unwrap().str("operator"),
                        Some(operator)
                    );
                }
            }
        }
    }
}

#[test]
fn nested_powers_and_unary_minus_in_every_natural_profile() {
    let translator = Translator::new();
    let source = "const base = 2; console.log((base ** 3) ** 4); console.log(base ** (3 ** 4)); console.log(-(base ** 3)); console.log((-base) ** 3);";
    let meta = translator.to_meta(source, "javascript").unwrap();
    for id in natural_language_ids() {
        let output = translator
            .from_meta(&meta, id, None, Mode::default())
            .unwrap();
        let actual = translator.to_meta(&output, id).unwrap();
        assert!(
            meaning_difference(&meta, &actual).is_none(),
            "{id}: {output}"
        );
    }
}

#[test]
fn true_division_of_integers_remains_distinct_from_truncation() {
    let translator = Translator::new();
    let source = "const base = 7; console.log(base / 2); console.log(Math.trunc(base / 2));";
    let meta = translator.to_meta(source, "javascript").unwrap();
    for id in natural_language_ids() {
        let output = translator
            .from_meta(&meta, id, None, Mode::default())
            .unwrap();
        let actual = translator.to_meta(&output, id).unwrap();
        assert!(
            meaning_difference(&meta, &actual).is_none(),
            "{id}: {output}"
        );
    }
}

#[test]
fn adapts_program_titles_to_and_from_controlled_languages() {
    let translator = Translator::new();
    let bash =
        fs::read_to_string(programs().join("translated/loops-foreach/loops-foreach.sh")).unwrap();
    let meta = translator.to_meta(&bash, "bash").unwrap();
    for id in natural_language_ids() {
        let words = translator
            .from_meta(&meta, id, Some("bash"), Mode::default())
            .unwrap();
        let label = &natural_language(id).unwrap().label;
        assert!(
            words.contains(&format!("Loops/Foreach in {label}:")),
            "{words}"
        );
    }
    let words = translator
        .translate(&bash, "bash", "spanish", Mode::default())
        .unwrap();
    assert!(words.contains("Nota: Loops/Foreach in Spanish:"));
    for (to, label) in [("english", "English"), ("python", "Python")] {
        let result = translator
            .translate(&words, "spanish", to, Mode::default())
            .unwrap();
        assert!(
            result.contains(&format!("Loops/Foreach in {label}:")),
            "{result}"
        );
    }
    let literal = translator
        .translate(&bash, "bash", "spanish", Mode::Literal)
        .unwrap();
    assert!(literal.contains("Loops/Foreach in Bash:"));
    assert_eq!(
        translator
            .from_meta(&meta, "spanish", None, Mode::default())
            .unwrap(),
        literal
    );
    let stripped = translator
        .translate(&bash, "bash", "spanish", Mode::SameEffect)
        .unwrap();
    assert!(!stripped.contains("Loops/Foreach"));
    assert!(stripped.contains("Crear números"));
}

#[test]
fn language_references_are_scoped_to_comments_and_whole_labels() {
    let translator = Translator::new();
    let code = "// Language: JavaScript\n// In  JavaScript, compare with JavaScript and code in JavaScriptCore.\nconsole.log(\"in JavaScript\");";
    let words = translator
        .translate(code, "javascript@es5", "spanish", Mode::default())
        .unwrap();
    assert!(words.contains("Language: Spanish"));
    assert!(words.contains("In  Spanish, compare with JavaScript and code in JavaScriptCore."));
    assert!(words.contains("«in JavaScript»"));
    let comment = "// Program in C, also in C++ and in C#\n";
    let words = translator
        .translate(comment, "c", "english", Mode::default())
        .unwrap();
    assert!(words.contains("Program in English, also in C++ and in C#"));
}
