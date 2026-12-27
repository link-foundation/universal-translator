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

#[test]
fn edition_names_and_comment_spans_survive_line_and_token_readers() {
    use universal_translator::formal::versions::versions_of;
    use universal_translator::translator::machine_target_ids;
    let t = Translator::new();
    let ids = ["english", "russian", "sql", "pascal"]
        .into_iter()
        .chain(machine_target_ids())
        .map(str::to_owned)
        .chain(
            versions_of("javascript")
                .into_iter()
                .map(|v| format!("javascript@{}", v.version)),
        );
    for id in ids {
        let written = if id == "sql" {
            "-- π 😀\nSELECT age FROM people;".to_owned()
        } else {
            t.translate(
                "// π 😀\nconst value = 5;\nconsole.log(value + 2);\n",
                "javascript",
                &id,
                Mode::default(),
            )
            .unwrap()
        };
        let input = written
            .trim_end()
            .replace("\r\n", "\n")
            .replace('\n', "\r\n")
            + "\r\n\t \r\n";
        let meta = t.to_meta(&input, &id).unwrap();
        let syntax = meta.concrete().unwrap();
        assert_eq!(syntax.str("language"), Some(id.as_str()));
        assert_eq!(reconstruct_concrete(syntax).unwrap(), input, "{id}");
        let comments: Vec<_> = syntax
            .nodes("children")
            .into_iter()
            .filter(|c| {
                c.str("type") == Some("comment")
                    && c.str("text").is_some_and(|s| s.contains("π 😀"))
            })
            .collect();
        assert_eq!(comments.len(), 1, "{id}");
        let comment = comments[0];
        assert!(
            syntax
                .nodes("productions")
                .iter()
                .any(|p| p.str("concept") == Some("Comment")
                    && p.number("start").unwrap() <= comment.number("start").unwrap()
                    && p.number("end").unwrap() >= comment.number("end").unwrap()),
            "{id}"
        );
    }
}
