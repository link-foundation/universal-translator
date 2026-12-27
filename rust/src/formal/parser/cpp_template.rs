//! Explicit type template-ids with a fundamental type that disambiguates
//! them from ordinary comparisons, as in `left < middle > (right)`.

use super::{Parsed, Parser};
use crate::formal::lexer::TokenType;
use crate::meta::{GrammarError, Node};

const FUNDAMENTAL: &[&str] = &[
    "bool", "char", "char8_t", "char16_t", "char32_t", "double", "float", "int", "long", "short",
    "signed", "unsigned", "void", "wchar_t",
];

pub(super) fn cpp_declaration_type(
    language: &str,
    words: &[String],
    translated: Option<&str>,
    value: Option<&Node>,
) -> Option<String> {
    if is_cpp_template_declaration(language, words)
        && (value.is_none_or(|value| value.is("CppInitializerList"))
            || translated.is_some_and(|kind| kind.starts_with("source:")))
    {
        return Some(format!("source:{}", words.join(" ")));
    }
    None
}

pub(super) fn is_cpp_template_declaration(language: &str, words: &[String]) -> bool {
    language == "cpp" && words.iter().any(|word| word == "<")
}

fn cpp_string_characters(raw: &str) -> bool {
    let mut chars = raw.chars().peekable();
    while let Some(character) = chars.next() {
        let valid = match character {
            '\r' | '\n' => false,
            '\\' => match chars.next() {
                Some('n' | 'r' | 't' | '?' | '"' | '\'' | '\\') => true,
                Some('0') if chars.clone().take(2).eq(['0', '0']) => {
                    chars.next();
                    chars.next();
                    true
                }
                Some('0') => !matches!(chars.peek(), Some('0'..='7')),
                _ => false,
            },
            _ => true,
        };
        if !valid {
            return false;
        }
    }
    true
}

impl Parser {
    // Match quoted lists and count/fill initialization, excluding prototypes
    // and iterator constructors.
    pub(super) fn cpp_string_vector(&self) -> bool {
        if !["std", "::", "string", ">"]
            .iter()
            .enumerate()
            .all(|(i, word)| self.is_at(word, i + 4))
            || self.kind(8) != TokenType::Name
        {
            return false;
        }
        let literal = |offset| {
            let token = self.peek(offset);
            token.quote == Some('"')
                && cpp_string_characters(&token.value)
                && !token.value.contains("\\0")
        };
        if self.is_at("(", 9) {
            return self.closing_parenthesis(9).is_some_and(|end| {
                end > 12
                    && self.kind(10) != TokenType::Text
                    && self.is_at(",", end - 2)
                    && literal(end - 1)
            });
        }
        let mut index = if self.is_at("=", 9) { 10 } else { 9 };
        if !self.is_at("{", index) {
            return false;
        }
        index += 1;
        while literal(index) {
            index += 1;
            if !self.is_at(",", index) {
                break;
            }
            index += 1;
        }
        self.is_at("}", index)
    }

    pub(super) fn with_cpp_value_scope<'a, T>(
        &mut self,
        values: impl IntoIterator<Item = &'a str>,
        read: impl FnOnce(&mut Self) -> T,
    ) -> T {
        if self.syntax.id != "cpp" {
            return read(self);
        }
        self.cpp_value_scopes.push(
            values
                .into_iter()
                .map(|name| (name.to_owned(), true))
                .collect(),
        );
        let result = read(self);
        self.cpp_value_scopes.pop();
        result
    }

    pub(super) fn record_cpp_binding(&mut self, item: &Node) {
        let Some(scope) = self.cpp_value_scopes.last_mut() else {
            return;
        };
        if (item.is("Declaration") || item.is("Function") || item.is("Class"))
            && let Some(name) = item.str("name")
        {
            let is_type = item.is("Class")
                || item
                    .str("type")
                    .is_some_and(|kind| kind.starts_with("source:typedef "));
            scope.insert(name.to_owned(), !is_type);
        }
        if item.is("Import")
            && let Some(text) = item.str("text")
        {
            let mut words = text.split_whitespace();
            if let (Some("using"), Some(alias), Some("=")) =
                (words.next(), words.next(), words.next())
            {
                scope.insert(alias.to_owned(), false);
            }
        }
    }

    fn cpp_known_value(&self, name: &str) -> bool {
        self.cpp_value_scopes
            .iter()
            .rev()
            .find_map(|scope| scope.get(name))
            .copied()
            .unwrap_or(false)
    }

    pub(super) fn is_cpp_fixed_array(&self) -> bool {
        if self.syntax.id != "cpp" {
            return false;
        }
        let mut start = 0;
        while matches!(self.value(start), "const" | "static") {
            start += 1;
        }
        ["std", "::", "array", "<"]
            .iter()
            .enumerate()
            .all(|(offset, token)| self.is_at(token, start + offset))
    }

    pub(super) fn cpp_list_initializer(&self, head: usize) -> bool {
        self.syntax.id == "cpp"
            && self.is_at("{", head)
            && (0..head).any(|offset| self.is_at("<", offset))
    }

    pub(super) fn read_cpp_initializer_list(&mut self, direct: bool) -> Parsed {
        self.expect("{")?;
        let elements = self.element_list_with("}", Self::cpp_initializer_element)?;
        Ok(Node::new("CppInitializerList")
            .with("elements", elements)
            .with("direct", direct))
    }

    fn cpp_initializer_element(&mut self) -> Parsed {
        if self.is("{") {
            return self.read_cpp_initializer_list(false);
        }
        self.expression()
    }

    fn after_cpp_newlines(&self, mut offset: usize) -> usize {
        offset += 1;
        while self.kind(offset) == TokenType::Newline {
            offset += 1;
        }
        offset
    }

    // A literal, a member access or a bound value cannot be a parameter type.
    pub(super) fn cpp_first_argument_is_expression(&self, head: usize) -> bool {
        if self.syntax.id != "cpp" || !self.is_at("(", head) {
            return false;
        }
        // A default argument such as int n = -1 still belongs to a
        // prototype. Inspect only the first token after any grouping.
        let mut argument = self.after_cpp_newlines(head);
        while self.is_at("(", argument) {
            argument = self.after_cpp_newlines(argument);
        }
        if matches!(self.value(argument), "-" | "+" | "!" | "not")
            || (self.is_at("std", argument)
                && self.is_at("::", argument + 1)
                && self.is_at("nullopt", argument + 2))
        {
            return true;
        }
        match self.kind(argument) {
            TokenType::Number | TokenType::Text => true,
            TokenType::Name => {
                matches!(self.value(argument), "true" | "false" | "nullptr")
                    || self.cpp_known_value(self.value(argument))
                    || self.is_at(".", self.after_cpp_newlines(argument))
            }
            _ => false,
        }
    }

    pub(super) fn cpp_direct_initializer(&self, head: usize) -> bool {
        self.syntax.id == "cpp"
            && head >= 2
            && self.kind(head - 1) == TokenType::Name
            && (self.kind(head - 2) == TokenType::Name
                || matches!(self.value(head - 2), ">" | ">>"))
            && !self.cpp_known_value(self.value(0))
            && self.cpp_first_argument_is_expression(head)
            && self
                .closing_parenthesis(head)
                .is_some_and(|close| self.is_at(";", self.after_cpp_newlines(close)))
    }

    pub(super) fn read_cpp_direct_initializer(&mut self) -> Parsed {
        self.expect("(")?;
        let arguments = self.element_list_with(")", Self::cpp_direct_argument)?;
        Ok(Node::new("CppDirectInitializer").with("arguments", arguments))
    }

    fn cpp_direct_argument(&mut self) -> Parsed {
        // Unary plus preserves the type and value of numeric literals.
        if self.is("+") && self.kind(1) == TokenType::Number {
            self.next()?;
        }
        let after = self.after_cpp_newlines(0);
        if self.current().quote == Some('"')
            && matches!(self.value(after), "," | ")")
            && self.kind(after) == TokenType::Symbol
        {
            return self.concrete_rule("expression", |parser| {
                Ok(Node::new("CppStringLiteral").with("raw", parser.next_value()?))
            });
        }
        self.expression()
    }

    // A string literal or a count followed by a character literal disambiguates
    // an object declaration from a function prototype.
    pub(super) fn cpp_string_initializer(&self, head: usize) -> bool {
        if self.syntax.id != "cpp"
            || head != 4
            || !["std", "::", "string"]
                .iter()
                .enumerate()
                .all(|(index, token)| self.is_at(token, index))
            || self.kind(3) != TokenType::Name
            || !self.is_at("(", head)
        {
            return false;
        }
        let next = |offset| self.after_cpp_newlines(offset);
        let argument = next(head);
        let first = self.peek(argument);
        if first.kind == TokenType::Text && first.quote == Some('"') {
            return self.is_at(")", next(argument));
        }
        let comma = next(argument);
        if !matches!(first.kind, TokenType::Number | TokenType::Name) || !self.is_at(",", comma) {
            return false;
        }
        let character = next(comma);
        let second = self.peek(character);
        second.kind == TokenType::Text
            && second.quote == Some('\'')
            && self.is_at(")", next(character))
    }

    pub(super) fn read_cpp_string_initializer(&mut self) -> Parsed {
        self.expect("(")?;
        self.skip_newlines();
        let literal = self.current();
        if literal.quote != Some('"') {
            return Ok(Node::new("Call")
                .with("callee", "std::string")
                .with("arguments", self.element_list(")")?));
        }
        let value = self.read_pointer_literal()?;
        self.skip_newlines();
        self.expect(")")?;
        Ok(value)
    }

    pub(super) fn copy_initializer(&mut self, spelling: &str) -> Parsed {
        if self.syntax.id == "cpp"
            && matches!(
                spelling,
                "std :: string" | "string" | "const std :: string" | "const string"
            )
            && self.current().quote == Some('"')
            && self.is_at(";", self.after_cpp_newlines(0))
        {
            return self.read_pointer_literal();
        }
        self.expression()
    }

    fn read_pointer_literal(&mut self) -> Parsed {
        let literal = self.current();
        if !cpp_string_characters(&literal.value) {
            return Err(GrammarError::syntax(
                "Unsupported C++ string initializer escape",
                literal.line,
            ));
        }
        let mut value = self.expression()?;
        // This overload reads characters up to the first null byte.
        if let Some((prefix, _)) = value.str("value").and_then(|text| text.split_once('\0')) {
            value.set("value", prefix.to_owned());
        }
        Ok(value)
    }

    // The pointer-and-length overload preserves embedded nulls. Fold a
    // constant construction only when it takes the entire input.
    pub(super) fn cpp_string_pointer_argument(&self, callee: &Node) -> Option<Node> {
        if self.syntax.id != "cpp" || callee.str("name") != Some("std::string") || !self.is("(") {
            return None;
        }
        let literal = self.peek(1);
        if literal.kind != TokenType::Text || literal.quote != Some('"') {
            return None;
        }
        let raw_argument = || Node::new("CppStringLiteral").with("raw", literal.value.clone());
        if !self.is_at(",", 2) {
            return (self.is_at(")", 2)
                && (!cpp_string_characters(&literal.value)
                    || literal.value.contains("\\0")
                    || literal.value.contains("\\x0")))
            .then(raw_argument);
        }
        let count = self.peek(3);
        if cpp_string_characters(&literal.value)
            && count.kind == TokenType::Number
            && (count.value == "0" || !count.value.starts_with('0'))
            && count.value.bytes().all(|byte| byte.is_ascii_digit())
            && self.is_at(")", 4)
            && let Ok(count) = count.value.parse::<usize>()
            && let Ok(text) = self.text_literal(literal)
            && text.str("value").is_some_and(|value| value.len() == count)
        {
            return Some(text);
        }
        Some(raw_argument())
    }

    fn cpp_index_template_argument(&mut self) -> Option<String> {
        let mut offset = 1;
        while self.kind(offset) == TokenType::Newline {
            offset += 1;
        }
        let index = self.peek(offset);
        if index.kind != TokenType::Number || !index.value.bytes().all(|byte| byte.is_ascii_digit())
        {
            return None;
        }
        offset += 1;
        while self.kind(offset) == TokenType::Newline {
            offset += 1;
        }
        if self.is_at(">", offset) && self.is_at("(", offset + 1) {
            let argument = index.value.clone();
            self.position += offset + 1;
            return Some(argument);
        }
        None
    }

    pub(super) fn cpp_template_arguments(&mut self, callee: &Node) -> Option<String> {
        if self.syntax.id != "cpp"
            || !matches!(callee.kind.as_str(), "Name" | "Method")
            || !self.is("<")
        {
            return None;
        }
        if callee.str("name") == Some("std::get")
            && let Some(argument) = self.cpp_index_template_argument()
        {
            return Some(argument);
        }
        let mut tokens = Vec::new();
        let mut depth = 1isize;
        let mut needs_type = true;
        let mut definite = false;
        for offset in 1.. {
            let token = self.peek(offset);
            let value = token.value.as_str();
            match token.kind {
                TokenType::Newline => continue,
                TokenType::Name => {
                    needs_type = false;
                    definite |= FUNDAMENTAL.contains(&value);
                }
                _ if value == "::" => needs_type = true,
                _ if needs_type => return None,
                _ if matches!(value, "," | "<") => {
                    depth += isize::from(value == "<");
                    needs_type = true;
                }
                _ if matches!(value, ">" | ">>") => {
                    depth -= value.len() as isize;
                    if depth <= 0 {
                        if depth != 0 || !definite || !self.is_at("(", offset + 1) {
                            return None;
                        }
                        if value == ">>" {
                            tokens.push(">");
                        }
                        let arguments = tokens.join(" ");
                        self.position += offset + 1;
                        return Some(arguments);
                    }
                }
                _ if matches!(value, "*" | "&" | "&&") => {}
                _ => return None,
            }
            tokens.push(value);
        }
        None
    }
}
