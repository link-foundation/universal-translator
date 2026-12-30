use super::{GrammarError, Lexer, TokenType};

impl Lexer<'_> {
    // Comments and line breaks can occur on either side of division.
    fn expression_start(&self) -> bool {
        let mut tokens = self
            .tokens
            .iter()
            .rev()
            .filter(|token| !matches!(token.kind, TokenType::Comment | TokenType::Newline));
        let Some(previous) = tokens.next() else {
            return true;
        };
        match previous.kind {
            TokenType::Symbol => {
                !matches!(previous.value.as_str(), ")" | "]" | "}" | "++" | "--" | ".")
            }
            TokenType::Name => {
                tokens.next().is_none_or(|t| t.value != ".")
                    && matches!(
                        previous.value.as_str(),
                        "return"
                            | "throw"
                            | "case"
                            | "typeof"
                            | "void"
                            | "delete"
                            | "new"
                            | "yield"
                            | "await"
                            | "in"
                            | "instanceof"
                    )
            }
            _ => false,
        }
    }

    pub(super) fn regex_literal(&mut self) -> Result<bool, GrammarError> {
        let sigil = self.syntax.id == "elixir" && self.starts_with("~r/", self.index);
        if !(sigil
            || (self.at(0) == Some('/')
                && matches!(self.syntax.id, "javascript" | "typescript")
                && self.expression_start()))
        {
            return Ok(false);
        }
        let mut in_class = false;
        let mut escaped = false;
        let mut end = self.index + if sigil { 3 } else { 1 };
        while let Some(&ch) = self.source.get(end) {
            if matches!(ch, '\r' | '\n' | '\u{2028}' | '\u{2029}') {
                break;
            }
            if escaped {
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if !sigil && matches!(ch, '[' | ']') {
                in_class = ch == '[';
            } else if ch == '/' && !in_class {
                end += 1;
                while self
                    .source
                    .get(end)
                    .is_some_and(|&c| c.is_ascii_alphanumeric() || matches!(c, '_' | '$'))
                {
                    end += 1;
                }
                self.push(TokenType::Regex, &self.slice(self.index, end));
                self.index = end;
                return Ok(true);
            }
            end += 1;
        }
        // Preserve a trailing unmatched comment terminator for comment-only readers.
        if !sigil
            && self.index > 0
            && self.source[self.index - 1] == '*'
            && self.slice(self.index + 1, end).trim().is_empty()
        {
            return Ok(false);
        }
        Err(GrammarError::syntax(
            format!("Unterminated regex literal {}", self.slice(self.index, end)),
            self.line,
        ))
    }
}
