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

#[test]
fn nested_question_projections_and_profile_explanations() {
    let question = "What is the name of the owner of the account?";
    for (id, expected) in [
        ("json", "$.account.owner.name"),
        ("yaml", ".account.owner.name"),
        ("xml", "/account/owner/name/text()"),
        ("graphql", "query { account { owner { name } } }"),
        ("linq", "from item in account select item.owner.name"),
        (
            "sql",
            r#"SELECT json_extract("account", '$.owner.name') FROM "data";"#,
        ),
        (
            "rust",
            r#"fn answer_account_owner_name(get: impl Fn(&str, &str) -> String) -> String { get("account.owner", "name") }"#,
        ),
    ] {
        let source = questions::translate(question, "english", id, None).unwrap();
        assert_eq!(source.trim(), expected);
        assert_eq!(
            questions::translate(&source, id, "json", None).unwrap(),
            "$.account.owner.name\n"
        );
    }
    let deep = "account.a.b.c.d.e.f.userID";
    let original = format!("What is {deep}?");
    for id in languages()
        .into_iter()
        .map(|language| language.id)
        .chain(natural_languages().into_iter().map(|language| language.id))
    {
        let text = questions::translate(&original, "english", id, None).unwrap();
        assert_eq!(
            questions::translate(&text, id, "json", None).unwrap(),
            format!("$.{deep}\n"),
            "{id}"
        );
    }
    for api in ["model", "web", "program"] {
        let code = questions::translate(&original, "english", "typescript", Some(api)).unwrap();
        for language in natural_languages() {
            let id = language.id;
            let explanation = questions::translate(&code, "typescript", id, None).unwrap();
            assert_eq!(
                questions::translate(&explanation, id, "typescript", None).unwrap(),
                code,
                "{id}"
            );
        }
    }
}

#[test]
fn nested_lookup_rejects_inconsistent_paths_and_invalid_components() {
    let code =
        questions::translate("What is account.owner.name?", "english", "typescript", None).unwrap();
    for (from, to) in [
        ("owner:", "other:"),
        ("owner.name", "other.name"),
        ("account_owner", "account_other"),
    ] {
        assert!(
            questions::translate(&code.replace(from, to), "typescript", "python", None).is_err()
        );
    }
    for (id, source) in [
        ("graphql", "query { account { owner { name } }"),
        ("json", "$.account.constructor.name"),
        ("json", "$.account.prototype.name"),
        ("english", "What is a.b.c.d.e.f.g.h.i?"),
        ("english", "What is account..name?"),
    ] {
        assert!(questions::translate(source, id, "python", None).is_err());
    }
}

#[test]
fn explicit_argument_survives_an_explanation_as_first_target() {
    for source in [
        "Which CPU your machine has?",
        "What is account.owner.userID?",
    ] {
        for api in ["model", "program", "web"] {
            let python = questions::translate(source, "english", "python", Some(api)).unwrap();
            for language in natural_languages() {
                let id = language.id;
                let text = questions::translate(source, "english", id, Some(api)).unwrap();
                assert_eq!(
                    text,
                    questions::translate(&python, "python", id, None).unwrap(),
                    "{id}"
                );
                for target in ["javascript", "python", "typescript"] {
                    assert_eq!(
                        questions::translate(&text, id, target, None).unwrap(),
                        questions::translate(source, "english", target, Some(api)).unwrap(),
                        "{id} to {target} via {api}"
                    );
                }
            }
        }
    }
}

#[test]
fn selected_inputs_on_natural_return_and_incompatible_interfaces() {
    let cpu = "Which CPU your machine has?";
    let code = questions::translate(cpu, "english", "python", None).unwrap();
    let translator = Translator::new();
    let describe = |api: &str| {
        let options = Options::default().with_question_api(api).unwrap();
        translator.translate_with(&code, "python", "french", options)
    };
    assert_eq!(
        describe("os").unwrap(),
        questions::translate(&code, "python", "french", None).unwrap()
    );
    assert!(describe("os").unwrap().contains("Linux"));
    assert!(describe("web").unwrap().contains("HTTP"));
    assert!(
        describe("driver")
            .unwrap_err()
            .to_string()
            .contains("No driver binding")
    );
    assert!(
        questions::translate(cpu, "english", "jsonpath", Some("web"))
            .unwrap_err()
            .to_string()
            .contains("No web binding")
    );
    assert_eq!(
        questions::translate(cpu, "english", "jsonpath", Some("model")).unwrap(),
        "$.machine.cpu\n"
    );
}

#[test]
fn rebinding_projections_and_explaining_native_apis_before_code_generation() {
    let field = "What is account.owner.userID?";
    for dialect in ["json", "yaml", "xml", "graphql", "sql", "links", "linq"] {
        let projection = questions::translate(field, "english", dialect, None).unwrap();
        let text = questions::translate(&projection, dialect, "spanish", Some("web")).unwrap();
        assert_eq!(
            questions::translate(&text, "spanish", "python", None).unwrap(),
            questions::translate(field, "english", "python", Some("web")).unwrap(),
            "{dialect}"
        );
    }
    for (path, api) in [
        ("machine.cpu", "os"),
        ("machine.gpu", "driver"),
        ("machine.bios", "bios"),
        ("program.version", "program"),
    ] {
        let question = format!("What is {path}?");
        let code = questions::translate(&question, "english", "javascript", Some(api)).unwrap();
        assert_eq!(
            questions::translate(&question, "english", "english", Some(api)).unwrap(),
            questions::translate(&code, "javascript", "english", None).unwrap()
        );
    }
}
