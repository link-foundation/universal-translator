use universal_translator::translator::{languages, natural_languages};
use universal_translator::{Mode, Options, Translator, questions};

#[test]
fn lookup_targets_and_explanations() {
    let translator = Translator::new();
    for question in [
        "Which CPU your machine has?",
        "Which GPU your machine has?",
        "What is account.name?",
    ] {
        let meta = translator.to_meta(question, "english").unwrap();
        for id in languages()
            .into_iter()
            .map(|language| language.id)
            .chain(natural_languages().into_iter().map(|language| language.id))
        {
            let code = translator
                .from_meta(&meta, id, Some("english"), Mode::default())
                .unwrap();
            let english = translator
                .translate(&code, id, "english", Mode::default())
                .unwrap();
            assert!(english.contains(question), "{id}: {english}");
        }
    }
}

#[test]
fn lookup_api_selection_and_query_readback() {
    let cpu = "Which CPU your machine has?";
    let model = questions::translate(cpu, "english", "python", Some("model")).unwrap();
    let translator = Translator::new();
    let options = Options::default().with_question_api("model").unwrap();
    assert!(Options::default().with_question_api("unknown").is_err());
    let meta = translator.to_meta(cpu, "english").unwrap();
    assert_eq!(
        translator
            .from_meta_with(&meta, "python", Some("english"), options)
            .unwrap(),
        model
    );
    assert_eq!(
        translator
            .translate_fragment(cpu, "english", "python", options)
            .unwrap(),
        model
    );
    assert_eq!(
        translator
            .translate_partial(cpu, "english", "python", options, true)
            .unwrap()
            .text,
        model
    );
    assert_eq!(
        questions::translate("$.machine.cpu", "json", "python", None).unwrap(),
        model
    );
    assert!(model.contains("data[\"machine\"][\"cpu\"]"));
    assert_eq!(
        questions::translate(&model, "python", "json", None).unwrap(),
        "$.machine.cpu\n"
    );
    let source = questions::translate(cpu, "english", "javascript", None).unwrap();
    assert!(source.contains("cpus()[0]?.model"));
    assert!(
        questions::translate(&source, "javascript", "english", None)
            .unwrap()
            .contains("logical CPUs")
    );
    assert!(
        questions::translate(
            &source.replace("model", "other"),
            "javascript",
            "english",
            None
        )
        .is_err()
    );
    assert!(questions::translate(cpu, "english", "rust", Some("web")).is_err());
}

#[test]
fn typescript_uses_the_node_system_bindings_and_typed_getters() {
    for question in [
        "What is the program version?",
        "What is your operating system?",
        "What is the BIOS version of your machine?",
    ] {
        let expected = questions::translate(question, "english", "javascript", None).unwrap();
        let code = questions::translate(question, "english", "typescript", None).unwrap();
        assert_eq!(code, expected);
        assert!(
            questions::translate(&code, "typescript", "english", None)
                .unwrap()
                .contains(question)
        );
    }
    let getter = questions::translate(
        "What is account.name?",
        "english",
        "typescript",
        Some("program"),
    )
    .unwrap();
    assert!(getter.contains("api: { account: { name(): string } }"));
    let explanation = questions::translate(&getter, "typescript", "english", None).unwrap();
    assert_eq!(
        questions::translate(&explanation, "english", "typescript", None).unwrap(),
        getter
    );
}

#[test]
fn live_query_fragments() {
    let translator = Translator::new();
    for target in ["json", "yaml", "xml", "graphql", "links", "linq"] {
        let question = "Which GPU your machine has?";
        let query = translator
            .translate_partial(question, "english", target, Options::default(), true)
            .unwrap();
        let explanation = translator
            .translate_fragment(&query.text, target, "english", Options::default())
            .unwrap();
        assert!(explanation.contains(question), "{target}: {explanation}");
    }
}
