use universal_translator::{Mode, Options, Translator, check_equivalence};

fn round_trip(source: &str) {
    let translator = Translator::new();
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    let sql = checked.translation;
    let read = check_equivalence(
        &translator,
        (&sql, "sql"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(read.equivalent);
}

fn rejected(source: &str) {
    assert!(
        Translator::new()
            .translate(source, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn fresh_scratch_storage_cannot_feed_back_across_iterations() {
    let source = "let cursor = 0; while (cursor < 3) { const scratch = [0]; scratch[0] = cursor + 1; cursor = scratch[0]; } console.log(cursor);";
    round_trip(source);
    let declaration = "const scratch = [0]; ";
    rejected(&format!("{declaration}{}", source.replace(declaration, "")));
}

#[test]
fn replacement_checks_current_text_vector_width_and_element_type() {
    let source = r#"let labels = [""]; for (let i = 0; i < 2; i++) { labels = ["a","b"]; console.log(labels[i]); labels = [""]; }"#;
    round_trip(source);
    rejected(&source.replace("[i]", "[i + 1]"));
    rejected(&source.replace(r#"["a","b"]"#, "[1,2]"));
}
