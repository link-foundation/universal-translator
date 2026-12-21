//! Python type hints on parameters, results and assignments, which tell the
//! meta type where one fits. (Arrow functions are read in arrows.rs.)

use super::{Parsed, Parser, assignment};
use crate::formal::lexer::TokenType;
use crate::formal::names::{avoid_reserved, neutral_name};
use crate::meta::{GrammarError, Node, block, name, number, walk};
use std::collections::{HashMap, HashSet};

/// Built-in hints use shared types; application types retain their spelling.
pub fn hint_type(spelling: &str) -> Option<String> {
    let meta = match spelling {
        "int" => "integer",
        "str" => "text",
        "bool" => "boolean",
        "None" => "nothing",
        "list[int]" | "List[int]" => "array",
        "float" => "real",
        "" => return None,
        _ => return Some(format!("source:{spelling}")),
    };
    Some(meta.to_owned())
}

/// Words that start a Python statement and may be followed by `:`.
const PYTHON_KEYWORDS: [&str; 9] = [
    "else", "elif", "try", "except", "finally", "with", "lambda", "class", "def",
];

fn binding_key(variable: &str) -> String {
    neutral_name(variable).replace('-', "")
}

impl Parser {
    // Limit const declarations to scalar literals. Rust requires an explicit
    // type and a terminator. Go can infer a type and insert the semicolon.
    pub(super) fn literal_constant(&mut self) -> Parsed {
        let line = self.next()?.line;
        if self.syntax.id == "go" && self.accept("(") {
            return self.go_constants();
        }
        let variable = self.constant_name(line)?;
        let (kind, value) = self.constant_value(false)?;
        if self.syntax.id == "rust" {
            self.expect(";")?;
        } else {
            self.end_statement()?;
        }
        Ok(Node::new("Declaration")
            .with("name", variable)
            .with("type", kind)
            .with("value", value)
            .with("mutable", false))
    }

    fn constant_name(&mut self, line: usize) -> Parsed<String> {
        let id = self.syntax.id;
        let variable = self.expect_name()?;
        if variable == "_"
            || avoid_reserved(variable.clone(), id) != variable
            || self
                .literal_constants
                .insert(variable.clone(), line)
                .is_some()
        {
            return Err(GrammarError::syntax("Expected a fresh constant name", line));
        }
        Ok(variable)
    }

    fn constant_value(&mut self, grouped: bool) -> Parsed<(&'static str, Node)> {
        let line = self.current().line;
        let id = self.syntax.id;
        let rust = id == "rust";
        if rust {
            self.expect(":")?;
        }
        let spelling = if rust && self.accept("&") {
            format!("&{}", self.expect_name()?)
        } else if !rust && self.is("=") {
            String::new()
        } else {
            self.expect_name()?
        };
        if grouped && self.current().line != line {
            return Err(GrammarError::syntax(
                "Expected \"=\" after Go constant type",
                line,
            ));
        }
        self.expect("=")?;
        let value = self.expression()?;
        if grouped
            && value.is("Name")
            && value.str("name") == Some("iota")
            && matches!(spelling.as_str(), "" | "int")
        {
            return Ok(("integer", value));
        }
        let kind = scalar_literal_type(&value, id, &spelling).ok_or_else(|| {
            GrammarError::syntax("Expected a matching scalar constant literal", line)
        })?;
        Ok((kind, value))
    }

    // The lexer skips newlines inside parentheses. Go inserts a semicolon
    // after a name or literal at the end of a physical line, even in a group.
    pub(crate) fn go_specification_end(&self) -> bool {
        let previous = &self.tokens[self.position - 1];
        let line = previous.line + previous.value.matches('\n').count();
        self.is(")")
            || self.is(";")
            || self.current().line > line
            || (self.kind(0) == TokenType::Comment && !self.current().block)
    }

    pub(crate) fn go_literal_initializer(
        &mut self,
        spelling: &str,
    ) -> Parsed<(&'static str, Node)> {
        let line = self.current().line;
        let value = self.expression()?;
        let kind = scalar_literal_type(&value, "go", spelling)
            .ok_or_else(|| GrammarError::syntax("Expected a matching Go literal", line))?;
        Ok((kind, value))
    }

    fn go_constants(&mut self) -> Parsed {
        let mut statements = Vec::new();
        let mut previous = None;
        let mut index = 0;
        let mut uses_iota = false;
        while !self.accept(")") {
            if self.kind(0) == TokenType::Comment {
                statements.push(self.item()?);
                continue;
            }
            let line = self.current().line;
            let variable = self.constant_name(line)?;
            // An omitted initializer repeats the expression, with iota
            // evaluated at this declaration's index, not its previous value.
            if !self.go_specification_end() {
                previous = Some(self.constant_value(true)?);
            }
            let (kind, initializer) = previous
                .as_ref()
                .filter(|_| self.go_specification_end())
                .ok_or_else(|| {
                    GrammarError::syntax("Expected a Go constant specification", line)
                })?;
            let value = if initializer.is("Name") {
                uses_iota = true;
                number(f64::from(index))
            } else {
                initializer.clone()
            };
            statements.push(
                Node::new("Declaration")
                    .with("name", variable)
                    .with("type", *kind)
                    .with("value", value)
                    .with("mutable", false),
            );
            index += 1;
            self.accept(";");
        }
        if uses_iota
            && self.tokens.iter().enumerate().any(|(i, token)| {
                token.kind == TokenType::Name
                    && token.value == "iota"
                    && (i == 0 || self.tokens[i - 1].value != "=")
            })
        {
            return Err(GrammarError::syntax(
                "Unsupported Go iota binding",
                self.current().line,
            ));
        }
        self.end_statement()?;
        Ok(Node::new("Statements").with("statements", statements))
    }

    // The generic import reader collects text to the newline. Validate the
    // complete dotted form first so an invalid statement isn't swallowed.
    pub(super) fn is_from_import(&self) -> bool {
        if self.peek(2).value == "import" {
            return true;
        }
        if self.syntax.id != "python" || !self.is_at(".", 2) {
            return false;
        }
        let identifier = |offset| {
            let token = self.peek(offset);
            token.kind == TokenType::Name
                && avoid_reserved(token.value.clone(), "python") == token.value
        };
        if !identifier(1) {
            return false;
        }
        let mut offset = 2;
        while self.is_at(".", offset) {
            if !identifier(offset + 1) {
                return false;
            }
            offset += 2;
        }
        if !self.is_at("import", offset) {
            return false;
        }
        offset += 1;
        if self.is_at("*", offset) {
            offset += 1;
        } else {
            loop {
                if !identifier(offset) {
                    return false;
                }
                offset += 1;
                if self.is_at("as", offset) {
                    if !identifier(offset + 1) {
                        return false;
                    }
                    offset += 2;
                }
                if !self.is_at(",", offset) {
                    break;
                }
                offset += 1;
            }
        }
        self.is_at(";", offset) || matches!(self.kind(offset), TokenType::Newline | TokenType::End)
    }

    pub(super) fn return_boundary(&self, offset: usize) -> bool {
        matches!(
            self.kind(offset),
            TokenType::Newline | TokenType::End | TokenType::Dedent | TokenType::Comment
        ) || self.is_at(";", offset)
            || self.is_at("}", offset)
    }

    pub(super) fn has_conditional_return(&self) -> bool {
        let marker = match self.syntax.id {
            "python" => "if",
            "javascript" | "typescript" => "?",
            _ => return false,
        };
        (0..)
            .take_while(|&offset| !self.return_boundary(offset))
            .any(|offset| self.is_at(marker, offset))
    }

    fn check_conditional_value(&self) -> Parsed<()> {
        if (self.syntax.id == "python" && self.is("lambda")) || self.is("if") || self.is("else") {
            return Err(GrammarError::syntax(
                "Expected a conditional expression operand",
                self.current().line,
            ));
        }
        Ok(())
    }

    /// The condition is evaluated first. Only the chosen return executes.
    /// A nested conditional on the right becomes an elif.
    pub(super) fn conditional_return(&mut self, depth: usize) -> Parsed {
        if depth > 32 {
            return Err(GrammarError::syntax(
                "Conditional return is nested too deeply",
                self.current().line,
            ));
        }
        self.check_conditional_value()?;
        let python = self.syntax.id == "python";
        if self.closing_parenthesis(0).is_some_and(|closing| {
            self.return_boundary(closing + 1)
                || self.is_at(")", closing + 1)
                || (!python && self.is_at(":", closing + 1))
        }) {
            self.expect("(")?;
            let inner = self.conditional_return(depth + 1)?;
            self.expect(")")?;
            return Ok(inner);
        }
        let first = self.concrete_rule("expression", |p| p.value_expression(true))?;
        if !self.accept(if python { "if" } else { "?" }) {
            return Ok(Node::new("Return").with("value", first));
        }
        self.conditional_branches(first, depth)
    }

    fn conditional_branches(&mut self, first: Node, depth: usize) -> Parsed {
        let python = self.syntax.id == "python";
        self.check_conditional_value()?;
        let (condition, result) = if python {
            let result = crate::meta::callables::conditional_invocation(&first)
                .cloned()
                .unwrap_or_else(|| Node::new("Return").with("value", first));
            (
                self.concrete_rule("expression", |p| p.value_expression(true))?,
                result,
            )
        } else {
            (first, self.conditional_return(depth + 1)?)
        };
        self.expect(if python { "else" } else { ":" })?;
        let other = self.conditional_return(depth + 1)?;
        let otherwise = if other.is("If") {
            other
        } else {
            block(vec![other])
        };
        Ok(Node::new("If")
            .with("condition", condition)
            .with("then", block(vec![result]))
            .with("otherwise", otherwise))
    }

    fn invoked_conditional(&mut self) -> Parsed {
        let line = self.current().line;
        let cpp = self.syntax.id == "cpp";
        if cpp {
            self.expect("[")?;
            self.expect("=")?;
            self.expect("]")?;
        }
        let parameters = self.parameter_list()?;
        if cpp {
            self.expect("->")?;
        }
        let spelling = self.expect_name()?;
        let supported = if cpp {
            matches!(spelling.as_str(), "int" | "double" | "bool" | "void")
        } else {
            matches!(spelling.as_str(), "int" | "float64" | "bool" | "string")
        };
        if !supported {
            return Err(GrammarError::syntax(
                "Unsupported conditional function result",
                line,
            ));
        }
        let closure = self.lambda_block(&parameters, super::types::source_type(&spelling))?;
        if !parameters.is_empty() || closure.is("Lambda") {
            return Ok(closure);
        }
        if crate::meta::callables::conditional_body(&closure).is_none()
            || !self.is(")")
            || !self.is_at("(", 1)
            || !self.is_at(")", 2)
        {
            return Err(GrammarError::syntax(
                "Expected an immediately invoked conditional",
                line,
            ));
        }
        Ok(closure)
    }

    fn rust_conditional_arm(&mut self, depth: usize) -> Parsed {
        self.expect("{")?;
        let result = if self.is("if") {
            self.rust_conditional(depth + 1)?
        } else {
            Node::new("Return").with("value", self.expression()?)
        };
        self.expect("}")?;
        Ok(block(vec![result]))
    }

    fn rust_conditional(&mut self, depth: usize) -> Parsed {
        if depth > 32 {
            return Err(GrammarError::syntax(
                "Conditional expression is nested too deeply",
                self.current().line,
            ));
        }
        self.expect("if")?;
        let condition = self.expression()?;
        let then = self.rust_conditional_arm(depth)?;
        self.expect("else")?;
        let otherwise = if self.is("if") {
            self.rust_conditional(depth + 1)?
        } else {
            self.rust_conditional_arm(depth)?
        };
        Ok(Node::new("If")
            .with("condition", condition)
            .with("then", then)
            .with("otherwise", otherwise))
    }

    pub(super) fn value_expression(&mut self, operand: bool) -> Parsed {
        let start = self.position;
        if (self.syntax.id == "go"
            && self.is_at("(", 1)
            && self.is_at(")", 2)
            && self.is_at("{", 4)
            && self.accept("func"))
            || (self.syntax.id == "cpp" && self.is("[") && self.is_at("=", 1))
        {
            return self.invoked_conditional();
        }
        if self.syntax.id == "rust" && self.is("if") {
            let branch = self.rust_conditional(0)?;
            return self.conditional_value(start, branch);
        }
        if let Some(lambda) = self.lambda_expression()? {
            return Ok(lambda);
        }
        let value = self.binary(0)?;
        let marker = match self.syntax.id {
            "python" => "if",
            "javascript" | "typescript" | "c" | "objc" => "?",
            _ => return self.assignment_expression(value),
        };
        if operand || !self.accept(marker) {
            return self.assignment_expression(value);
        }
        // A nested expression must run at its original evaluation point.
        // A zero-argument block preserves order without evaluating both arms.
        let branch = self.conditional_branches(value, 0)?;
        self.conditional_value(start, branch)
    }

    pub(super) fn conditional_value(&self, start: usize, branch: Node) -> Parsed {
        let mut unsupported = false;
        walk(&branch, |item| {
            let reference = if item.is("Name") {
                item.str("name")
            } else {
                item.str("callee")
            };
            if let Some(head) = reference.and_then(|name| name.split(['.', ' ']).next()) {
                unsupported |= matches!(head, "eval" | "arguments")
                    || (self.syntax.id == "python"
                        && matches!(head, "locals" | "vars" | "super" | "exec" | "None"))
                    || (head.bytes().all(|c| c.is_ascii_lowercase())
                        && avoid_reserved(head.to_owned(), self.syntax.id) != head);
            }
        });
        if unsupported {
            return Err(GrammarError::syntax(
                "Unsupported name in conditional expression",
                self.tokens[start].line,
            ));
        }
        let target = Node::new("BlockLambda")
            .with("parameters", Vec::<String>::new())
            .with("body", block(vec![branch]));
        Ok(Node::new("Invoke")
            .with("target", target)
            .with("arguments", Vec::<Node>::new()))
    }

    /// Only accept fresh declarations without shadowing and ordinary
    /// writes to previously seen names. Cache first uses across swaps.
    fn check_binding_targets(
        &mut self,
        variables: &[String],
        targets: &HashSet<String>,
        start: usize,
        rhs: usize,
        declares: bool,
    ) -> Parsed<()> {
        let first = self.binding_first_uses.get_or_insert_with(|| {
            let mut first = HashMap::new();
            for (index, token) in self.tokens.iter().enumerate() {
                if token.kind == TokenType::Name {
                    first.entry(binding_key(&token.value)).or_insert(index);
                }
            }
            first
        });
        let line = self.tokens[start].line;
        for variable in variables {
            let index = first[&binding_key(variable)];
            if declares && index < start {
                return Err(GrammarError::syntax(
                    "Expected fresh declaration names",
                    line,
                ));
            }
            if !declares && (index >= start || self.tokens[index].value != *variable) {
                return Err(GrammarError::syntax(
                    "Expected existing Go assignment names",
                    line,
                ));
            }
        }
        if declares
            && self.tokens[rhs..self.position].iter().any(|token| {
                (token.kind == TokenType::Name && targets.contains(&binding_key(&token.value)))
                    || (matches!(self.syntax.id, "javascript" | "typescript")
                        && (token.quote == Some('`') || token.value == "eval"))
            })
        {
            return Err(GrammarError::syntax(
                "Declaration shadows an initializer name",
                line,
            ));
        }
        Ok(())
    }

    pub(super) fn starts_list_declaration(&self) -> bool {
        match self.syntax.id {
            "rust" => self.is("let") && self.is_at("(", 1),
            "javascript" | "typescript" => {
                (self.is("let") || self.is("const")) && self.is_at("[", 1)
            }
            _ => false,
        }
    }

    fn list_values(
        &mut self,
        temporaries: &[String],
        delimiter: Option<&str>,
        close: &str,
    ) -> Parsed<Vec<Node>> {
        let wrapped = delimiter.is_some()
            || (self.syntax.id == "python"
                && self
                    .closing_parenthesis(0)
                    .is_some_and(|closing| self.return_boundary(closing + 1)));
        if wrapped {
            self.expect(delimiter.unwrap_or("("))?;
        }
        let mut statements = Vec::new();
        for (index, temp) in temporaries.iter().enumerate() {
            if index > 0 {
                self.expect(",")?;
            }
            statements.push(
                Node::new("Declaration")
                    .with("name", temp.clone())
                    .with("value", self.expression()?)
                    .with("mutable", false),
            );
        }
        if wrapped {
            self.accept(",");
            self.expect(close)?;
        }
        Ok(statements)
    }

    /// Evaluate the entire right side before rebinding any target. Only
    /// accept explicit equal-length lists with distinct simple targets.
    pub(super) fn multiple_assignment(&mut self) -> Parsed {
        let start = self.position;
        let keyword = if self.starts_list_declaration() {
            Some(self.next_value()?)
        } else {
            None
        };
        let delimiter = if keyword.is_some() {
            Some(self.next_value()?)
        } else {
            None
        };
        let grouped = delimiter.is_some() || (self.syntax.id == "python" && self.accept("("));
        let close = if delimiter.as_deref() == Some("[") {
            "]"
        } else {
            ")"
        };
        let mut mutabilities = Vec::new();
        let mut targets = HashSet::new();
        let mut temporaries = Vec::new();
        let mut variables = Vec::new();
        loop {
            let line = self.current().line;
            let mutable = if self.syntax.id == "rust" {
                self.accept("mut")
            } else {
                keyword.as_deref() != Some("const")
            };
            mutabilities.push(mutable);
            let temp = self.private_binding_name("utAssignment", self.position);
            let variable = if self.syntax.id == "rust" && !mutable {
                self.constant_name(line)?
            } else {
                self.expect_name()?
            };
            let key = if self.syntax.id != "python" {
                binding_key(&variable)
            } else {
                neutral_name(&variable)
            };
            if !variable
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || c == b'_')
                || variable.starts_with(|c: char| c.is_ascii_digit())
                || key.is_empty()
                || (self.syntax.id == "python" && variable == "__debug__")
                || (matches!(self.syntax.id, "javascript" | "typescript")
                    && matches!(variable.as_str(), "eval" | "arguments"))
                || !targets.insert(key)
                || avoid_reserved(variable.clone(), self.syntax.id) != variable
            {
                return Err(GrammarError::syntax(
                    "Expected distinct assignment names",
                    line,
                ));
            }
            variables.push(variable);
            temporaries.push(temp);
            if !self.accept(",") || (grouped && self.is(close)) {
                break;
            }
        }
        if grouped {
            self.expect(close)?;
            if variables.len() < 2 {
                return Err(GrammarError::syntax(
                    "Expected multiple bindings",
                    self.current().line,
                ));
            }
        }
        let short = self.syntax.id == "go" && self.accept(":=");
        if !short {
            self.expect("=")?;
        }
        let rhs = self.position;
        let declares = keyword.is_some() || short;
        let packed = self.unpack_call(variables.len())?;
        let (mut statements, packed_name) = if let Some((statement, id)) = packed {
            (vec![statement], Some(id))
        } else {
            (
                self.list_values(&temporaries, delimiter.as_deref(), close)?,
                None,
            )
        };
        if self.syntax.id != "python" {
            self.check_binding_targets(&variables, &targets, start, rhs, declares)?;
        }
        if self.syntax.id == "rust" {
            self.expect(";")?;
        } else {
            self.end_statement()?;
        }
        for (index, ((variable, temp), mutable)) in variables
            .into_iter()
            .zip(temporaries)
            .zip(mutabilities)
            .enumerate()
        {
            let value = if let Some(id) = &packed_name {
                Node::new("Index")
                    .with("array", name(id.clone()))
                    .with("index", number(index as f64))
            } else {
                name(temp)
            };
            statements.push(if declares {
                Node::new("Declaration")
                    .with("name", variable)
                    .with("mutable", mutable)
                    .with("value", value)
            } else {
                assignment(variable, "=", value)
            });
        }
        Ok(Node::new("Statements").with("statements", statements))
    }

    /// A Python hint ends at `:`, `=`, `,` or `)` outside brackets, so
    /// `dict[str, int]` is read whole.
    pub(crate) fn type_hint(&mut self) -> Parsed<Option<String>> {
        let mut words = Vec::new();
        let mut depth = 0i64;
        while !matches!(self.kind(0), TokenType::Newline | TokenType::End) {
            if depth == 0 && [":", "=", ",", ")", "]"].iter().any(|stop| self.is(stop)) {
                break;
            }
            if self.is("[") {
                depth += 1;
            } else if self.is("]") {
                depth -= 1;
            }
            words.push(self.next_value()?);
        }
        Ok(hint_type(&words.concat()))
    }

    /// Python: `name: hint [= value]`
    pub(crate) fn is_annotated_assignment(&self) -> bool {
        self.syntax.id == "python"
            && self.kind(0) == TokenType::Name
            && !PYTHON_KEYWORDS.contains(&self.value(0))
            && self.is_at(":", 1)
    }

    /// `total: int = 0` assigns as `total = 0` does, with the hinted type;
    /// a hint without a value (`total: int`) assigns nothing.
    pub(crate) fn annotated_assignment(&mut self) -> Parsed {
        let variable = self.next_value()?;
        self.expect(":")?;
        let kind = self.type_hint()?;
        if !self.accept("=") {
            self.end_statement()?;
            return Ok(Node::new("Statements").with("statements", Vec::<Node>::new()));
        }
        let value = self.expression()?;
        self.end_statement()?;
        Ok(Node::new("Assignment")
            .with("name", variable)
            .with("operator", "=")
            .with("value", value)
            .with_opt("type", kind))
    }
}

fn scalar_literal_type(value: &Node, id: &str, spelling: &str) -> Option<&'static str> {
    let go = id == "go";
    let matches = |word: &str| spelling == word || (go && spelling.is_empty());
    if value.is("Boolean") && matches("bool") {
        return Some("boolean");
    }
    if value.is("Text")
        && value.flag("rustCharacter") != Some(true)
        && matches(if go { "string" } else { "&str" })
    {
        return Some("text");
    }
    if !value.is("Number") {
        return None;
    }
    let n = value.number("value").filter(|n| n.is_finite())?;
    if value.str("type") == Some("real") {
        return matches(if go { "float64" } else { "f64" }).then_some("real");
    }
    let signed = if go {
        matches("int")
    } else {
        matches!(spelling, "i32" | "i64" | "isize")
    };
    let unsigned = !go && matches!(spelling, "u32" | "u64" | "usize");
    (((signed && n >= -2147483648.0) || (unsigned && n >= 0.0)) && n <= 2147483647.0)
        .then_some("integer")
}
