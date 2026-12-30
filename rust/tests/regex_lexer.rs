//! Mirror of js/tests/regex-lexer.test.js.
use universal_translator::formal::{
    languages::language_syntax,
    lexer::{TokenType, tokenize},
};

#[test]
fn regex_spelling_and_spans() {
    for (id, literal) in [
        ("typescript", r"/[/]a\/b/iu"),
        ("javascript@es6", r"/[/]a\/b/iu"),
        ("elixir", r"~r/\A[a-z]+\z/u"),
    ] {
        let source = format!("pattern = {literal}");
        let tokens = tokenize(&source, &language_syntax(id).unwrap()).unwrap();
        assert_eq!(tokens[2].kind, TokenType::Regex);
        assert_eq!(tokens[2].value, literal);
        assert_eq!(tokens[2].raw_span, Some((10, source.len())));
    }
}

#[test]
fn division_comments_and_regex_after_return() {
    let tokens = tokenize(
        "obj.return /* / */ / x / 2; // /\nreturn /* / */ /abc/u.test(x)",
        &language_syntax("typescript").unwrap(),
    )
    .unwrap();
    assert_eq!(
        tokens
            .iter()
            .filter(|t| t.kind == TokenType::Symbol && t.value == "/")
            .count(),
        2
    );
    assert_eq!(
        tokens
            .iter()
            .filter(|t| t.kind == TokenType::Regex)
            .map(|t| t.value.as_str())
            .collect::<Vec<_>>(),
        ["/abc/u"]
    );
}

#[test]
fn unterminated_regex_start_line() {
    let error = tokenize(
        "\nconst r = /[a/\n/",
        &language_syntax("javascript").unwrap(),
    )
    .unwrap_err();
    assert_eq!(error.line, Some(2));
    assert!(error.message.contains("Unterminated regex literal /[a/"));
}
