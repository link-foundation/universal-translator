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
    let roots =
        links_notation::parse_lino_to_links(include_str!("../../examples/scalar/functions.lino"))
            .unwrap();
    let [
        links_notation::LiNo::Link {
            id: Some(name),
            values,
        },
    ] = roots.as_slice()
    else {
        panic!("Expected a functions document");
    };
    assert_eq!(name, "functions");
    let sources = values
        .iter()
        .map(|sample| {
            let links_notation::LiNo::Link {
                id: Some(language),
                values: lines,
            } = sample
            else {
                panic!("Expected a named example");
            };
            let mut source = String::new();
            for line in lines {
                let links_notation::LiNo::Ref(text) = line else {
                    panic!("Expected one line")
                };
                if text != "blank-line" {
                    source.push_str(text);
                }
                source.push('\n');
            }
            (language.as_str(), source)
        })
        .collect::<std::collections::BTreeMap<_, _>>();
    assert_eq!(sources.len(), SCALAR_LANGUAGE_IDS.len());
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

#[test]
fn scalar_dialects_preserve_script_main_and_literal_interpolation_markers() {
    let t = Translator::new();
    for source in [
        "def main(x):\n    return x + 2\n\nprint(main(4))\n",
        "print(\"literal #{value} ${value}\")\n",
    ] {
        let meta = t.to_meta(source, "python").unwrap();
        for id in SCALAR_LANGUAGE_IDS {
            let code = t
                .from_meta(&meta, id, Some("python"), Mode::default())
                .unwrap();
            let back = t.to_meta(&code, id).unwrap();
            assert!(same_meaning(&meta, &back), "{id}: {code}");
        }
    }
    for id in ["ruby", "crystal"] {
        let meta = t
            .to_meta("def main(n)\n  n + 1\nend\nputs main(2)\n", id)
            .unwrap();
        let result = t
            .from_meta(&meta, "python", Some(id), Mode::default())
            .unwrap();
        assert!(result.contains("return n + 1"), "{id}: {result}");
    }
}
