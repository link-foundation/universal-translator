use universal_translator::formal::{
    languages::{SCALAR_LANGUAGE_IDS, language_syntax},
    parser::parse_program,
};
use universal_translator::meta::same_meaning;
use universal_translator::translator::languages;
use universal_translator::{Mode, Translator, reconstruct_concrete};

#[test]
fn scalar_sources_keep_their_concrete_syntax_and_meaning() {
    let t = Translator::new();
    let expected = t
        .to_meta(
            "function add(a, b) { return a + b; }\nconsole.log(add(13, 9));\n",
            "javascript",
        )
        .unwrap();
    let sources: std::collections::BTreeMap<String, String> =
        serde_json::from_str(include_str!("../../examples/scalar/functions.json")).unwrap();
    assert_eq!(
        languages()
            .iter()
            .filter(|l| l.scalar)
            .map(|l| l.id)
            .collect::<Vec<_>>(),
        SCALAR_LANGUAGE_IDS
    );
    for id in SCALAR_LANGUAGE_IDS {
        let source = &sources[id];
        let tree = parse_program(source, &language_syntax(id).unwrap()).unwrap();
        assert_eq!(
            reconstruct_concrete(tree.node("syntax").unwrap()).unwrap(),
            source.as_str()
        );
        let meta = t.to_meta(source, id).unwrap();
        assert!(same_meaning(&expected, &meta), "{id}: {meta:?}");
    }
}

#[test]
fn scalar_values_and_nested_calls_round_trip() {
    let t = Translator::new();
    for text in [
        "print(\"שלום\")\n",
        "print(True)\n",
        "def square(n):\n    return n * n\n\nvalue = 3\nprint(square(square(value)))\n",
    ] {
        let meta = t.to_meta(text, "python").unwrap();
        for id in SCALAR_LANGUAGE_IDS {
            let code = t
                .from_meta(&meta, id, Some("python"), Mode::ContextDependent)
                .unwrap();
            let back = t.to_meta(&code, id).unwrap();
            assert!(same_meaning(&meta, &back), "{id}: {code}");
        }
    }
}
