// Keep the original tokens in the CST. Only a bare assignment in the
// position of a simple test can be an erroneous equality here.
use crate::formal::lexer::{Token, TokenType};

pub(super) fn recover(mut tokens: Vec<Token>) -> Vec<Token> {
    let mut repaired = false;
    for i in 0..tokens.len() {
        if tokens[i].kind != TokenType::Name
            || !matches!(tokens[i].value.as_str(), "if" | "elif" | "while")
        {
            continue;
        }
        let mut left = i + 1;
        while tokens.get(left).is_some_and(|t| t.value == "(") {
            left += 1;
        }
        if !tokens.get(left).is_some_and(|t| t.kind == TokenType::Name)
            || !tokens.get(left + 1).is_some_and(|t| t.value == "=")
            || !tokens.get(left + 2).is_some_and(|t| {
                matches!(
                    t.kind,
                    TokenType::Name | TokenType::Number | TokenType::Text
                )
            })
        {
            continue;
        }
        let mut end = left + 3;
        while tokens.get(end).is_some_and(|t| t.value == ")") {
            end += 1;
        }
        if tokens.get(end).is_some_and(|t| t.value == ":") && end - (left + 3) == left - i - 1 {
            tokens[left + 1].value = "==".to_owned();
            repaired = true;
        }
    }
    if repaired
        && tokens
            .windows(2)
            .any(|w| w[0].value == "print" && w[1].value == "(")
    {
        for i in 0..4 {
            let mut letters = *b"print";
            letters.swap(i, i + 1);
            let name = std::str::from_utf8(&letters).unwrap();
            let candidate =
                |idx: usize| tokens[idx].kind == TokenType::Name && tokens[idx].value == name;
            let occurrences = (0..tokens.len())
                .filter(|i| candidate(*i))
                .collect::<Vec<_>>();
            if occurrences.iter().all(|&j| {
                tokens.get(j + 1).is_some_and(|t| t.value == "(")
                    && (j == 0 || !matches!(tokens[j - 1].value.as_str(), "def" | "."))
            }) {
                for j in occurrences {
                    tokens[j].value = "print".to_owned();
                }
            }
        }
    }
    tokens
}
