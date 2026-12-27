use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn ranges_snapshot_sql_fields_and_read_linq_fields_on_demand() {
    let translator = Translator::new();
    for (to, snapshot, deferred) in [
        ("nim", "result.add(", "yield record_"),
        ("d", "return view.array;", "return view;"),
    ] {
        for (source, from, key) in [
            ("SELECT title FROM books AS book;", "sql", "title"),
            ("from entry in books select entry.Title;", "csharp", "Title"),
        ] {
            let output = translator
                .translate(source, from, to, Mode::default())
                .unwrap();
            let equivalent = |code: &str| {
                check_equivalence(
                    &translator,
                    (source, from),
                    (Some(code), to),
                    Options::default(),
                )
                .is_ok_and(|check| check.equivalent)
            };
            assert!(equivalent(&output), "{output}");
            assert_eq!(output.contains(snapshot), from == "sql");
            assert_eq!(output.contains(deferred), from == "csharp");
            let field = format!("\"{key}\"");
            for changed in [
                output.replace(&field, "\"price\""),
                output.replacen("table_books", "table_other", 1),
                output.replacen("record_", "other_", 1),
                output.replace(&field, "field()"),
            ] {
                assert!(!equivalent(&changed), "{changed}");
            }
        }
        for source in [
            "SELECT title FROM books WHERE price > 5;",
            "SELECT title, price FROM books;",
        ] {
            assert!(
                translator
                    .translate(source, "sql", to, Mode::default())
                    .is_err()
            );
        }
    }
}
