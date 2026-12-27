use universal_translator::Translator;

#[test]
fn keeps_separate_comment_tokens_for_program_notes_and_statement_notes() {
    let source = "Note: π 😀\r\n\t \nNote: 漢字 β\r\n\nCreate value_ with value 5.";
    let program = Translator::new().to_meta(source, "english").unwrap();
    let comments: Vec<_> = program
        .concrete()
        .unwrap()
        .nodes("children")
        .into_iter()
        .filter(|child| child.str("type") == Some("comment"))
        .map(|child| {
            (
                child.str("text").unwrap(),
                child.number("start").unwrap(),
                child.number("end").unwrap(),
            )
        })
        .collect();
    assert_eq!(
        comments,
        [("Note: π 😀", 0., 13.), ("Note: 漢字 β", 18., 33.)]
    );
}
