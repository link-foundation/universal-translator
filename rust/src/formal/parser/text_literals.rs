use super::{Parsed, Parser};
use crate::formal::interpolation::{Piece, collapse_pairs, field_tokens, positioned_pieces};
use crate::formal::languages::Syntax;
use crate::formal::lexer::{
    InterpolationStyle, Token, TokenType, decode_escapes_for, decode_positioned, zig_text,
};
use crate::meta::{GrammarError, Node, text};

impl Parser {
    // Only project fields onto matching source text. Prefixes and triple
    // quotes move the content, and decoding escapes can change its length.
    pub(in crate::formal) fn literal_start(&self, token: &Token) -> Option<usize> {
        let (start, end) = token.raw_span?;
        let raw = self.source.as_ref()?.slice(start, end)?;
        let quote = token.quote?;
        let prefix = raw.find(quote)?;
        let body = &raw[prefix..];
        for width in [1, 3] {
            let delimiter = quote.to_string().repeat(width);
            if body
                .strip_prefix(&delimiter)
                .and_then(|rest| rest.strip_suffix(&delimiter))
                == Some(token.value.as_str())
            {
                return Some(start + raw[..prefix].chars().count() + width);
            }
        }
        None
    }

    // Only accept a non-identity map when decoding the original source
    // reproduces the exact token. Unrelated rewrites have no projection.
    fn decoded_offsets(&self, token: &Token) -> Option<(usize, Vec<usize>)> {
        if !token.decoded {
            return None;
        }
        let (start, end) = token.raw_span?;
        let raw = self.source.as_ref()?.slice(start, end)?;
        let quote = token.quote?;
        let (prefix, rest) = raw.split_once(quote)?;
        let content = rest.strip_suffix(quote)?;
        let (value, offsets) = match self.syntax.id {
            "nim" if prefix == "fmt" => collapse_pairs(content, |ch, next| {
                (ch == '"' && next == Some('"')).then_some(('"', 2))
            }),
            "nim" => {
                let mut offsets = vec![0];
                let value = decode_positioned(content, "nim", Some(&mut offsets));
                (value, offsets)
            }
            "javascript" | "typescript" => collapse_pairs(content, |ch, next| {
                (ch == '\r').then_some(('\n', if next == Some('\n') { 2 } else { 1 }))
            }),
            _ => return None,
        };
        (value == token.value).then_some((start + prefix.chars().count() + 1, offsets))
    }

    pub(in crate::formal) fn field_origin(
        &self,
        start: usize,
        length: usize,
    ) -> Option<std::sync::Arc<crate::source_origins::SourceOrigin>> {
        self.source
            .as_ref()
            .map(|source| source.range(start, start + length))
    }

    pub(in crate::formal) fn nested_parser(
        &self,
        mut inner: Parser,
        base: Option<usize>,
    ) -> Parser {
        if let Some(offset) = base {
            for item in &mut inner.tokens {
                item.raw_span = item.raw_span.map(|(a, b)| (offset + a, offset + b));
            }
            inner.source = self.source.clone();
        }
        inner
    }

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
        if single && matches!(self.syntax.id, "rust" | "rattle") {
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
        let content = self.literal_start(token);
        let decoded = if content.is_none() {
            self.decoded_offsets(token)
        } else {
            None
        };
        for (piece, start) in positioned_pieces(&token.value, style, self.syntax.id == "nim")? {
            match piece {
                Piece::Literal(literal) => parts.push(text(decode(&literal))),
                Piece::Code(code) => {
                    let inner = Syntax {
                        variable_sigil: Some('$'),
                        ..self.syntax.clone()
                    };
                    let tokens = field_tokens(&code, &inner, style)?;
                    let mut tokens =
                        crate::formal::scalar::reader::normalize_field(tokens, inner.id)?;
                    let base = if let Some((offset, map)) = &decoded {
                        for item in &mut tokens {
                            item.raw_span = item.raw_span.and_then(|(a, b)| {
                                Some((*map.get(start + a)?, *map.get(start + b)?))
                            });
                        }
                        Some(*offset)
                    } else {
                        content.map(|pos| pos + start)
                    };
                    let mut parser = self.nested_parser(Parser::new(tokens, inner), base);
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
