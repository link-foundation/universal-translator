//! Rust closures, JavaScript and TypeScript arrow functions, and static methods.

use super::{MODIFIERS, Parsed, Parser};
use crate::formal::arrays::go_fill_function;
use crate::formal::lexer::{TokenType, tokenize};
use crate::formal::names::{avoid_reserved, neutral_name};
use crate::meta::callables::function_type;
use crate::meta::{GrammarError, Node, block, walk};
use std::collections::HashSet;

/// The languages whose arrow functions are read as named functions.
const ARROW_LANGUAGES: [&str; 2] = ["javascript", "typescript"];

impl Parser {
    fn reads_arrows(&self) -> bool {
        ARROW_LANGUAGES.contains(&self.syntax.id)
    }

    fn go_filled_array(&mut self) -> Parsed<Option<Node>> {
        if !self.is_at("utN", 2) || !self.is_at("utV", 5) {
            return Ok(None);
        }
        let element = self.value(6);
        let kind = match element {
            "float64" => "array<real>",
            "string" => "array<text>",
            "int" => "array",
            _ => return Ok(None),
        };
        let expected = tokenize(&go_fill_function(element), &self.syntax)?;
        let mut offset = 0;
        for token in expected {
            if matches!(token.kind, TokenType::Newline | TokenType::End) {
                continue;
            }
            if !self.is_at(&token.value, offset) {
                return Ok(None);
            }
            offset += 1;
        }
        if !self.is_at("(", offset) {
            return Ok(None);
        }
        self.position += offset + 1;
        let length = self.expression()?;
        self.expect(",")?;
        let fill = self.expression()?;
        self.expect(")")?;
        Ok(Some(
            Node::new("NewArray")
                .with("length", length)
                .with("fill", fill)
                .with("type", kind),
        ))
    }

    pub(super) fn lambda_expression(&mut self) -> Parsed<Option<Node>> {
        if self.starts_nim_proc() {
            let (parameters, result) = self.nim_signature()?;
            let closure = self.lambda_block(&parameters, result)?;
            self.expect(")")?;
            return Ok(Some(closure));
        }
        if self.syntax.id == "rattle"
            && !self.syntax.preserve_borrows
            && self.is("move")
            && (self.is_at("|", 1) || self.is_at("||", 1))
        {
            self.position += 1;
            return self.rust_closure().map(Some);
        }
        if self.syntax.id == "rust" && (self.is("|") || self.is("||")) {
            return self.rust_closure().map(Some);
        }
        if self.syntax.id == "rust" {
            return self.owned_closure();
        }
        if self.syntax.id == "groovy" && self.accept("{") {
            let mut parameters = Vec::new();
            if !self.is("->") {
                loop {
                    parameters.push(Node::new("Parameter").with("name", self.expect_name()?));
                    if !self.accept(",") {
                        break;
                    }
                }
            }
            self.expect("->")?;
            let body = block(self.items(&|p| p.is("}"))?);
            self.expect("}")?;
            return Ok(Some(Self::lambda_body(&parameters, body, None)));
        }
        if self.syntax.id == "swift" && self.is_at("(", 1) && self.accept("{") {
            let parameters = self.parameter_list()?;
            self.expect("->")?;
            let result = super::source_type(&self.expect_name()?);
            self.expect("in")?;
            let body = block(self.items(&|p| p.is("}"))?);
            self.expect("}")?;
            return Ok(Some(Self::lambda_body(&parameters, body, result)));
        }
        let crystal = self.syntax.id == "crystal";
        if (self.syntax.id == "ruby" || (crystal && matches!(self.value(1), "(" | "{")))
            && self.accept("->")
        {
            let parameters = if crystal && self.is("{") {
                Vec::new()
            } else {
                self.parameter_list()?
            };
            if crystal && parameters.iter().any(|p| p.str("type").is_none()) {
                return Err(GrammarError::syntax(
                    "Expected typed Crystal proc parameters",
                    self.current().line,
                ));
            }
            self.expect("{")?;
            let body = self.expression()?;
            self.expect("}")?;
            return Ok(Some(Self::lambda("Lambda", &parameters, body, None)));
        }
        if self.syntax.id == "php" && self.is_at("(", 1) && self.accept("function") {
            return self.php_lambda().map(Some);
        }
        if self.syntax.id == "perl" && self.is_at("{", 1) && self.accept("sub") {
            return self.lambda_block(&[], None).map(Some);
        }
        if matches!(self.syntax.id, "lua" | "r") && self.is_at("(", 1) && self.accept("function") {
            let parameters = self.parameter_list()?;
            let result = self.lambda_block(&parameters, None)?;
            if self.syntax.id == "lua" {
                self.expect("end")?;
            }
            return Ok(Some(result));
        }
        if self.syntax.id == "go" && self.is("func") {
            if let Some(filled) = self.go_filled_array()? {
                return Ok(Some(filled));
            }
            self.position += 1;
            let parameters = self.parameter_list()?;
            let result = if self.is("{") {
                None
            } else {
                self.type_expression()?
            };
            return self.lambda_block(&parameters, result).map(Some);
        }
        if self.syntax.id == "python" && self.accept("lambda") {
            let mut parameters = Vec::new();
            while !self.is(":") {
                parameters.push(self.expect_name()?);
                if !self.accept(",") {
                    break;
                }
            }
            self.expect(":")?;
            return Ok(Some(
                Node::new("Lambda")
                    .with("parameters", parameters)
                    .with("body", self.expression()?),
            ));
        }
        if (self.reads_arrows() && self.is("function")
            || self.syntax.id == "kotlin" && self.is("fun"))
            && self.is_at("(", 1)
        {
            self.position += 1;
            let parameters = self.parameter_list()?;
            let result = if self.accept(":") {
                self.type_expression()?
            } else {
                None
            };
            return self.lambda_block(&parameters, result).map(Some);
        }
        let julia = self.syntax.id == "julia";
        let arrow = if julia { "->" } else { "=>" };
        let closing = self.closing_parenthesis(0);
        if self.syntax.id == "dart" && closing.is_some_and(|end| self.is_at("{", end + 1)) {
            let parameters = self.parameter_list()?;
            return self.lambda_block(&parameters, None).map(Some);
        }
        let closing = closing.filter(|closing| self.is_at(arrow, closing + 1));
        let plain = self.kind(0) == TokenType::Name && self.is_at(arrow, 1);
        if !((self.reads_arrows() || julia) && (closing.is_some() || plain)
            || matches!(self.syntax.id, "csharp" | "scala" | "dart") && closing.is_some())
        {
            return Ok(None);
        }
        let parameters = if closing.is_some() {
            self.parameter_list()?
        } else {
            vec![Node::new("Parameter").with("name", self.expect_name()?)]
        };
        self.expect(arrow)?;
        if self.reads_arrows() && self.is("{") {
            return self.lambda_block(&parameters, None).map(Some);
        }
        if self.has_conditional_return() {
            let result = self.conditional_return(0)?;
            return Ok(Some(Self::lambda_body(
                &parameters,
                block(vec![result]),
                None,
            )));
        }
        let body = self.expression()?;
        Ok(Some(Self::lambda("Lambda", &parameters, body, None)))
    }

    // A shadowing clone preserves the reference. Require the exact name
    // and operation so that a different initializer cannot disappear.
    fn owned_closure(&mut self) -> Parsed<Option<Node>> {
        let prefix = ["std", "::", "rc", "::", "Rc", "::", "new", "(", "move"];
        let nested = self.is("{");
        // A block with a let may also be a postfix update. Commit to
        // reading a closure only after the Rc constructor matches.
        let mut offset = usize::from(nested);
        if nested {
            loop {
                while self.kind(offset) == TokenType::Newline || self.is_at(";", offset) {
                    offset += 1;
                }
                if !self.is_at("let", offset) {
                    break;
                }
                let identifier = self.value(offset + 1);
                let clone = ["=", identifier, ".", "clone", "(", ")", ";"];
                if self.kind(offset + 1) != TokenType::Name
                    || !clone
                        .iter()
                        .enumerate()
                        .all(|(i, token)| self.is_at(token, offset + 2 + i))
                {
                    return Ok(None);
                }
                offset += 2 + clone.len();
            }
        }
        if !prefix
            .iter()
            .enumerate()
            .all(|(i, token)| self.is_at(token, offset + i))
        {
            return Ok(None);
        }
        self.position += offset + prefix.len();
        let closure = self.rust_closure()?;
        self.expect(")")?;
        if nested {
            self.skip_newlines();
            self.expect("}")?;
        }
        Ok(Some(closure))
    }

    fn rust_closure(&mut self) -> Parsed {
        let parameters = self.rust_closure_parameters()?;
        let result = if self.accept("->") {
            self.rust_closure_type()?
        } else {
            None
        };
        if self.is("{") {
            let line = self.current().line;
            let closure = self.lambda_block(&parameters, result)?;
            // Do not assume mutable captures or mutable parameters.
            let mut unsupported = false;
            walk(&closure, |current| {
                unsupported |= current.kind.ends_with("Assignment")
                    || current.is("Break")
                    || current.is("Continue");
            });
            if unsupported {
                return Err(GrammarError::syntax(
                    "Unsupported Rust closure statement",
                    line,
                ));
            }
            return Ok(closure);
        }
        if result.is_some() {
            return Err(GrammarError::syntax(
                "Expected a Rust closure block",
                self.current().line,
            ));
        }
        if ["return", "break", "continue", "_"]
            .iter()
            .any(|word| self.is(word))
        {
            return Err(GrammarError::syntax(
                "Expected a Rust closure expression",
                self.current().line,
            ));
        }
        Ok(Self::lambda(
            "Lambda",
            &parameters,
            self.expression()?,
            None,
        ))
    }

    fn rust_closure_parameters(&mut self) -> Parsed<Vec<Node>> {
        let mut parameters = Vec::new();
        if !self.accept("||") {
            self.expect("|")?;
            let mut seen = HashSet::new();
            loop {
                let line = self.current().line;
                let identifier = self.expect_name()?;
                let key = neutral_name(&identifier).replace('-', "");
                if key.is_empty()
                    || !seen.insert(key)
                    || avoid_reserved(identifier.clone(), "rust") != identifier
                {
                    return Err(GrammarError::syntax(
                        "Expected distinct Rust closure parameters",
                        line,
                    ));
                }
                let kind = if self.accept(":") {
                    self.rust_closure_type()?
                } else {
                    None
                };
                parameters.push(
                    Node::new("Parameter")
                        .with("name", identifier)
                        .with_opt("type", kind),
                );
                if !self.accept(",") || self.is("|") {
                    break;
                }
            }
            self.expect("|")?;
        }
        Ok(parameters)
    }

    fn rust_closure_type(&mut self) -> Parsed<Option<String>> {
        let line = self.current().line;
        let spelling = self.expect_name()?;
        if !matches!(
            spelling.as_str(),
            "i32" | "i64" | "usize" | "isize" | "u32" | "u64" | "f64" | "bool"
        ) {
            return Err(GrammarError::syntax("Unsupported Rust closure type", line));
        }
        Ok(super::types::source_type(&spelling))
    }

    pub(super) fn lambda_block(&mut self, parameters: &[Node], result: Option<String>) -> Parsed {
        let mut body = self.block()?;
        let unpacked = self.body_parameters(&mut body, parameters);
        Ok(Self::lambda_body(
            unpacked.as_deref().unwrap_or(parameters),
            body,
            result,
        ))
    }

    pub(crate) fn lambda_body(parameters: &[Node], body: Node, result: Option<String>) -> Node {
        if let [statement] = body.nodes("statements").as_slice()
            && statement.is("Return")
            && let Some(value) = statement.node("value")
        {
            return Self::lambda("Lambda", parameters, value.clone(), result);
        }
        Self::lambda("BlockLambda", parameters, body, result)
    }

    fn lambda(kind: &str, parameters: &[Node], body: Node, result: Option<String>) -> Node {
        let names = parameters
            .iter()
            .filter_map(|p| p.str("name").map(str::to_owned))
            .collect::<Vec<_>>();
        let hints = parameters
            .iter()
            .map(|p| p.str("type").unwrap_or_default().into())
            .collect::<Vec<String>>();
        Node::new(kind)
            .with("parameters", names)
            .with_opt(
                "parameterTypes",
                hints.iter().any(|hint| !hint.is_empty()).then_some(hints),
            )
            .with_opt("returnType", result)
            .with("body", body)
    }

    fn starts_nim_proc(&self) -> bool {
        self.syntax.id == "nim" && self.is("(") && self.is_at("proc", 1)
    }

    fn nim_signature(&mut self) -> Parsed<(Vec<Node>, Option<String>)> {
        self.expect("(")?;
        self.expect("proc")?;
        let parameters = self.parameter_list()?;
        let result = if self.accept(":") {
            self.type_expression()?
        } else {
            Some("nothing".to_owned())
        };
        for token in ["{", ".", "closure", ".", "}"] {
            self.expect(token)?;
        }
        Ok((parameters, result))
    }

    pub(crate) fn reads_callable_type(&self) -> bool {
        self.starts_nim_proc()
            || (self.syntax.id == "typescript"
                && self
                    .closing_parenthesis(0)
                    .is_some_and(|offset| self.is_at("=>", offset + 1)))
    }

    pub(crate) fn callable_type(&mut self) -> Parsed<String> {
        let (parameters, result) = if self.starts_nim_proc() {
            let signature = self.nim_signature()?;
            self.expect(")")?;
            signature
        } else {
            let parameters = self.parameter_list()?;
            self.expect("=>")?;
            (parameters, self.type_expression()?)
        };
        let parameters = parameters
            .iter()
            .map(|parameter| parameter.str("type").unwrap_or("unknown").to_owned())
            .collect::<Vec<_>>();
        Ok(function_type(
            &parameters,
            result.as_deref().unwrap_or("unknown"),
        ))
    }

    /// The index of the parenthesis closing the one at `offset`.
    pub(crate) fn closing_parenthesis(&self, offset: usize) -> Option<usize> {
        if !self.is_at("(", offset) {
            return None;
        }
        let mut depth = 0i64;
        let mut index = offset;
        while self.kind(index) != TokenType::End {
            if self.kind(index) == TokenType::Symbol {
                depth += match self.value(index) {
                    "(" => 1,
                    ")" => -1,
                    _ => 0,
                };
            }
            if depth == 0 {
                return Some(index);
            }
            index += 1;
        }
        None
    }

    /// `const name = (first, second) => ...` or `const name = single => ...`.
    pub(crate) fn is_arrow_function_start(&self) -> bool {
        if !self.reads_arrows()
            || !self.syntax.declarations.contains(&self.value(0))
            || self.kind(1) != TokenType::Name
            || !self.is_at("=", 2)
        {
            return false;
        }
        if self.kind(3) == TokenType::Name {
            return self.is_at("=>", 4);
        }
        let Some(closing) = self.closing_parenthesis(3) else {
            return false;
        };
        // A TypeScript return type may follow the parameters.
        let mut offset = closing + 1;
        if self.is_at(":", offset) {
            while !matches!(self.kind(offset), TokenType::End | TokenType::Newline)
                && !self.is_at("=>", offset)
            {
                offset += 1;
            }
        }
        self.is_at("=>", offset)
    }

    /// The arrow function as a function of its own: an expression body
    /// returns its value.
    pub(crate) fn arrow_function_definition(&mut self) -> Parsed {
        self.position += 1;
        let function_name = self.expect_name()?;
        self.expect("=")?;
        let parameters = if self.is("(") {
            self.parameter_list()?
        } else {
            vec![Node::new("Parameter").with("name", self.expect_name()?)]
        };
        let return_type = if self.accept(":") {
            self.type_expression()?
        } else {
            None
        };
        self.expect("=>")?;
        let mut statement_body = self.is("{");
        let body = if statement_body {
            let body = self.block()?;
            self.accept(";");
            body
        } else {
            let result = if self.has_conditional_return() {
                self.conditional_return(0)?
            } else {
                Node::new("Return").with("value", self.expression()?)
            };
            statement_body = !result.is("Return");
            self.end_statement()?;
            block(vec![result])
        };
        Ok(Node::new("Function")
            .with(
                "arrow",
                if statement_body {
                    "block"
                } else {
                    "expression"
                },
            )
            .with("name", function_name)
            .with("parameters", parameters)
            .with_opt("returnType", return_type)
            .with("body", body))
    }

    /// A JavaScript or TypeScript class holds functions as static methods:
    /// `static name(first, second) { ... }`. Methods of objects need objects
    /// in the meta language and are not read.
    pub(crate) fn is_static_method_start(&self) -> bool {
        if !self.reads_arrows() || self.class_depth == 0 {
            return false;
        }
        let offset = self.modifier_count();
        offset > 0
            && self.value(offset - 1) == "static"
            && self.kind(offset) == TokenType::Name
            && self.is_at("(", offset + 1)
    }

    pub(crate) fn static_method_definition(&mut self) -> Parsed {
        while MODIFIERS.contains(&self.value(0)) {
            self.position += 1;
        }
        let function_name = self.expect_name()?;
        let parameters = self.parameter_list()?;
        let return_type = if self.accept(":") {
            self.type_expression()?
        } else {
            None
        };
        Ok(Node::new("Function")
            .with("name", function_name)
            .with("parameters", parameters)
            .with_opt("returnType", return_type)
            .with("body", self.block()?))
    }
}

impl Parser {
    // The comma after the callback result still belongs to the outer list.
    pub(super) fn scalar_callback_type(&mut self) -> Option<String> {
        let rust = self.syntax.id == "rust";
        let prefix: &[&str] = match self.syntax.id {
            "rattle" if self.syntax.preserve_borrows => return None,
            "rattle" if self.is("fn") => &["fn", "("],
            "rattle" => &["impl", "Fn", "("],
            "rust" => &["std", "::", "rc", "::", "Rc", "<", "dyn", "Fn", "("],
            "go" => &["func", "("],
            "swift" if self.is("@") => &["@", "escaping", "("],
            "swift" | "kotlin" | "scala" => &["("],
            _ => return None,
        };
        if !prefix
            .iter()
            .enumerate()
            .all(|(i, part)| self.is_at(part, i))
        {
            return None;
        }
        let scalar = |i| {
            self.kind(i) == TokenType::Name
                && matches!(
                    (self.syntax.id, self.value(i)),
                    ("rust" | "rattle", "i64" | "f64" | "bool")
                        | ("go", "int" | "float64" | "bool")
                        | ("swift", "Int" | "Double" | "Bool" | "String")
                        | (
                            "kotlin" | "scala",
                            "Int" | "Long" | "Double" | "Boolean" | "String"
                        )
                )
        };
        let mut i = prefix.len();
        let mut args = Vec::new();
        if !self.is_at(")", i) {
            loop {
                if !scalar(i) {
                    return None;
                }
                args.push(super::source_type(self.value(i))?);
                i += 1;
                if !self.is_at(",", i) {
                    break;
                }
                i += 1;
            }
        }
        if !self.is_at(")", i) {
            return None;
        }
        i += 1;
        // Go and Rattle both permit a procedure signature with no result.
        if matches!(self.syntax.id, "go" | "rattle")
            && [",", ")", "{", "="]
                .iter()
                .any(|token| self.is_at(token, i))
        {
            self.position += i;
            return Some(function_type(&args, "nothing"));
        }
        if self.syntax.id != "go" {
            let arrow = if self.syntax.id == "scala" {
                "=>"
            } else {
                "->"
            };
            if !self.is_at(arrow, i) {
                return None;
            }
            i += 1;
        }
        let result = if scalar(i)
            || (self.syntax.id == "swift" && self.is_at("Void", i))
            || (matches!(self.syntax.id, "kotlin" | "scala") && self.is_at("Unit", i))
        {
            i += 1;
            super::source_type(self.value(i - 1))?
        } else if (rust || self.syntax.id == "rattle")
            && self.is_at("(", i)
            && self.is_at(")", i + 1)
        {
            i += 2;
            "nothing".to_owned()
        } else {
            return None;
        };
        if rust {
            if !self.is_at(">", i) {
                return None;
            }
            i += 1;
        }
        self.position += i;
        Some(function_type(&args, &result))
    }
}
