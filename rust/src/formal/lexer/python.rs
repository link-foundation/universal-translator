//! Python plain and raw strings. Delimiters follow the same scanning rules,
//! even when backslashes are preserved in the resulting text.

use super::{GrammarError, InterpolationStyle, Lexer, TokenType, read_quoted};

impl Lexer<'_> {
    pub(super) fn python_literal(&mut self) -> Result<bool, GrammarError> {
        let prefix = self.at(0).filter(|c| matches!(c, 'r' | 'R' | 'u' | 'U'));
        let offset = usize::from(prefix.is_some());
        let Some(quote @ ('\'' | '"')) = self.at(offset) else {
            return Ok(false);
        };
        let start = self.index + offset;
        let (raw, end) = read_quoted(&self.source, start, quote, self.line, false, true, false)?;
        let normalized = raw.replace("\r\n", "\n").replace('\r', "\n");
        let value = if matches!(prefix, Some('r' | 'R')) {
            normalized
        } else {
            python_text(&normalized, self.line)?
        };
        // Adjacent literals on the same logical line form one text. Decode
        // separately so an escape cannot extend into the next part.
        if let Some(last) = self.tokens.last_mut()
            && last.kind == TokenType::Text
            && last.decoded
            && last.style == InterpolationStyle::Plain
        {
            last.value.push_str(&value);
            if let Some(span) = &mut last.raw_span {
                span.1 = end;
            }
        } else {
            self.push_text(
                TokenType::Text,
                &value,
                Some(quote),
                InterpolationStyle::Plain,
            );
            self.tokens.last_mut().expect("pushed").decoded = true;
        }
        self.line += raw.matches('\n').count();
        self.index = end;
        Ok(true)
    }
}

fn python_text(raw: &str, line: usize) -> Result<String, GrammarError> {
    let invalid = || GrammarError::syntax("Invalid Python Unicode escape", line);
    let mut chars = raw.chars().peekable();
    let mut value = String::new();
    while let Some(c) = chars.next() {
        if c != '\\' {
            value.push(c);
            continue;
        }
        let escaped = match chars.next().ok_or_else(invalid)? {
            '\n' => continue,
            'a' => '\x07',
            'b' => '\x08',
            'f' => '\x0c',
            'n' => '\n',
            'r' => '\r',
            't' => '\t',
            'v' => '\x0b',
            ch @ ('\\' | '"' | '\'') => ch,
            first @ '0'..='7' => {
                let mut point = first.to_digit(8).ok_or_else(invalid)?;
                for _ in 0..2 {
                    let Some(next) = chars.next_if(|c| matches!(c, '0'..='7')) else {
                        break;
                    };
                    point = point * 8 + next.to_digit(8).ok_or_else(invalid)?;
                }
                char::from_u32(point).ok_or_else(invalid)?
            }
            kind @ ('x' | 'u' | 'U') => {
                let width = match kind {
                    'x' => 2,
                    'u' => 4,
                    _ => 8,
                };
                let mut point = 0;
                for _ in 0..width {
                    let digit = chars
                        .next()
                        .and_then(|c| c.to_digit(16))
                        .ok_or_else(invalid)?;
                    point = point * 16 + digit;
                }
                char::from_u32(point).ok_or_else(invalid)?
            }
            'N' => {
                return Err(GrammarError::syntax(
                    "Unsupported named Python Unicode escape",
                    line,
                ));
            }
            other => {
                // Unrecognized escapes preserve the backslash in Python.
                value.push('\\');
                other
            }
        };
        value.push(escaped);
    }
    Ok(value)
}
