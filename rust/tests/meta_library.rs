//! The standard library of the meta language: printing and lengths are
//! calls to library procedures in the general form of a meta program. The
//! JavaScript twin is the last suite of js/tests/meta-notation.test.js.

use universal_translator::Translator;
use universal_translator::meta::library::{STANDARD_PROCEDURES, generalize, specialize};
use universal_translator::meta::{Node, Value};

const SOURCE: &str = "const numbers = [3, 1, 2];\nconsole.log(numbers.length);\nprocess.stdout.write('no newline');\n";

fn statements(program: &Node) -> Vec<&Node> {
    program.node("main").expect("main").nodes("statements")
}

#[test]
fn writes_printing_and_lengths_as_calls_to_library_procedures() {
    let meta = Translator::new()
        .to_meta(SOURCE, "javascript")
        .expect("javascript");
    let general = generalize(meta);
    let calls: Vec<(&str, &str)> = statements(&general)
        .into_iter()
        .filter(|it| it.is("Evaluate"))
        .map(|it| {
            let call = it.node("expression").expect("call");
            (call.str("callee").unwrap(), call.str("library").unwrap())
        })
        .collect();
    assert_eq!(calls, [("print-line", "standard"), ("print", "standard")]);
    let length = statements(&general)[1]
        .node("expression")
        .and_then(|call| call.get("arguments"))
        .and_then(Value::as_list)
        .and_then(|it| it[0].as_node())
        .expect("length");
    assert_eq!(length.str("callee"), Some("length"));
    assert_eq!(length.str("type"), Some("integer"));
    let names: Vec<&str> = STANDARD_PROCEDURES.iter().map(|it| it.name).collect();
    assert_eq!(
        names,
        [
            "print-line",
            "print",
            "length",
            "print-error-line",
            "print-error"
        ]
    );
}

#[test]
fn collection_members_share_a_concept_and_preserve_their_signature() {
    let operations: serde_json::Value =
        serde_json::from_str(include_str!("../../data/collection-operations.json")).unwrap();
    for (name, definition) in operations.as_object().unwrap() {
        let arity = definition["arity"].as_u64().unwrap() as usize;
        let value = Node::new("CollectionCall")
            .with("operation", name.as_str())
            .with(
                "arguments",
                vec![Node::new("Name").with("name", "item"); arity],
            );
        let statement = Node::new("PrintError")
            .with("newline", true)
            .with("value", value);
        let shared = generalize(statement.clone());
        let call = shared.node("expression").unwrap();
        assert_eq!(call.str("callee"), Some("print-error-line"));
        assert_eq!(
            call.nodes("arguments")[0].str("callee"),
            Some(name.as_str())
        );
        assert_eq!(specialize(shared), statement);
    }
}

#[test]
fn reads_the_general_form_back_to_the_same_program() {
    let meta = Translator::new()
        .to_meta(SOURCE, "javascript")
        .expect("javascript");
    assert_eq!(specialize(generalize(meta.clone())), meta);
}

#[test]
fn translates_a_program_written_with_library_calls() {
    let call = Node::new("Call")
        .with("callee", "print-line")
        .with("library", "standard")
        .with("arguments", vec![Node::new("Text").with("value", "hi")]);
    let program = Node::new("Program").with(
        "main",
        Node::new("Block").with(
            "statements",
            vec![Node::new("Evaluate").with("expression", call)],
        ),
    );
    let translator = Translator::new();
    let python = translator
        .from_meta(&program, "python", None, Default::default())
        .expect("python");
    assert_eq!(python, "print(\"hi\")\n");
    let c = translator
        .from_meta(&program, "c", None, Default::default())
        .expect("c");
    assert!(c.contains("printf"), "{c}");
}

#[test]
fn keeps_calls_a_program_declares_itself() {
    let call = Node::new("Call")
        .with("callee", "print")
        .with("arguments", Vec::<Node>::new());
    assert_eq!(specialize(call.clone()), call);
}

#[test]
fn every_example_reads_back_and_writes_the_same_text() {
    let translator = Translator::new();
    let folder = concat!(env!("CARGO_MANIFEST_DIR"), "/examples/programs");
    let mut checked = 0;
    for entry in std::fs::read_dir(folder).expect("examples") {
        let path = entry.expect("entry").path();
        if path.extension().and_then(|it| it.to_str()) != Some("js") {
            continue;
        }
        let text = std::fs::read_to_string(&path).expect("read");
        let meta = translator.to_meta(&text, "javascript").expect("meta");
        assert_eq!(specialize(generalize(meta.clone())), meta, "{path:?}");
        let general = generalize(meta);
        for to in ["python", "c", "rust", "english"] {
            if !translator
                .unsupported_concepts(&text, "javascript", to, Default::default())
                .expect("the declined concepts")
                .is_empty()
            {
                // Declined by the support declarations: refused either way.
                assert!(
                    translator
                        .from_meta(&general, to, Some("javascript"), Default::default())
                        .is_err()
                );
                assert!(
                    translator
                        .translate(&text, "javascript", to, Default::default())
                        .is_err()
                );
                continue;
            }
            assert_eq!(
                translator
                    .from_meta(&general, to, Some("javascript"), Default::default())
                    .expect("from meta"),
                translator
                    .translate(&text, "javascript", to, Default::default())
                    .expect("translate"),
                "{path:?} -> {to}"
            );
        }
        checked += 1;
    }
    assert!(checked >= 18);
}

#[test]
fn nested_ontology_calls_preserve_their_meaning_and_source() {
    let translator = Translator::new();
    let source = "// π\r\nconsole.log(Math.abs(-7));\r\n";
    let parsed = translator.parse_meta(source, "javascript").unwrap();
    let raw = parsed
        .nodes("items")
        .last()
        .unwrap()
        .node("expression")
        .unwrap();
    assert_eq!(raw.str("callee"), Some("console.log"));
    let general = translator.generalize_meta(&parsed).unwrap();
    assert_eq!(
        universal_translator::reconstruct_concrete(general.concrete().unwrap()).unwrap(),
        source
    );
    let call = statements(&general)
        .last()
        .unwrap()
        .node("expression")
        .unwrap();
    assert_eq!(call.str("callee"), Some("print-line"));
    assert_eq!(call.layout().number("start"), Some(7.0));
    assert_eq!(
        call.nodes("arguments")[0].str("callee"),
        Some("absolute-value")
    );
    let target = translator
        .specialize_meta(&general, "python", Some("javascript"), Default::default())
        .unwrap();
    let text = translator
        .write_from(&target, "python", Some("javascript"))
        .unwrap();
    assert!(text.contains("print(abs(-7))"), "{text}");
    assert_eq!(
        specialize(general),
        translator.to_meta(source, "javascript").unwrap()
    );
}

#[test]
fn positional_members_require_an_explicit_library_and_exact_arity() {
    let user = Node::new("Call")
        .with("callee", "absolute-value")
        .with("arguments", vec![Node::new("Name").with("name", "x")]);
    assert_eq!(specialize(user.clone()), user);
    let invalid = user
        .with("library", "standard")
        .with("arguments", Vec::<Node>::new());
    assert_eq!(specialize(invalid.clone()), invalid);
}

#[test]
fn both_forms_preserve_concrete_text_across_all_registered_profiles() {
    use universal_translator::{Mode, reconstruct_concrete};
    let translator = Translator::new();
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../data/conformance/reference.json")).unwrap();
    let programs: serde_json::Value =
        serde_json::from_str(include_str!("../../data/conformance/portable.json")).unwrap();
    for profile in contract["profiles"].as_array().unwrap() {
        let language = profile.as_str().unwrap();
        let source = translator
            .translate(
                programs["output"].as_str().unwrap(),
                "javascript",
                language,
                Mode::default(),
            )
            .unwrap();
        let parsed = translator.parse_meta(&source, language).unwrap();
        let shared = translator.generalize_meta(&parsed).unwrap();
        for form in [&parsed, &shared] {
            assert_eq!(
                reconstruct_concrete(form.concrete().unwrap()).unwrap(),
                source,
                "{language}"
            );
        }
        let target = translator
            .specialize_meta(&shared, "python", Some(language), Default::default())
            .unwrap();
        assert_eq!(
            translator
                .write_from(&target, "python", Some(language))
                .unwrap(),
            translator
                .translate(&source, language, "python", Mode::default())
                .unwrap(),
            "{language}"
        );
    }
}
