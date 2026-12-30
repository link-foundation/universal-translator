use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn scalar_selections_preserve_fields_and_timing() {
    let translator = Translator::new();
    for id in ["blood", "crystal", "elixir", "kova", "rattle"] {
        for (source, from, key) in [
            ("-- Selection\nSELECT age FROM people;", "sql", "age"),
            (
                "from person in people select person.Name;",
                "csharp",
                "Name",
            ),
        ] {
            let code = translator
                .translate(source, from, id, Mode::default())
                .unwrap();
            let check = |target: &str| {
                check_equivalence(
                    &translator,
                    (source, from),
                    (Some(target), id),
                    Options::default(),
                )
                .unwrap()
                .equivalent
            };
            if id == "rattle" {
                assert!(
                    translator
                        .to_meta(&code, id)
                        .unwrap()
                        .node("rattle")
                        .is_none()
                );
            }
            assert!(check(&code), "{id}: {code}");
            assert!(!check(&code.replace(&format!("\"{key}\""), "\"other\"")));
        }
        assert!(
            translator
                .translate(
                    "SELECT age FROM people WHERE age > 18;",
                    "sql",
                    id,
                    Mode::default()
                )
                .is_err()
        );
    }
}

#[path = "scalar_selections/dynamic_truth.rs"]
mod dynamic_truth;

#[path = "scalar_selections/abstract_text_comparison.rs"]
mod abstract_text_comparison;
