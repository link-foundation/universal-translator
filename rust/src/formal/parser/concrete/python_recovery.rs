// Keep the original tokens in the CST. Only a bare assignment in the
// position of a simple test can be an erroneous equality here.
use crate::formal::lexer::{Token, TokenType};

pub(super) fn recover(mut tokens: Vec<Token>) -> Vec<Token> {
    let mut tests = Vec::new();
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
            tests.push(end);
        }
    }
    if !tests.is_empty() {
        repair_print_calls(&mut tokens, tests);
    }
    tokens
}

fn repair_print_calls(tokens: &mut [Token], tests: Vec<usize>) {
    let mut names = std::collections::HashSet::new();
    for (i, token) in tokens.iter().enumerate() {
        if token.kind == TokenType::Name
            && (tokens.get(i + 1).is_none_or(|t| t.value != "(")
                || (i > 0 && tokens[i - 1].value == "def"))
        {
            names.insert(token.value.clone());
        }
    }
    if names.contains("print") {
        return;
    }
    // Only a matching call in the opposite branch is evidence for a typo.
    for colon in tests {
        let Some((first, end)) = branch_call(tokens, colon) else {
            continue;
        };
        if !tokens.get(end).is_some_and(|t| t.value == "else") {
            continue;
        }
        let Some((second, _)) = branch_call(tokens, end + 1) else {
            continue;
        };
        let candidate = match (tokens[first].value.as_str(), tokens[second].value.as_str()) {
            ("print", _) => second,
            (_, "print") => first,
            _ => continue,
        };
        let name = &mut tokens[candidate].value;
        if !names.contains(name.as_str())
            && (0..4).any(|i| {
                let mut letters = *b"print";
                letters.swap(i, i + 1);
                name.as_bytes() == letters
            })
        {
            *name = "print".to_owned();
        }
    }
}

// Return the callee and the token following a single direct call suite.
fn branch_call(tokens: &[Token], colon: usize) -> Option<(usize, usize)> {
    let start = colon + 3;
    if tokens.get(colon)?.value != ":"
        || tokens.get(colon + 1)?.kind != TokenType::Newline
        || tokens.get(colon + 2)?.kind != TokenType::Indent
        || tokens.get(start)?.kind != TokenType::Name
        || tokens.get(start + 1)?.value != "("
    {
        return None;
    }
    let mut depth = 1;
    for (i, token) in tokens.iter().enumerate().skip(start + 2) {
        match (token.kind, token.value.as_str()) {
            (TokenType::Newline, _) => break,
            (TokenType::Symbol, "(") => depth += 1,
            (TokenType::Symbol, ")") => {
                depth -= 1;
                if depth == 0 {
                    return (tokens.get(i + 1)?.kind == TokenType::Newline
                        && tokens.get(i + 2)?.kind == TokenType::Dedent)
                        .then_some((start, i + 3));
                }
            }
            _ => {}
        }
    }
    None
}
