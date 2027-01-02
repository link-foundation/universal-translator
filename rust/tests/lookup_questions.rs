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

#[test]
fn localized_questions_retain_the_answering_interface() {
    for (language, processor, adapter, selector) in [
        (
            "spanish",
            "¿Qué procesador tiene tu equipo?",
            "¿Qué tarjeta gráfica tiene tu equipo?",
            "¿Cuál es el valor de user.idNumber?",
        ),
        (
            "german",
            "Welchen Prozessor hat dein Computer?",
            "Welche Grafikkarte hat dein Computer?",
            "Welchen Wert hat user.idNumber?",
        ),
        (
            "french",
            "Quel processeur équipe votre ordinateur ?",
            "Quelle carte graphique équipe votre ordinateur ?",
            "Quelle est la valeur de user.idNumber ?",
        ),
    ] {
        assert_eq!(
            questions::translate(selector, language, "jsonpath", None).unwrap(),
            "$.user.idNumber\n"
        );
        for (question, target, api, marker) in [
            (processor, "python", "os", "/proc/cpuinfo"),
            (processor, "javascript", "os", "Node.js"),
            (processor, "python", "web", "HTTP"),
            (processor, "python", "program", "API"),
            (processor, "python", "model", "machine.cpu"),
            (adapter, "python", "driver", "nvidia-smi"),
            (adapter, "graphql", "auto", "graphql"),
        ] {
            let code = questions::translate(question, language, target, Some(api)).unwrap();
            let explanation = questions::translate(&code, target, language, None).unwrap();
            assert!(explanation.contains(marker), "{explanation}");
            assert_eq!(
                questions::translate(&explanation, language, target, None).unwrap(),
                code
            );
            let modified = format!("{}!", explanation.trim_end());
            assert!(questions::translate(&modified, language, target, None).is_err());
        }
    }
}

#[test]
fn all_natural_profiles_keep_the_source_and_selector() {
    let mut examples = Vec::new();
    for api in ["model", "web", "program", "os"] {
        examples.push(("python", "machine.cpu", Some(api)));
    }
    examples.extend([
        ("javascript", "machine.cpu", None),
        ("python", "machine.gpu", None),
        ("python", "account.userID", Some("web")),
    ]);
    for id in ["json", "yaml", "xml", "graphql", "sql", "links", "linq"] {
        examples.push((id, "machine.cpu", None));
    }
    for (from, path, api) in examples {
        let source =
            questions::translate(&format!("What is {path}?"), "english", from, api).unwrap();
        let english = questions::translate(&source, from, "english", None).unwrap();
        for language in natural_languages() {
            let id = language.id;
            let explanation = questions::translate(&source, from, id, None).unwrap();
            assert_eq!(
                questions::translate(&explanation, id, from, None).unwrap(),
                source,
                "{id}"
            );
            assert_eq!(
                questions::translate(&explanation, id, "english", None).unwrap(),
                english,
                "{id}"
            );
        }
    }
}
