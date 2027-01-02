//! Counting loops: C-style `for (init; condition; update)`, Lua's numeric
//! `for`, range loops such as `for i in 0..n` and Ruby's `(a..b).each`, and
//! the for-each loops over the elements of an array.

use super::{ADDITIVE, Parsed, Parser};
use crate::formal::languages::Blocks;
use crate::formal::lexer::{TokenType, tokenize};
use crate::formal::stepped_range::{
    GROOVY_DYNAMIC_RANGE, JULIA_RANGE_ERROR, KOTLIN_RANGE_ERROR, LUA_RANGE_ERROR, R_DYNAMIC_RANGE,
    R_RANGE_ERROR, RUBY_RANGE_ERROR, RUST_RANGE_ERROR, SCALA_RANGE_ERROR, SWIFT_DYNAMIC_RANGE,
    SWIFT_RANGE_ERROR, empty_r_range, integer_literal, kotlin_range_bound, literal_range_bound,
    lua_range_bound, r_range_bound, rust_stride, scala_range_end,
};
use crate::meta::GrammarError;
use crate::meta::names::neutral_name;
use crate::meta::{MAX_SAFE_INTEGER, Node, add, binary, block, name, number};

/// `++` and `--` written as the compound assignment they stand for.
pub(super) fn step_operator(symbol: &str) -> Option<&'static str> {
    match symbol {
        "++" => Some("+="),
        "--" => Some("-="),
        _ => None,
    }
}

/// The `start` and exclusive `end` of a counting range.
struct Range {
    start: Node,
    end: Node,
    step: Option<Node>,
}

/// What a loop runs over: a counting range or the elements of an array.
enum Over {
    Range(Range),
    Array(Node),
}

const R_SEQUENCE: [&str; 6] = ["base", "::", "seq", ".", "int", "("];
const R_EMPTY_GUARD: [&str; 4] = ["if", "(", "FALSE", ")"];
const NIM_COUNTDOWN: [&str; 4] = ["system", ".", "countdown", "("];

/// The word or symbol that stands between the loop variable and the array in
/// the for-each template of a language, such as `of`, `in`, `:` and `<-`.
fn for_each_opener(template: Option<&str>) -> Option<String> {
    let template = template?;
    let rest = template[template.find("{variable}")? + "{variable}".len()..].trim_start();
    let end = rest.find(|character: char| character.is_whitespace() || character == '{')?;
    let after = rest[end..].trim_start();
    (end > 0 && after.starts_with("{array")).then(|| rest[..end].to_owned())
}

/// The step of a C-style loop update such as `i++` or `i += 1`.
pub(crate) struct Update {
    pub(crate) name: String,
    pub(crate) operator: String,
    pub(crate) value: Node,
}

impl Parser {
    pub(crate) fn private_binding_name(&mut self, prefix: &str, position: usize) -> String {
        // Word boundaries disappear in camel case before digits (x_1 becomes x1).
        let binding_key = |value: &str| neutral_name(value).replace('-', "");
        let names = self.binding_source_names.get_or_insert_with(|| {
            self.tokens
                .iter()
                .filter(|token| token.kind == TokenType::Name)
                .map(|token| binding_key(&token.value))
                .collect()
        });
        let mut candidate = format!("{prefix}{position}");
        let mut suffix = 1;
        while names.contains(&binding_key(&candidate)) {
            candidate = format!("{prefix}{position}Guard{suffix}");
            suffix += 1;
        }
        candidate
    }

    pub(crate) fn do_while_statement(&mut self) -> Parsed {
        // The private flag skips the first condition evaluation. Clear it
        // before the body, so every path back to the condition tests it.
        let first_token = self.position;
        self.expect("do")?;
        let mut statements = self.control_body()?.node_list("statements");
        self.skip_newlines();
        while self.kind(0) == TokenType::Comment {
            statements.push(self.item()?);
            self.skip_newlines();
        }
        self.expect("while")?;
        self.expect("(")?;
        let condition = self.expression()?;
        self.expect(")")?;
        if matches!(self.syntax.id, "javascript" | "typescript") {
            self.accept(";");
        } else {
            self.expect(";")?;
        }

        let flag = self.private_binding_name("utDoFirst", first_token);
        let initialize = Node::new("Declaration")
            .with("name", flag.clone())
            .with("value", number(1.0))
            .with("mutable", true);
        let clear = Node::new("Assignment")
            .with("name", flag.clone())
            .with("operator", "=")
            .with("value", number(0.0));
        statements.insert(0, clear);
        let looped = Node::new("While")
            .with(
                "condition",
                binary("or", binary("notEqual", name(flag), number(0.0)), condition),
            )
            .with("body", block(statements));
        Ok(Node::new("Statements").with("statements", vec![initialize, looped]))
    }

    pub(crate) fn for_statement(&mut self) -> Parsed {
        self.position += 1;
        if self.syntax.id == "kova" && !self.is_at("in", 1) {
            let condition = self.expression()?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", self.block()?));
        }
        let parenthesized = self.syntax.id != "go"
            && self.is("(")
            && (self.syntax.id == "kotlin" || self.syntax.blocks == Blocks::Braces);
        if parenthesized {
            self.expect("(")?;
        }
        // C family: for (init; condition; update)
        if self.has_for_separators(parenthesized) {
            // Assignments and var may stay live after a JS loop. Only
            // raise them from a while when the liveness check permits.
            let scoped = self.syntax.version == Some("es5")
                || !matches!(self.syntax.id, "javascript" | "typescript")
                || self.is("let");
            let initial = self.statement()?;
            let condition = self.expression()?;
            self.expect(";")?;
            let update = self.for_update()?;
            if parenthesized {
                self.expect(")")?;
            }
            let body = self.control_body()?;
            return classic_loop(initial, condition, update, body, scoped);
        }
        if self.syntax.id == "go" {
            return self.go_for();
        }
        // The loop variable may follow a declaration or a type: for my $i
        // (...), for (const x of ...), for (int x : ...)
        self.skip_declarators();
        if self.syntax.family.unwrap_or(self.syntax.id) == "rust" {
            self.accept("&");
        }
        if self.syntax.id == "python" && self.is_at(",", 1) {
            return self.python_enumerate();
        }
        if self.syntax.id == "lua" && self.is_at(",", 1) {
            return self.lua_for_each();
        }
        let variable = self.expect_name()?;
        if self.syntax.id == "lua" {
            self.numeric_for(variable)
        } else {
            self.range_for(variable, parenthesized)
        }
    }

    /// Go: `for condition { ... }`, `for i := range n`, `for _, x := range a`
    fn go_for(&mut self) -> Parsed {
        if self.is_at(",", 1) {
            self.position += 2;
            let variable = self.expect_name()?;
            self.expect(":=")?;
            self.expect("range")?;
            let array = self.expression()?;
            let body = self.block()?;
            return Ok(for_each_node(variable, array, body));
        }
        if !self.is_at("range", 1) && !self.is_at(":=", 1) {
            let condition = self.expression()?;
            let body = self.block()?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", body));
        }
        let variable = self.expect_name()?;
        self.range_for(variable, false)
    }

    /// PHP: `foreach ($a as $x)`, D: `foreach (x; a)`, C#: `foreach (T x in a)`
    pub(crate) fn foreach_statement(&mut self) -> Parsed {
        let first_token = self.position;
        self.position += 1;
        self.expect("(")?;
        let id = self.syntax.id;
        let binding_start = self.position;
        self.skip_declarators();
        let first = self.expression()?;
        let inferred = self.position == binding_start + 1;
        self.expect(match id {
            "php" => "as",
            "d" => ";",
            _ => "in",
        })?;
        let second = self.expression()?;
        if id == "d" && self.accept("..") {
            return self.d_for_range(first, second, inferred, first_token);
        }
        self.expect(")")?;
        let body = self.block()?;
        let (element, array) = if id == "php" {
            (second, first)
        } else {
            (first, second)
        };
        let variable = element.str("name").unwrap_or_default().to_owned();
        Ok(for_each_node(variable, array, body))
    }

    fn d_for_range(
        &mut self,
        iterator: Node,
        start: Node,
        inferred: bool,
        first_token: usize,
    ) -> Parsed {
        let end = self.expression()?;
        let index = iterator
            .str("name")
            .filter(|_| inferred && iterator.is("Name"));
        let valid_bound = |bound: &Node| {
            bound
                .number("value")
                .is_some_and(|value| (f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(&value))
        };
        let Some(index) = index.filter(|_| {
            literal_range_bound(&start, &end, &number(1.0), 0).is_some()
                && valid_bound(&start)
                && valid_bound(&end)
        }) else {
            return Err(GrammarError::syntax(
                "D foreach ranges require an inferred value binding and literal signed 32-bit bounds",
                self.current().line,
            ));
        };
        self.expect(")")?;
        let mut statements = self.block()?.node_list("statements");
        // The loop variable is a fresh value copy, separate from the cursor.
        let variable = self.private_binding_name("utDRange", first_token);
        let copy = Node::new("Declaration")
            .with("name", index)
            .with("value", name(&variable))
            .with("mutable", true);
        statements.insert(0, copy);
        let range = Range {
            start,
            end,
            step: None,
        };
        Ok(counting_node(variable, range, block(statements)))
    }

    /// The words that declare a loop variable, or give its type, before it.
    fn skip_declarators(&mut self) {
        while self.kind(0) == TokenType::Name
            && self.kind(1) == TokenType::Name
            && !["in", "of", "as"].contains(&self.value(1))
        {
            self.position += 1;
        }
        if self.syntax.id == "cpp"
            && self.is("std")
            && self.is_at("::", 1)
            && matches!(self.value(2), "int64_t" | "string")
            && self.kind(3) == TokenType::Name
            && self.is_at(":", 4)
        {
            self.position += 3;
        }
    }

    /// Lua: `for _, x in ipairs(a) do ... end`
    fn lua_for_each(&mut self) -> Parsed {
        self.position += 2;
        let variable = self.expect_name()?;
        for word in ["in", "ipairs", "("] {
            self.expect(word)?;
        }
        let array = self.expression()?;
        self.expect(")")?;
        let body = self.block()?;
        self.close_keyword_block()?;
        Ok(for_each_node(variable, array, body))
    }

    /// Lua: `for i = first, last [, stride] do ... end`
    pub(crate) fn numeric_for(&mut self, variable: String) -> Parsed {
        self.expect("=")?;
        let start = self.expression()?;
        self.expect(",")?;
        let last = self.expression()?;
        let step = if self.accept(",") {
            Some(self.expression()?)
        } else {
            None
        };
        let end = if let Some(stride) = &step {
            number(
                lua_range_bound(&start, &last, stride, false)
                    .ok_or_else(|| GrammarError::syntax(LUA_RANGE_ERROR, self.current().line))?,
            )
        } else {
            add(last, number(1.0))
        };
        let body = self.block()?;
        self.close_keyword_block()?;
        let range = Range { start, end, step };
        Ok(counting_node(variable, range, body))
    }

    /// `for i in range`, `for my $i (range)`, `for (i <- range)`
    pub(crate) fn range_for(&mut self, variable: String, parenthesized: bool) -> Parsed {
        let opener = self.syntax.for_in.unwrap_or("in");
        let each = for_each_opener(self.syntax.for_each);
        let over = each
            .filter(|each| each != opener && self.is(each))
            .unwrap_or_else(|| opener.to_owned());
        self.expect(&over)?;
        if self.syntax.family.unwrap_or(self.syntax.id) == "rust" {
            self.accept("&");
        }
        let conversion = ["base", "::", "as", ".", "double", "("];
        let wide = self.syntax.id == "r"
            && conversion
                .iter()
                .enumerate()
                .all(|(i, part)| self.is_at(part, i));
        if wide {
            self.position += conversion.len();
        }
        let range = self.range_expression(over != opener)?;
        if wide {
            if matches!(range, Over::Array(_)) {
                return Err(GrammarError::syntax(
                    "Expected an R integer range",
                    self.current().line,
                ));
            }
            self.expect(")")?;
        }
        if opener == "(" || parenthesized {
            self.expect(")")?;
        }
        let body = self.control_body()?;
        self.close_keyword_block()?;
        Ok(match range {
            Over::Array(array) => for_each_node(variable, array, body),
            Over::Range(range) => counting_node(variable, range, body),
        })
    }

    /// JavaScript and TypeScript can use one statement in place of a block.
    pub(super) fn control_body(&mut self) -> Parsed {
        // A native method may return a value through a final if/else.
        if self.rattle_native || self.rattle_value {
            return self.rattle_value_branch();
        }
        if !matches!(self.syntax.id, "javascript" | "typescript") {
            return self.block();
        }
        let mut statements = Vec::new();
        self.skip_newlines();
        while self.kind(0) == TokenType::Comment {
            statements.push(self.item()?);
            self.skip_newlines();
        }
        if self.is("{") {
            statements.extend(self.block()?.node_list("statements"));
        } else if self.is("let") || self.is("const") {
            return Err(GrammarError::syntax(
                "A lexical declaration requires a block",
                self.current().line,
            ));
        } else if !self.accept(";") {
            let body = self.statement()?;
            if body.is("Statements") {
                statements.extend(body.node_list("statements"));
            } else {
                statements.push(body);
            }
        }
        Ok(block(statements))
    }

    /// Ruby range and numeric iteration methods with blocks.
    pub(crate) fn ruby_loop_method(&self) -> Option<&'static str> {
        let receiver = self.closing_parenthesis(0)?;
        if !self.is_at(".", receiver + 1) {
            return None;
        }
        if self.is_at("each", receiver + 2) {
            return Some("each");
        }
        if self.is_at("step", receiver + 2) {
            let arguments_end = self.closing_parenthesis(receiver + 3)?;
            return self.is_at("do", arguments_end + 1).then_some("step");
        }
        None
    }

    pub(crate) fn ruby_loop(&mut self, method: &str) -> Parsed {
        self.expect("(")?;
        let range = if method == "step" {
            Over::Range(self.ruby_stepped_range()?)
        } else {
            let range = self.range_expression(false)?;
            for word in [")", ".", "each"] {
                self.expect(word)?;
            }
            range
        };
        self.expect("do")?;
        self.expect("|")?;
        let variable = self.expect_name()?;
        self.expect("|")?;
        let body = self.block()?;
        self.close_keyword_block()?;
        Ok(match range {
            Over::Array(array) => for_each_node(variable, array, body),
            Over::Range(range) => counting_node(variable, range, body),
        })
    }

    fn ruby_stepped_range(&mut self) -> Parsed<Range> {
        let start = self.binary(ADDITIVE)?;
        let operator = self.value(0);
        let range = matches!(operator, ".." | "...");
        let adjustment = i64::from(operator != "...");
        let last = if range {
            self.position += 1;
            Some(self.binary(ADDITIVE)?)
        } else {
            None
        };
        for word in [")", ".", "step", "("] {
            self.expect(word)?;
        }
        let last = if let Some(last) = last {
            last
        } else {
            let last = self.expression()?;
            self.expect(",")?;
            last
        };
        let step = self.expression()?;
        self.expect(")")?;
        let end = literal_range_bound(&start, &last, &step, adjustment)
            .filter(|_| !range || step.number("value").is_some_and(|stride| stride > 0.0))
            .ok_or_else(|| GrammarError::syntax(RUBY_RANGE_ERROR, self.current().line))?;
        Ok(Range {
            start,
            end: number(end),
            step: Some(step),
        })
    }

    fn has_for_separators(&self, parenthesized: bool) -> bool {
        let mut nested = 0;
        for token in &self.tokens[self.position.min(self.tokens.len() - 1)..] {
            match (token.kind, token.value.as_str()) {
                (TokenType::End | TokenType::Newline, _) => break,
                // A nested call such as Perl scalar(@{$items}) is part of the header.
                (TokenType::Symbol, "{") if nested == 0 => break,
                (TokenType::Symbol, ")") if parenthesized && nested == 0 => break,
                (TokenType::Symbol, ";") if nested == 0 => return true,
                (TokenType::Symbol, "(") => nested += 1,
                (TokenType::Symbol, ")") => nested -= 1,
                _ => continue,
            }
        }
        false
    }

    pub(crate) fn for_update(&mut self) -> Parsed<Update> {
        if self.syntax.id != "go"
            && let Some(operator) = step_operator(self.value(0))
        {
            self.position += 1;
            return Ok(Update {
                name: self.expect_name()?,
                operator: operator.to_owned(),
                value: number(1.0),
            });
        }
        let name = self.expect_name()?;
        let written = self.next_value()?;
        if let Some(operator) = step_operator(&written) {
            return Ok(Update {
                name,
                operator: operator.to_owned(),
                value: number(1.0),
            });
        }
        if !["+=", "-=", "*=", "/=", "="].contains(&written.as_str()) {
            return Err(GrammarError::syntax(
                format!("Unsupported loop update \"{written}\""),
                self.current().line,
            ));
        }
        Ok(Update {
            name,
            operator: written,
            value: self.expression()?,
        })
    }

    fn is_range_operator(&self) -> bool {
        let value = self.value(0);
        ["until", "..<", "...", "..", "..=", "to"].contains(&value)
            || (value == "downTo" && self.syntax.id == "kotlin")
            || (value == ":" && ["julia", "r"].contains(&self.syntax.id))
    }

    fn kotlin_progression(
        &mut self,
        start: &Node,
        operator: &str,
        last: &Node,
    ) -> Parsed<Option<(f64, f64)>> {
        if self.syntax.id != "kotlin" || !matches!(operator, ".." | "..<" | "until" | "downTo") {
            return Ok(None);
        }
        let descending = operator == "downTo";
        let stride = if self.accept("step") {
            self.binary(ADDITIVE)?
        } else if descending {
            number(1.0)
        } else {
            return Ok(None);
        };
        let (limit, magnitude) = kotlin_range_bound(start, last, &stride, 0)
            .zip(stride.number("value").filter(|step| *step > 0.0))
            .ok_or_else(|| GrammarError::syntax(KOTLIN_RANGE_ERROR, self.current().line))?;
        let direction = if descending { -1.0 } else { 1.0 };
        let adjustment = if matches!(operator, "until" | "..<") {
            0.0
        } else {
            direction
        };
        Ok(Some((limit as f64 + adjustment, direction * magnitude)))
    }

    fn swift_stride(&mut self) -> Parsed<Over> {
        self.position += 3;
        self.expect("(")?;
        self.expect("from")?;
        self.expect(":")?;
        let start = self.expression()?;
        self.expect(",")?;
        let inclusive = self.accept("through");
        if !inclusive {
            self.expect("to")?;
        }
        self.expect(":")?;
        let last = self.expression()?;
        self.expect(",")?;
        self.expect("by")?;
        self.expect(":")?;
        let step = self.expression()?;
        self.expect(")")?;
        let end = literal_range_bound(&start, &last, &step, i64::from(inclusive))
            .ok_or_else(|| GrammarError::syntax(SWIFT_RANGE_ERROR, self.current().line))?;
        Ok(Over::Range(Range {
            start,
            end: number(end),
            step: Some(step),
        }))
    }

    fn rust_step_reversed(&self) -> Option<bool> {
        if self.syntax.id != "rust" {
            return None;
        }
        let receiver = self.closing_parenthesis(0)?;
        if !self.is_at(".", receiver + 1) {
            return None;
        }
        if self.is_at("step_by", receiver + 2) {
            return Some(false);
        }
        ["rev", "(", ")"]
            .into_iter()
            .enumerate()
            .all(|(offset, word)| self.is_at(word, receiver + 2 + offset))
            .then_some(true)
    }

    fn rust_range_literal(&mut self, suffix: &str) -> Parsed<i64> {
        let sign = if self.accept("-") { -1 } else { 1 };
        let token = self.next()?;
        let value = token.value.parse::<i64>().ok().filter(|value| {
            token.kind == TokenType::Number
                && token
                    .rust_integer_suffix
                    .is_none_or(|written| written == suffix)
                && (0..=MAX_SAFE_INTEGER as i64).contains(value)
        });
        value
            .map(|value| value * sign)
            .ok_or_else(|| GrammarError::syntax(RUST_RANGE_ERROR, token.line))
    }

    fn rust_stepped_range(&mut self, reversed: bool) -> Parsed<Over> {
        self.expect("(")?;
        let first = self.rust_range_literal("i64")?;
        let inclusive = self.accept("..=");
        if !inclusive {
            self.expect("..")?;
        }
        let last = self.rust_range_literal("i64")?;
        self.expect(")")?;
        if reversed {
            for word in [".", "rev", "(", ")"] {
                self.expect(word)?;
            }
        }
        let magnitude = if !reversed || self.is(".") {
            for word in [".", "step_by", "("] {
                self.expect(word)?;
            }
            let magnitude = self.rust_range_literal("usize")?;
            self.expect(")")?;
            magnitude
        } else {
            1
        };
        let (start, end, direction) = if reversed {
            (last - i64::from(!inclusive), first - 1, -1)
        } else {
            (first, last + i64::from(inclusive), 1)
        };
        let stride = rust_stride(&number(magnitude as f64))
            .filter(|_| {
                [start, end]
                    .into_iter()
                    .all(|value| value.abs() <= MAX_SAFE_INTEGER as i64)
            })
            .ok_or_else(|| GrammarError::syntax(RUST_RANGE_ERROR, self.current().line))?;
        Ok(Over::Range(Range {
            start: number(start as f64),
            end: number(end as f64),
            step: Some(number((direction * stride) as f64)),
        }))
    }

    fn nim_countdown(&mut self) -> Parsed<Over> {
        for token in NIM_COUNTDOWN {
            self.expect(token)?;
        }
        let start = self.expression()?;
        self.expect(",")?;
        let last = self.expression()?;
        let stride = if self.accept(",") {
            self.expression()?
        } else {
            number(1.0)
        };
        self.expect(")")?;
        let magnitude = integer_literal(&stride)
            .filter(|value| *value > 0)
            .ok_or_else(|| {
                GrammarError::syntax(
                    "Nim countdown requires a positive literal integer stride",
                    self.current().line,
                )
            })?;
        let step = number(-magnitude as f64);
        let end = literal_range_bound(&start, &last, &step, 1).ok_or_else(|| {
            GrammarError::syntax(
                "Nim countdown requires a safe literal range",
                self.current().line,
            )
        })?;
        Ok(Over::Range(Range {
            start,
            end: number(end),
            step: Some(step),
        }))
    }

    fn r_sequence_guard(&self) -> Option<bool> {
        if self.syntax.id != "r" {
            return None;
        }
        let matches = |tokens: &[&str], offset| {
            tokens
                .iter()
                .enumerate()
                .all(|(index, token)| self.is_at(token, offset + index))
        };
        if matches(&R_SEQUENCE, 0) {
            return Some(false);
        }
        (matches(&R_EMPTY_GUARD, 0) && matches(&R_SEQUENCE, R_EMPTY_GUARD.len())).then_some(true)
    }

    fn r_stepped_range(&mut self, guarded: bool) -> Parsed<Over> {
        self.position += R_SEQUENCE.len() + if guarded { R_EMPTY_GUARD.len() } else { 0 };
        let start = self.expression()?;
        self.expect(",")?;
        let last = self.expression()?;
        self.expect(",")?;
        if self.accept("by") {
            self.expect("=")?;
        }
        let step = self.expression()?;
        self.expect(")")?;
        if guarded {
            for token in ["else", "base", "::", "integer", "(", ")"] {
                self.expect(token)?;
            }
        }
        let end = r_range_bound(&start, &last, &step, true)
            .filter(|_| {
                guarded
                    == empty_r_range(
                        start.number("value").unwrap_or_default(),
                        last.number("value").unwrap_or_default(),
                        step.number("value").unwrap_or_default(),
                    )
            })
            .ok_or_else(|| GrammarError::syntax(R_RANGE_ERROR, self.current().line))?;
        Ok(Over::Range(Range {
            start,
            end: number(end),
            step: Some(step),
        }))
    }

    /// The range a loop counts over, or the array when the loop visits its
    /// elements: `for x in a`, `for (const x of a)`.
    fn range_expression(&mut self, is_array: bool) -> Parsed<Over> {
        if is_array {
            return Ok(Over::Array(self.expression()?));
        }
        let dynamic_range = match self.syntax.id {
            "r" if self.is("(") && self.is_at("function", 1) => Some(R_DYNAMIC_RANGE),
            "swift" if self.is("(") && self.is_at("{", 1) => Some(SWIFT_DYNAMIC_RANGE),
            "groovy" if self.is("(") && self.is_at("{", 1) => Some(GROOVY_DYNAMIC_RANGE),
            _ => None,
        };
        if let Some(source) = dynamic_range {
            let expected = tokenize(&format!("{source}("), &self.syntax)?;
            let prefix: Vec<_> = expected
                .iter()
                .filter(|token| !matches!(token.kind, TokenType::Newline | TokenType::End))
                .collect();
            if prefix.iter().enumerate().all(|(i, token)| {
                self.peek(i).kind == token.kind && self.peek(i).value == token.value
            }) {
                self.position += prefix.len();
                if source == GROOVY_DYNAMIC_RANGE {
                    self.expect("[")?;
                }
                let start = self.expression()?;
                self.expect(",")?;
                let end = self.expression()?;
                if source == GROOVY_DYNAMIC_RANGE {
                    self.expect("]")?;
                }
                self.expect(")")?;
                return Ok(Over::Range(Range {
                    start,
                    end,
                    step: None,
                }));
            }
        }
        if let Some(guarded) = self.r_sequence_guard() {
            return self.r_stepped_range(guarded);
        }
        if self.syntax.id == "swift"
            && self.syntax.version != Some("1")
            && self.is("Swift")
            && self.is_at(".", 1)
            && self.is_at("stride", 2)
        {
            return self.swift_stride();
        }
        if self.syntax.id == "nim"
            && NIM_COUNTDOWN
                .iter()
                .enumerate()
                .all(|(index, token)| self.is_at(token, index))
        {
            return self.nim_countdown();
        }
        if let Some(reversed) = self.rust_step_reversed() {
            return self.rust_stepped_range(reversed);
        }
        if self.accept("range") {
            self.expect("(")?;
            let first = self.expression()?;
            if self.syntax.id == "python" {
                let mut rest = Vec::with_capacity(2);
                while rest.len() < 2 && self.accept(",") && !self.is(")") {
                    rest.push(self.expression()?);
                }
                if rest.len() == 2 {
                    self.accept(",");
                }
                self.expect(")")?;
                let mut rest = rest.into_iter();
                return Ok(Over::Range(match rest.next() {
                    Some(end) => Range {
                        start: first,
                        end,
                        step: rest.next(),
                    },
                    None => Range {
                        start: number(0.0),
                        end: first,
                        step: None,
                    },
                }));
            }
            let second = if self.accept(",") {
                Some(self.expression()?)
            } else {
                None
            };
            self.expect(")")?;
            return Ok(Over::Range(match second {
                Some(end) => Range {
                    start: first,
                    end,
                    step: None,
                },
                None => Range {
                    start: number(0.0),
                    end: first,
                    step: None,
                },
            }));
        }
        let start = match self.perl_array_reference()? {
            Some(array) => array,
            None => self.binary(ADDITIVE)?,
        };
        if !self.is_range_operator() {
            return Ok(Over::Array(start));
        }
        let operator = self.next_value()?;
        let last = self.binary(ADDITIVE)?;
        if let Some((end, step)) = self.kotlin_progression(&start, &operator, &last)? {
            return Ok(Over::Range(Range {
                start,
                end: number(end),
                step: Some(number(step)),
            }));
        }
        if self.syntax.id == "scala"
            && matches!(operator.as_str(), "to" | "until")
            && self.accept("by")
        {
            let step = self.binary(ADDITIVE)?;
            let end = scala_range_end(&start, &last, &step, operator == "to")
                .ok_or_else(|| GrammarError::syntax(SCALA_RANGE_ERROR, self.current().line))?;
            return Ok(Over::Range(Range {
                start,
                end: number(end as f64),
                step: Some(step),
            }));
        }
        if operator == ":" && self.syntax.id == "julia" && self.accept(":") {
            let step = last;
            let last = self.binary(ADDITIVE)?;
            let bound = literal_range_bound(&start, &last, &step, 1)
                .ok_or_else(|| GrammarError::syntax(JULIA_RANGE_ERROR, self.current().line))?;
            return Ok(Over::Range(Range {
                start,
                end: number(bound),
                step: Some(step),
            }));
        }
        let inclusive = |last: Node| add(last, number(1.0));
        let end = match operator.as_str() {
            "until" | "..<" => last,
            "..." if self.syntax.family.unwrap_or(self.syntax.id) == "ruby" => last,
            ".." if matches!(
                self.syntax.family.unwrap_or(self.syntax.id),
                "rust" | "blood"
            ) =>
            {
                last
            }
            "..." | ".." | "..=" => inclusive(last),
            // Scala's `to`, and Julia's and R's `:`
            "to" | ":" => inclusive(last),
            _ => {
                return Err(GrammarError::syntax(
                    format!("Unsupported range operator \"{operator}\""),
                    self.current().line,
                ));
            }
        };
        Ok(Over::Range(Range {
            start,
            end,
            step: None,
        }))
    }
}

fn for_each_node(variable: String, array: Node, body: Node) -> Node {
    Node::new("ForEach")
        .with("variable", variable)
        .with("array", array)
        .with("body", body)
}

fn counting_node(variable: String, range: Range, body: Node) -> Node {
    Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", range.start)
        .with("end", range.end)
        .with_opt("step", range.step)
        .with("body", body)
}

/// `for (i = a; i < b; i++)` is a counting loop. Every other C-style loop
/// becomes its initial assignment followed by a while loop that ends with
/// the update.
pub(in crate::formal) fn counting_loop(
    initial: Node,
    condition: Node,
    update: Update,
    body: Node,
) -> Parsed {
    classic_loop(initial, condition, update, body, true)
}

fn classic_loop(
    initial: Node,
    condition: Node,
    update: Update,
    body: Node,
    scoped: bool,
) -> Parsed {
    let variable = initial.str("name").unwrap_or_default().to_owned();
    let declares = initial.is("Declaration") || initial.is("Assignment");
    let operator = condition.str("operator").unwrap_or_default();
    let counts = scoped
        && declares
        && initial.str("type") != Some("real")
        && initial.node("value").and_then(|value| value.str("type")) != Some("real")
        && condition.node("right").and_then(|value| value.str("type")) != Some("real")
        && condition.is("Binary")
        && ["less", "lessOrEqual"].contains(&operator)
        && condition
            .node("left")
            .is_some_and(|left| left.is_name(&variable))
        && update.name == variable
        && update.operator == "+="
        && integer_literal(&update.value) == Some(1)
        && condition.node("right").is_some_and(|bound| {
            crate::meta::loop_control::stable_loop_bound(
                &variable,
                bound,
                body.nodes("statements"),
                &[],
            )
        });
    if !counts {
        crate::formal::loop_control::check_continue_before_update(&body)?;
        let start = if initial.is("Declaration") {
            Node::new("Assignment")
                .with("name", variable)
                .with("operator", "=")
                .with_opt("value", initial.node("value").cloned())
        } else {
            initial
        };
        let step = Node::new("Assignment")
            .with("name", update.name)
            .with("operator", update.operator)
            .with("value", update.value);
        let mut body = body;
        crate::meta::loop_control::update_before_continue(&mut body, &step);
        let mut statements = body.node_list("statements");
        if !statements.last().is_some_and(|last| last.is("LoopControl")) {
            statements.push(step);
        }
        let looped = Node::new("While")
            .with("condition", condition)
            .with("body", block(statements));
        let mut setup = if start.is("Statements") {
            start.node_list("statements")
        } else {
            vec![start]
        };
        setup.push(looped);
        return Ok(Node::new("Statements").with("statements", setup));
    }
    let right = condition
        .node("right")
        .cloned()
        .unwrap_or_else(|| number(0.0));
    let end = if operator == "less" {
        right
    } else {
        add(right, number(1.0))
    };
    Ok(Node::new("CountingLoop")
        .with("variable", variable)
        .with_opt("inclusive", (operator == "lessOrEqual").then_some(true))
        .with_opt("start", initial.node("value").cloned())
        .with("end", end)
        .with("body", body))
}

impl Parser {
    // enumerate advances independently of assignments to the visible index
    // and before the user body can reach a continue.
    fn python_enumerate(&mut self) -> Parsed {
        let position = self.position;
        let line = self.current().line;
        let index = self.expect_name()?;
        self.expect(",")?;
        let variable = self.expect_name()?;
        self.expect("in")?;
        self.expect("enumerate")?;
        self.expect("(")?;
        let array = self.expression()?;
        let start = if self.accept(",") {
            self.expression()?
        } else {
            number(0.0)
        };
        self.expect(")")?;
        let targets = [index.as_str(), variable.as_str()];
        let key = |word: &str| neutral_name(word).replace('-', "");
        if integer_literal(&start).is_none()
            || key(&index) == key(&variable)
            || targets.iter().any(|&word| {
                key(word).is_empty()
                    || word == "__debug__"
                    || crate::formal::names::avoid_reserved(word.to_owned(), "python") != word
            })
            || self.tokens.iter().enumerate().any(|(i, token)| {
                token.kind == TokenType::Name
                    && token.value == "enumerate"
                    && (self.tokens.get(i + 1).is_none_or(|t| t.value != "(")
                        || (i > 0 && self.tokens[i - 1].value == "def"))
            })
        {
            return Err(GrammarError::syntax(
                "Expected distinct enumerate targets and an integer start",
                line,
            ));
        }
        let body = self.control_body()?;
        // Block-scoped targets cannot expose Python's final loop bindings.
        if self
            .tokens
            .iter()
            .skip(self.position)
            .any(|token| token.kind == TokenType::Name && targets.contains(&token.value.as_str()))
        {
            return Err(GrammarError::syntax(
                "Unsupported enumerate target after loop",
                line,
            ));
        }
        let counter = self.private_binding_name("utEnumerate", position);
        let item = self.private_binding_name("utElement", position);
        let initialize = Node::new("Declaration")
            .with("name", counter.clone())
            .with("value", start)
            .with("mutable", true);
        let mut statements = vec![
            super::assignment(index, "=", name(counter.clone())),
            super::assignment(variable, "=", name(item.clone())),
            super::assignment(counter, "+=", number(1.0)),
        ];
        statements.extend(body.node_list("statements"));
        let looped = for_each_node(item, array, block(statements));
        Ok(Node::new("Statements").with("statements", vec![initialize, looped]))
    }
}
