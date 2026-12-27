use super::{Parsed, Parser};
use crate::formal::interpolation::{Piece, field_tokens, positioned_pieces};
use crate::formal::languages::Syntax;
use crate::formal::lexer::{InterpolationStyle, Token, TokenType, decode_escapes_for, zig_text};
use crate::meta::{GrammarError, Node, text};

impl Parser {
    // Ordinary calls have escaped arguments. Only the imported macro
    // interprets them as format patterns.
    pub(super) fn nim_template(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id != "nim"
            || !self.is("(")
            || self.kind(1) != TokenType::Text
            || self.peek(1).style != InterpolationStyle::Plain
            || !self.is_at(")", 2)
        {
            return Ok(None);
        }
        let imported = self
            .tokens
            .windows(2)
            .any(|pair| pair[0].value == "import" && pair[1].value == "strformat")
            || self.tokens.windows(4).any(|items| {
                items[0].value == "import"
                    && items[1].value == "std"
                    && items[2].value == "/"
                    && items[3].value == "strformat"
            });
        if !imported
            || self
                .tokens
                .windows(2)
                .any(|pair| pair[0].value == "proc" && pair[1].value == "fmt")
        {
            return Ok(None);
        }
        self.expect("(")?;
        let mut template = self.next()?;
        self.expect(")")?;
        template.decoded = true;
        template.style = InterpolationStyle::Braces;
        template.value = decode_escapes_for(&template.value, "nim");
        self.text_literal(&template).map(Some)
    }

    // String.raw keeps backslashes but still evaluates substitutions.
    pub(super) fn raw_template(&mut self) -> Parsed<Option<Node>> {
        if !matches!(self.syntax.id, "javascript" | "typescript")
            || !self.is(".")
            || !self.is_at("raw", 1)
            || self.kind(2) != TokenType::Text
            || self.peek(2).quote != Some('`')
        {
            return Ok(None);
        }
        let shadowed = self.tokens.iter().enumerate().any(|(i, token)| {
            token.kind == TokenType::Name
                && token.value == "String"
                && !matches!(self.tokens.get(i+1..i+4), Some([dot, raw, template])
                if dot.value == "." && raw.value == "raw" && template.quote == Some('`'))
        });
        if shadowed {
            return Err(GrammarError::syntax(
                "Expected unshadowed String.raw",
                self.current().line,
            ));
        }
        self.expect(".")?;
        self.expect("raw")?;
        let mut template = self.next()?;
        template.decoded = true;
        template.value = template.value.replace("\r\n", "\n").replace('\r', "\n");
        self.text_literal(&template).map(Some)
    }

    pub(crate) fn text_literal(&self, token: &Token) -> Parsed {
        if self.syntax.id == "zig" {
            return zig_text(&token.value).map(text).ok_or_else(|| {
                GrammarError::syntax(
                    "Zig string literal is outside the UTF-8 text subset",
                    token.line,
                )
            });
        }
        let single = token.quote == Some('\'');
        if single && self.syntax.id == "rust" {
            return Ok(text(&token.value).with("rustCharacter", true));
        }
        if single && self.syntax.id == "cpp" {
            return Ok(Node::new("CppCharacter").with("raw", token.value.clone()));
        }
        let style = if single && ["php", "ruby"].contains(&self.syntax.id) {
            InterpolationStyle::Plain
        } else {
            token.style
        };
        // Text read with doubled quotes has no escapes.
        let decode = |raw: &str| {
            if token.decoded {
                raw.to_owned()
            } else {
                decode_escapes_for(raw, self.syntax.id)
            }
        };
        if style == InterpolationStyle::Plain {
            return Ok(text(if single && self.syntax.id == "php" {
                token.value.clone()
            } else {
                decode(&token.value)
            }));
        }
        let mut parts = Vec::new();
        for (piece, start) in positioned_pieces(&token.value, style, self.syntax.id == "nim")? {
            match piece {
                Piece::Literal(literal) => parts.push(text(decode(&literal))),
                Piece::Code(code) => {
                    let inner = Syntax {
                        variable_sigil: Some('$'),
                        ..self.syntax.clone()
                    };
                    let mut tokens = field_tokens(&code, &inner, style)?;
                    // The splitter counts characters after the opening quote.
                    let field = token
                        .raw_span
                        .filter(|_| style == InterpolationStyle::QuotedDollarBraces);
                    if let Some((quote, _)) = field {
                        let base = quote + 1 + start;
                        for item in &mut tokens {
                            item.raw_span = item.raw_span.map(|(a, b)| (base + a, base + b));
                        }
                    }
                    let tokens = crate::formal::scalar::reader::normalize_field(tokens, inner.id)?;
                    let mut parser = Parser::new(tokens, inner);
                    if field.is_some() {
                        parser.source = self.source.clone();
                    }
                    let expression = parser.expression()?;
                    parser.skip_newlines();
                    if parser.current().kind != TokenType::End {
                        return Err(GrammarError::syntax(
                            format!("Unexpected \"{}\" in interpolation", parser.value(0)),
                            token.line,
                        ));
                    }
                    parts.push(expression);
                }
            }
        }
        // `""` in Ruby or PHP is an empty text, not an empty interpolation.
        if parts.is_empty() {
            return Ok(text(""));
        }
        if parts.len() == 1 && parts[0].is("Text") && self.syntax.id != "python" {
            return Ok(parts.remove(0));
        }
        Ok(Node::new("Interpolation").with("parts", parts))
    }
}
