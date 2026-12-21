//! Exception bodies and handlers retain their control-flow boundaries.
use super::{Parsed, Parser, source_type};
use crate::formal::exceptions::MARKER;
use crate::formal::lexer::{Token, TokenType};
use crate::meta::{GrammarError, Node};

fn cpp_int_literal(tokens: &[Token]) -> bool {
    let literal = match tokens {
        [literal] => literal,
        [sign, literal] if sign.value == "-" => literal,
        _ => return false,
    };
    let text = literal.value.as_str();
    literal.kind == TokenType::Number
        && (text == "0" || !text.starts_with('0'))
        && text.len() <= 5
        && text.bytes().all(|byte| byte.is_ascii_digit())
        && text.parse::<i16>().is_ok()
}

fn text_exception_payload(value: &Node, language: &str) -> Option<Node> {
    let contents = match language {
        "python" if value.is("Call") && value.str("callee") == Some("BaseException") => {
            value.nodes("arguments")
        }
        "javascript" | "typescript" if value.is("ArrayLiteral") => value.nodes("elements"),
        _ => return None,
    };
    match contents.as_slice() {
        [marker, tag, payload]
            if marker.is("Text")
                && marker.str("value") == Some(MARKER)
                && tag.is("Text")
                && tag.str("value") == Some("text")
                && payload.is("Text") =>
        {
            Some((*payload).clone())
        }
        _ => None,
    }
}

impl Parser {
    /// Skip a Java throws clause. The checked declarations affect type
    /// checking, while the shared program executes the method body.
    pub(super) fn java_throws_end(&self, offset: usize) -> Option<usize> {
        if self.syntax.id != "java" {
            return Some(offset);
        }
        let line_ends = |mut index| {
            while self.kind(index) == TokenType::Newline {
                index += 1;
            }
            index
        };
        let mut end = line_ends(offset);
        if !self.is_at("throws", end) {
            return Some(offset);
        }
        loop {
            end = line_ends(end + 1);
            if self.kind(end) != TokenType::Name {
                return None;
            }
            end = line_ends(end + 1);
            if !self.is_at(".", end) && !self.is_at(",", end) {
                return Some(end);
            }
        }
    }

    pub(crate) fn is_exception_start(&self) -> bool {
        ["cpp", "javascript", "typescript", "python"].contains(&self.syntax.id)
            && (self.is("try")
                || self.is(if self.syntax.id == "python" {
                    "raise"
                } else {
                    "throw"
                }))
    }

    pub(crate) fn exception_statement(&mut self) -> Parsed {
        if self.accept("try") {
            return self.try_statement();
        }
        self.position += 1;
        if self.syntax.id == "cpp" {
            self.skip_newlines();
        }
        let start = self.position;
        let value = if self.is_statement_end() {
            None
        } else {
            Some(self.expression()?)
        };
        let cpp_type = (self.syntax.id == "cpp"
            && cpp_int_literal(&self.tokens[start..self.position]))
        .then_some("int");
        self.end_statement()?;
        let payload = value
            .as_ref()
            .and_then(|value| text_exception_payload(value, self.syntax.id));
        let mode = if self.syntax.id == "python" && payload.is_none() {
            "exception"
        } else {
            "value"
        };
        Ok(Node::new("Throw")
            .with_opt("value", payload.or(value))
            .with_opt("cppType", cpp_type)
            .with("mode", mode))
    }

    fn try_statement(&mut self) -> Parsed {
        let body = self.block()?;
        let mut handlers = Vec::new();
        self.skip_newlines();
        let python = self.syntax.id == "python";
        while self.accept(if python { "except" } else { "catch" }) {
            let mut name = None;
            let mut kind = None;
            let mut cpp_type = None;
            if python {
                if !self.is(":") {
                    let mut words = Vec::new();
                    while !self.is("as") && !self.is(":") {
                        words.push(self.next_value()?);
                    }
                    kind = Some(format!("source:{}", words.concat()));
                    if self.accept("as") {
                        name = Some(self.expect_name()?);
                    }
                }
            } else if self.accept("(") {
                if self.syntax.id == "cpp" {
                    let mut tokens = Vec::new();
                    while !self.is(")") {
                        tokens.push(self.next()?);
                    }
                    let mut words: Vec<_> =
                        tokens.iter().map(|token| token.value.as_str()).collect();
                    if words.concat() == "..." {
                        cpp_type = Some("...".to_owned());
                    } else {
                        if words.len() > 1 {
                            name = words.pop().map(str::to_owned);
                        }
                        kind = source_type(&words.join(" "));
                        if let [word] = words.as_slice()
                            && matches!(
                                *word,
                                "bool" | "char" | "double" | "float" | "int" | "long" | "short"
                            )
                            && name.as_deref().is_none_or(|name| {
                                tokens[1].kind == TokenType::Name
                                    && !matches!(name, "const" | "volatile")
                            })
                        {
                            cpp_type = Some((*word).to_owned());
                        }
                    }
                } else {
                    name = Some(self.expect_name()?);
                }
                self.expect(")")?;
            }
            handlers.push(
                Node::new("Catch")
                    .with_opt("name", name)
                    .with_opt("type", kind)
                    .with_opt("cppType", cpp_type)
                    .with("body", self.block()?),
            );
            self.skip_newlines();
        }
        let success = if python && self.accept("else") {
            Some(self.block()?)
        } else {
            None
        };
        self.skip_newlines();
        let finalizer = if self.accept("finally") {
            Some(self.block()?)
        } else {
            None
        };
        if handlers.is_empty() && finalizer.is_none() {
            return Err(GrammarError::new(
                "A try statement needs a handler or finally block",
            ));
        }
        Ok(Node::new("Try")
            .with("body", body)
            .with("handlers", handlers)
            .with_opt("success", success)
            .with_opt("finalizer", finalizer))
    }
}
