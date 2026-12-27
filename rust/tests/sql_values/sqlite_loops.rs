use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn closed_loops_round_trip_through_sqlite() {
    let translator = Translator::new();
    for (file, from) in [
        ("hand-written/fizz-buzz.pl", "perl"),
        ("hand-written/fizz-buzz.rb", "ruby"),
        ("hand-written/greatest-common-divisor.py", "python"),
        ("hand-written/sum-of-squares.go", "go"),
        ("independent/repeat-a-string.py", "python"),
    ] {
        let path = format!("{}/examples/programs/{file}", env!("CARGO_MANIFEST_DIR"));
        let source = std::fs::read_to_string(path).unwrap();
        let report = check_equivalence(
            &translator,
            (&source, from),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{file} {:?}", report.differences);
    }
}

#[test]
fn repetition_forwarding_preserves_parameter_order_and_effects() {
    let translator = Translator::new();
    let source =
        "def copies(n, token):\n    return token * n\n\nprint(copies(2, 'ab'))\nprint(3 * 'z')\n";
    let report = check_equivalence(
        &translator,
        (source, "python"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(
        translator
            .translate(
                &source.replace("return", "print(token)\n    return"),
                "python",
                "sql",
                Mode::Literal
            )
            .is_err()
    );
}
