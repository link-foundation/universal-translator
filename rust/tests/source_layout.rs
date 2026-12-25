use universal_translator::{Mode, Translator, reconstruct_concrete};

#[test]
fn concrete_and_sequence_views_preserve_source_and_meaning() {
    let source =
        "// π\r\nconst x = 1;\r\nfunction plus(a) { return a + 1; }\r\nconsole.log(plus(x));\r\n";
    let translator = Translator::new();
    let program = translator.to_meta(source, "javascript").unwrap();
    assert_eq!(
        reconstruct_concrete(program.concrete().unwrap()).unwrap(),
        source
    );
    let function = program.nodes("functions")[0];
    assert!(function.layout().number("start").is_some());
    let ret = function.node("body").unwrap().nodes("statements")[0];
    assert_eq!(
        ret.node("value")
            .unwrap()
            .layout()
            .nodes("references")
            .len(),
        2
    );
    let sequence = program.to_sequence();
    let fields: Vec<_> = sequence
        .nodes("items")
        .into_iter()
        .filter_map(|item| item.str("field"))
        .collect();
    assert_eq!(
        fields,
        [
            "main.statements",
            "main.statements",
            "functions",
            "main.statements"
        ]
    );
    assert_eq!(sequence.to_dictionary(), program);
    let write = |node| {
        translator
            .from_meta(node, "python", Some("javascript"), Mode::default())
            .unwrap()
    };
    assert_eq!(write(&program), write(&sequence));
    assert!(program.to_ast().concrete().is_none());
}
