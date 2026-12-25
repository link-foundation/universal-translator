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
