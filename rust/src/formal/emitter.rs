//! Emitter: renders a typed meta program in a target language. Every
//! language-specific spelling comes from the language descriptions or from
//! the small tables below; the structure of the output follows the meta tree.

use std::collections::HashSet;

use super::dialects::{DialectState, EmitterDialect, emitter_dialect};
use super::languages::{
    Blocks, EntryPoint, ForwardDeclarations, IntegerDivision, Syntax, language_syntax,
};
use super::numbers::{
    GML_PRECEDENCE_STEP, approximate_number, gml_precedence, needs_binary64_operands, number_text,
    round_go_product, rust_type, symbol, with_binary64_operands, with_real_operands,
};
use super::power::write_power;
use super::stepped_range::{
    GROOVY_DYNAMIC_RANGE, JULIA_RANGE_ERROR, KOTLIN_RANGE_ERROR, LUA_RANGE_ERROR, R_DYNAMIC_RANGE,
    R_RANGE_ERROR, RUBY_RANGE_ERROR, RUST_RANGE_ERROR, SCALA_RANGE_ERROR, SWIFT_DYNAMIC_RANGE,
    SWIFT_RANGE_ERROR, kotlin_range_bound, literal_range_bound, lua_range_bound,
    r_stepped_sequence, rust_stride, scala_range_end,
};
use crate::meta::GrammarError;
use crate::meta::{Node, add, later_calls, layout, number, text};

// Scala lexes a colon immediately after a trailing underscore as part of the name.
fn scala_binding(name: &str, kind: &str) -> String {
    let space = if name.ends_with('_') { " " } else { "" };
    format!("{name}{space}: {kind}")
}

/// Binding strength of a meta operator; unknown operators have none, which
/// compares as never tighter or looser (NaN).
pub(crate) fn precedence(operator: &str) -> f64 {
    match operator {
        "or" => 1.0,
        "and" => 2.0,
        "equal" | "notEqual" => 3.0,
        "less" | "lessOrEqual" | "greater" | "greaterOrEqual" => 4.0,
        "bitOr" => 4.125,
        "bitXor" => 4.25,
        "bitAnd" => 4.375,
        "stream" | "rightShift" | "bitShiftLeft" | "bitShiftRight" => 4.5,
        "add" | "subtract" => 5.0,
        "multiply" | "divide" | "floorDivide" | "realDivide" | "remainder" | "modulo" => 6.0,
        _ => f64::NAN,
    }
}

pub(crate) fn compound_operator(operator: &str) -> Option<&'static str> {
    match operator {
        "add" => Some("+="),
        "subtract" => Some("-="),
        "multiply" => Some("*="),
        "divide" | "realDivide" => Some("/="),
        "remainder" => Some("%="),
        _ => None,
    }
}

/// How format strings mark escaped characters.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(crate) enum Format {
    None,
    Percent,
    Braces,
    /// Scala's `s"..."` writes a literal `$` as `$$`.
    Dollar,
}

/// Languages that embed expressions in a double-quoted literal between two
/// delimiters: the prefix that marks such a literal, the delimiters and the
/// escaping of literal text.
pub(crate) fn embedding(id: &str) -> Option<(&'static str, &'static str, &'static str, Format)> {
    Some(match id {
        "python" => ("f", "{", "}", Format::Braces),
        "csharp" => ("$", "{", "}", Format::Braces),
        "ruby" => ("", "#{", "}", Format::None),
        "kotlin" | "dart" | "groovy" => ("", "${", "}", Format::None),
        "scala" => ("s", "${", "}", Format::Dollar),
        "julia" => ("", "$(", ")", Format::None),
        "swift" => ("", "\\(", ")", Format::None),
        "nim" => ("fmt", "{", "}", Format::Braces),
        _ => return None,
    })
}

/// Adjacent literal parts joined into one.
pub(crate) fn merge_texts(parts: &[Node]) -> Vec<Node> {
    let mut merged: Vec<Node> = Vec::new();
    for part in parts {
        if part.is("Text")
            && let Some(last) = merged.last_mut()
            && last.is("Text")
        {
            let joined = format!(
                "{}{}",
                last.str("value").unwrap_or_default(),
                part.str("value").unwrap_or_default()
            );
            *last = text(joined);
            continue;
        }
        merged.push(part.clone());
    }
    merged
}

/// Whether a counting range is two numbers counting up.
fn kotlin_stepped_header(
    identifier: &str,
    from: &str,
    start: &Node,
    end: &Node,
    step: &Node,
) -> Result<String> {
    let stride = step
        .number("value")
        .ok_or_else(|| GrammarError::new(KOTLIN_RANGE_ERROR))?;
    let descending = stride < 0.0;
    // The minimum Int cannot be rewritten as a decremented inclusive limit.
    let use_until = !descending && end.is_number(f64::from(i32::MIN));
    let adjustment = if use_until {
        0
    } else if descending {
        1
    } else {
        -1
    };
    let limit = kotlin_range_bound(start, end, step, adjustment)
        .ok_or_else(|| GrammarError::new(KOTLIN_RANGE_ERROR))?;
    let operator = if use_until {
        " until "
    } else if descending {
        " downTo "
    } else {
        ".."
    };
    Ok(format!(
        "for ({identifier} in {from}{operator}{limit} step {})",
        stride.abs()
    ))
}

fn is_literal_range(start: &Node, end: &Node) -> bool {
    match (approximate_number(start), approximate_number(end)) {
        (Some(first), Some(last)) => start.is("Number") && end.is("Number") && first < last,
        _ => false,
    }
}

fn rust_stepped_header(
    identifier: &str,
    from: &str,
    start: &Node,
    end: &Node,
    step: &Node,
) -> Result<String> {
    let value = step.number("value").unwrap_or_default();
    let reversed = value < 0.0;
    let bound = literal_range_bound(start, end, step, if reversed { -1 } else { 0 })
        .ok_or_else(|| GrammarError::new(RUST_RANGE_ERROR))?;
    let magnitude =
        rust_stride(&number(value.abs())).ok_or_else(|| GrammarError::new(RUST_RANGE_ERROR))?;
    let range = if reversed {
        format!("({bound}i64..={from}).rev()")
    } else {
        format!("({from}i64..{bound})")
    };
    Ok(format!("for {identifier} in {range}.step_by({magnitude})"))
}

pub(crate) type Result<T> = std::result::Result<T, GrammarError>;

pub(crate) struct Emitter {
    pub(crate) objpak_name: String,
    pub(crate) sql_value_name: String,
    /// The name of the routine that writes a real as a text.
    pub(crate) real_printer: String,
    pub(crate) binary64_name: String,
    pub(crate) text_builder: String,
    pub(crate) built_text: bool,
    pub(crate) runtime_operations: Vec<(&'static str, String)>,
    range_iterator: Option<String>,
    pub(crate) python_names: HashSet<String>,
    pub(crate) syntax: Syntax,
    pub(crate) unit: &'static str,
    pub(crate) lines: crate::emission_map::SourceLines,
    pub(crate) depth: usize,
    pub(crate) uses: HashSet<&'static str>,
    /// Functions announced before the definitions, as Lua's `local male`.
    pub(crate) announced: HashSet<String>,
    pub(crate) exceptions: super::exceptions::ExceptionState,
    /// The statements and layout of a language with a grammar of its own.
    pub(crate) dialect: &'static dyn EmitterDialect,
    /// What a dialect remembers while it writes (see `state`).
    state: DialectState,
}

/// The lines of a comment in a language: a block comment where the language
/// prefers one (or has no line comment), otherwise one line comment per line.
fn balanced_comment(text: &str) -> bool {
    let mut depth = 0;
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '/' && chars.next_if_eq(&'*').is_some() {
            depth += 1;
        } else if c == '*' && chars.next_if_eq(&'/').is_some() {
            depth -= 1;
            if depth < 0 {
                return false;
            }
        }
    }
    depth == 0
}

pub fn comment_lines(syntax: &Syntax, id: &str, text: &str, preferred: bool) -> Vec<String> {
    let spaced = |marker: &str, line: &str| match line {
        "" => marker.to_owned(),
        _ => format!("{marker} {line}"),
    };
    // ?> ends a PHP line comment. A block retains code mode; escape a
    // foreign block terminator as failure-note comments already do.
    let php_closing_tag = id == "php" && text.contains("?>");
    let escaped = php_closing_tag.then(|| text.replace("*/", "* /"));
    let text = escaped.as_deref().unwrap_or(text);
    let lines: Vec<&str> = text.split('\n').collect();
    let (several, line_comment) = (lines.len() > 1, syntax.line_comment);
    match syntax.block_comment {
        Some((open, close))
            if (if syntax.id == "rattle" {
                balanced_comment(text)
            } else {
                !text.contains(close)
            }) && (matches!(id, "c" | "csharp")
                || php_closing_tag
                || (preferred && (several || syntax.id == "rattle"))
                || line_comment == open
                || (several && line_comment.is_empty())) =>
        {
            let mut body: Vec<String> = lines.iter().map(|line| (*line).to_owned()).collect();
            body[0] = spaced(open, lines[0]);
            body.last_mut()
                .expect("one line at least")
                .push_str(&format!(" {close}"));
            body
        }
        _ => lines
            .iter()
            .map(|line| spaced(line_comment, line))
            .collect(),
    }
}

pub(crate) fn field<'a>(node: &'a Node, key: &str) -> Result<&'a Node> {
    node.node(key)
        .ok_or_else(|| GrammarError::new(format!("{} has no {key}", node.kind)))
}

impl Emitter {
    pub(crate) fn new(syntax: Syntax) -> Self {
        let syntax_id = syntax.id;
        let unit = if syntax.id == "go" { "\t" } else { "    " };
        Emitter {
            objpak_name: String::new(),
            sql_value_name: String::new(),
            real_printer: String::new(),
            binary64_name: String::new(),
            text_builder: String::new(),
            built_text: false,
            runtime_operations: Vec::new(),
            range_iterator: None,
            python_names: HashSet::new(),
            syntax,
            unit,
            lines: Default::default(),
            depth: 0,
            uses: HashSet::new(),
            announced: HashSet::new(),
            exceptions: Default::default(),
            dialect: emitter_dialect(syntax_id),
            state: DialectState::default(),
        }
    }

    /// The writing state of a dialect, created on first use.
    pub(crate) fn state<T: Default + 'static>(&mut self) -> &mut T {
        self.state.get_mut()
    }

    pub(crate) fn current_state<T: 'static>(&self) -> Option<&T> {
        self.state.get()
    }

    /// The language whose tables the output is written with: a dialect such
    /// as Objective-C uses those of the family it extends (C).
    pub(crate) fn id(&self) -> &'static str {
        self.syntax.family.unwrap_or(self.syntax.id)
    }

    pub(crate) fn line(&mut self, content: &str) {
        if content.is_empty() {
            self.lines.push(String::new());
        } else {
            self.lines
                .push(format!("{}{content}", self.unit.repeat(self.depth)));
        }
    }

    pub(crate) fn terminator(&self) -> &'static str {
        let dialect = self.dialect;
        dialect.terminator(self)
    }

    pub(crate) fn base_terminator(&self) -> &'static str {
        if matches!(
            self.id(),
            "python"
                | "nim"
                | "ruby"
                | "lua"
                | "go"
                | "kotlin"
                | "swift"
                | "scala"
                | "julia"
                | "r"
                | "groovy"
        ) {
            ""
        } else {
            ";"
        }
    }

    // ---- names, types, literals ----
    pub(crate) fn variable(&self, identifier: &str) -> String {
        let dialect = self.dialect;
        dialect.variable(self, identifier)
    }

    pub(crate) fn base_variable(&self, identifier: &str) -> String {
        match self.syntax.variable_sigil {
            Some(sigil) => format!("{sigil}{identifier}"),
            None => identifier.to_owned(),
        }
    }

    pub(crate) fn type_name(&mut self, meta: &str) -> String {
        if meta == "class-instance"
            && let Some(ty) = &super::objects::syntax(self.id()).instance
        {
            return ty.clone();
        }
        if self.id() == "rust"
            && let Some(written) = crate::meta::io::rust_type(meta)
        {
            return written.into();
        }
        if let Some(native) = crate::meta::io::SYSTEM_TARGETS
            .get(self.syntax.id)
            .and_then(|types| types.get(meta))
        {
            return native.clone();
        }
        if let Some(written) = super::callable_writer::type_name(self, meta) {
            return written;
        }
        if let Some(written) = super::query_writer::type_name(self, meta) {
            return written;
        }
        if let Some(name) = meta.strip_prefix("source:") {
            if self.syntax.id == "rattle"
                && (name.contains('(')
                    || name.contains('*')
                    || (name.contains('<') && name.contains(['[', '-', '=']))
                    || name.contains('\'')
                    || name
                        .split_whitespace()
                        .any(|word| matches!(word, "mut" | "pin" | "dyn"))
                    || name.matches('&').nth(1).is_some())
                && let Some(written) = super::rattle_contracts::annotation(name)
            {
                return written;
            }
            return super::type_metadata::named_type(name, self.id());
        }
        if let Some(written) = self.array_type_name(meta) {
            return written;
        }
        if meta == "text" && self.id() == "pascal" && self.uses.contains("utf8-strings") {
            return "UTF8String".into();
        }
        if meta == "text" && self.built_text {
            match self.id() {
                "pascal" => return "AnsiString".into(),
                "ada" => return "Unbounded_String".into(),
                _ => {}
            }
        }
        if meta == "text" && self.id() == "cpp" {
            self.uses.insert("string");
        }
        if meta == "boolean" && self.syntax.id == "objc" {
            self.uses.insert("objc");
        } else if meta == "boolean" && self.id() == "c" {
            self.uses.insert("stdbool");
        }
        let Some(types) = self.syntax.types else {
            return String::new();
        };
        if let Some(real) = self.real_type_name(meta) {
            return real;
        }
        match meta {
            "text" => types.text,
            "boolean" => types.boolean,
            "nothing" => types.nothing,
            _ => types.integer,
        }
        .to_owned()
    }

    // ---- expressions ----
    pub(crate) fn unary(&mut self, expression: &Node, parent: f64) -> Result<String> {
        let dialect = self.dialect;
        dialect.unary(self, expression, parent)
    }

    pub(crate) fn base_unary(&mut self, expression: &Node, parent: f64) -> Result<String> {
        let operator = if expression.str("operator") == Some("not") {
            self.syntax.operators.not
        } else {
            "-"
        };
        let spaced = if operator
            .chars()
            .last()
            .is_some_and(|c| c.is_ascii_alphanumeric() || c == '_')
        {
            format!("{operator} ")
        } else {
            operator.to_owned()
        };
        let operand = self.expression_in(field(expression, "operand")?, 9.0)?;
        let result = format!("{spaced}{operand}");
        let level = if self.id() == "python" && expression.str("operator") == Some("not") {
            2.0
        } else {
            7.0
        };
        Ok(if parent > level {
            format!("({result})")
        } else {
            result
        })
    }

    pub(crate) fn expression(&mut self, expression: &Node) -> Result<String> {
        self.expression_in(expression, 0.0)
    }

    pub(crate) fn expression_in(&mut self, expression: &Node, parent: f64) -> Result<String> {
        let _origin = crate::emission_map::active(expression);
        let dialect = self.dialect;
        dialect.expression_in(self, expression, parent)
    }

    pub(crate) fn base_expression_in(&mut self, expression: &Node, parent: f64) -> Result<String> {
        if let Some(written) = self
            .array_expression(expression, parent)
            .or_else(|| self.real_expression(expression, parent))
        {
            return written;
        }
        if crate::meta::runtime_operations::operation(&expression.kind).is_some() {
            return super::runtime_operations::write(self, expression);
        }
        match expression.kind.as_str() {
            "Number" => {
                let value = expression.number("value").unwrap_or(0.0);
                // R needs a suffix to keep integers integral: 1L.
                let wide = expression.str("type") != Some("real")
                    && value.fract() == 0.0
                    && !(f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(&value);
                let suffix = if wide && self.id() == "scala" {
                    self.syntax.long_suffix.unwrap_or_default()
                } else if wide && self.id() == "fortran" {
                    "_8"
                } else if value.fract() == 0.0 {
                    self.syntax.number_suffix.unwrap_or_default()
                } else {
                    ""
                };
                let digits = number_text(expression);
                // Nim defaults large literals to int64, distinct from native int.
                if wide && self.id() == "nim" && value.abs() <= 9_007_199_254_740_991.0 {
                    return Ok(format!("system.int({digits})"));
                }
                let shown = if expression.flag("fieldLiteral") == Some(true)
                    && matches!(self.id(), "blood" | "kova")
                {
                    let ty = if expression.str("type") == Some("real") {
                        "f64"
                    } else {
                        "i64"
                    };
                    if self.id() == "kova" {
                        format!("{ty}({digits})")
                    } else {
                        format!("{digits}{ty}")
                    }
                } else {
                    format!("{digits}{suffix}")
                };
                Ok(if digits.starts_with('-') && parent > 6.0 {
                    format!("({shown})")
                } else {
                    shown
                })
            }
            "RecordConstruction" | "RecordFieldRead" => {
                super::records::write_expression(self, expression)
            }
            "ObjectConstruction" | "ObjectFieldRead" | "MethodCall" => {
                super::objects::write_expression(self, expression)
            }
            "RegexLiteral" | "RegexTest" => super::regex_operations::write(self, expression),
            "CollectionCall" => super::collection_writer::write(self, expression),
            kind if crate::meta::io::OPERATIONS.contains_key(kind) => {
                super::io::write(self, expression)
            }
            "Text" if self.id() == "rust" && expression.flag("rustCharacter") == Some(true) => {
                let value = expression.str("value").unwrap_or_default();
                Ok(format!(
                    "'\\u{{{:x}}}'",
                    u32::from(value.chars().next().unwrap_or_default())
                ))
            }
            "Text" => Ok(self.text_expression(expression.str("value").unwrap_or_default())),
            "Boolean" => {
                self.type_name("boolean");
                let value = expression.flag("value").unwrap_or(false);
                Ok(match self.syntax.words {
                    Some((yes, no)) => if value { yes } else { no }.to_owned(),
                    None => value.to_string(),
                })
            }
            "Name" => {
                let variable = self.variable(expression.str("name").unwrap_or_default());
                Ok(
                    if self.id() == "rust"
                        && expression.str("type").is_some_and(|kind| {
                            matches!(kind, "set<text>" | "source:UtObject")
                                || crate::meta::callables::function_signature(kind).is_some()
                        })
                    {
                        format!("{variable}.clone()")
                    } else {
                        variable
                    },
                )
            }
            "AssignmentExpression" if matches!(self.id(), "c" | "cpp" | "objc") => Ok(format!(
                "({} = {})",
                self.variable(expression.str("name").unwrap_or_default()),
                self.expression(field(expression, "value")?)?
            )),
            "ExpressionSequence" if matches!(self.id(), "c" | "cpp" | "objc") => {
                let mut values = expression.node_list("steps");
                values.push(field(expression, "value")?.clone());
                let written = values
                    .iter()
                    .map(|v| self.expression(v))
                    .collect::<Result<Vec<_>>>()?;
                Ok(format!("({})", written.join(", ")))
            }
            "Query" => super::query_writer::write_query(self, expression),
            "Null" | "SqlBinary" | "SqlUnary" | "SqlTruth" | "SqlBetween" | "SqlIn" => {
                super::sql_values::expression(self, expression)
            }
            "ProcessArguments" | "Update" | "SetLiteral" | "SetInsert" => {
                super::objpak_writer::expression(self, expression)
            }
            "Lambda" if expression.str("type").is_none() => {
                super::query_writer::write_lambda(self, expression)
            }
            "Lambda" | "BlockLambda" => super::callable_writer::lambda(self, expression, parent),
            "FunctionReference" => Ok(super::callable_writer::function_reference(self, expression)),
            "Invoke" => super::callable_writer::invocation(self, expression),
            "Question" => super::questions::write_question(self, expression),
            "Method" if matches!(self.id(), "python" | "javascript" | "typescript") => {
                let receiver = self.expression(field(expression, "receiver")?)?;
                Ok(format!(
                    "({receiver}).{}",
                    expression.str("name").unwrap_or_default()
                ))
            }
            "Interpolation" => {
                let parts = expression.node_list("parts");
                self.interpolation(&parts)
            }
            "CppInitializerList" if self.id() == "cpp" => {
                let fields = expression
                    .nodes("elements")
                    .into_iter()
                    .map(|value| self.expression(value))
                    .collect::<Result<Vec<_>>>()?;
                Ok(format!("{{{}}}", fields.join(", ")))
            }
            "SizeOf" if ["c", "cpp", "objc"].contains(&self.id()) => {
                let operand = self.expression(field(expression, "operand")?)?;
                Ok(format!("sizeof({operand})"))
            }
            "CppCharacter" | "CppIntegralCast" if self.id() == "cpp" => {
                super::cpp_library::write_character_expression(self, expression)
            }
            "CppStringLiteral" if self.id() == "cpp" => {
                Ok(format!("\"{}\"", expression.str("raw").unwrap_or_default()))
            }
            "AbsoluteValue" => {
                if self
                    .runtime_operations
                    .iter()
                    .any(|(kind, _)| *kind == super::runtime_operations::abs_helper(expression))
                {
                    return super::runtime_operations::write(self, expression);
                }
                let shadowed = self.python_names.contains("abs");
                let callee = crate::meta::library_members::absolute_value_spelling(
                    self.syntax.id,
                    expression.str("type"),
                    shadowed,
                )
                .ok_or_else(|| {
                    GrammarError::new("No numeric absolute value binding for Math.abs")
                })?;
                let callee = if super::wide_accumulators::wide_argument(&self.syntax, expression) {
                    "llabs"
                } else {
                    callee.as_str()
                };
                match self.syntax.id {
                    "c" | "objc" => {
                        self.uses.insert(if callee == "fabs" {
                            "math.h"
                        } else {
                            "stdlib.h"
                        });
                    }
                    "go" => {
                        self.uses.insert("math");
                    }
                    "cpp" => {
                        self.uses.insert("cmath");
                    }
                    "d" => {
                        self.uses.insert("std.math");
                    }
                    _ => {}
                }
                if let [value] = expression.nodes("arguments").as_slice() {
                    if self.syntax.id == "zig" {
                        let call = format!("{callee}({})", self.expression(value)?);
                        return Ok(if expression.str("type") == Some("real") {
                            call
                        } else {
                            format!("@as(i64, @intCast({call}))")
                        });
                    }
                    if self.syntax.id == "crystal" {
                        return Ok(format!("(({}){callee}())", self.expression(value)?));
                    }
                }
                if shadowed && let [value] = expression.nodes("arguments").as_slice() {
                    return Ok(format!("({}){callee}()", self.expression(value)?));
                }
                self.base_expression_in(
                    &Node::new("Call")
                        .with("callee", callee)
                        .with("arguments", expression.node_list("arguments")),
                    parent,
                )
            }
            "Call" | "CppTemplateCall" => {
                let types = match expression.str("typeArguments") {
                    Some(types) if self.id() == "cpp" => {
                        format!("<{}>", super::type_metadata::named_type(types, self.id()))
                    }
                    Some(_) => {
                        return Err(GrammarError::new(format!(
                            "C++ template call requires a library mapping for {}",
                            self.id()
                        )));
                    }
                    None => String::new(),
                };
                let callee = expression.str("callee").unwrap_or_default();
                let values = expression.nodes("arguments");
                // std::to_string would round the printed value to six decimals.
                if self.id() == "cpp"
                    && expression.str("library") == Some("common")
                    && callee == "write_text"
                    && let [value] = values.as_slice()
                    && value.is("Interpolation")
                    && let [part] = value.nodes("parts").as_slice()
                    && super::numbers::is_real(part)
                {
                    let printed = super::real_printing::printed(self, part, 0.0)?;
                    return Ok(format!("{callee}({printed})"));
                }
                let native_format = super::rust_print::is_print(callee)
                    || (self.id() == "rust"
                        && matches!(
                            callee,
                            "format!"
                                | "format_args!"
                                | "write!"
                                | "writeln!"
                                | "eprint!"
                                | "eprintln!"
                        ));
                if native_format && self.id() != "rust" {
                    return Err(GrammarError::new(format!(
                        "Rust format requires a native macro in {}",
                        self.id()
                    )));
                }
                let member = callee.starts_with('.');
                let receiver = if member {
                    self.expression_in(
                        values
                            .first()
                            .ok_or_else(|| GrammarError::new("A method call needs a receiver"))?,
                        10.0,
                    )?
                } else {
                    String::new()
                };
                let arguments = values
                    .into_iter()
                    .skip(usize::from(member))
                    .map(|argument| {
                        if native_format && argument.is("NamedArgument") {
                            let name = argument.str("name").unwrap_or_default();
                            let value = self.expression(field(argument, "value")?)?;
                            return Ok(format!("{name} = {value}"));
                        }
                        self.dialect.call_argument(self, argument)
                    })
                    .collect::<Result<Vec<_>>>()?;
                Ok(format!(
                    "{receiver}{callee}{types}({})",
                    arguments.join(", ")
                ))
            }
            "Unary" => self.unary(expression, parent),
            "Binary" => self.binary(expression, parent),
            "CppCharacterConcat" if self.id() == "cpp" => self.binary(expression, parent),
            kind => Err(GrammarError::new(format!(
                "Cannot emit {kind} as an expression"
            ))),
        }
    }

    fn operator_comments(&self, expression: &Node, key: &str) -> String {
        let mut output = String::new();
        for comment in expression.nodes(key) {
            for line in comment_lines(
                &self.syntax,
                self.id(),
                comment.str("text").unwrap_or_default(),
                comment.flag("block") == Some(true),
            ) {
                output.push_str(&line);
                output.push('\n');
            }
        }
        output
    }

    pub(crate) fn binary(&mut self, expression: &Node, parent: f64) -> Result<String> {
        let dialect = self.dialect;
        dialect.binary(self, expression, parent)
    }

    pub(crate) fn base_binary(&mut self, expression: &Node, parent: f64) -> Result<String> {
        if super::runtime_operations::needs_real_remainder(self, expression) {
            let converted = with_real_operands(expression, &self.syntax);
            let expression = converted.as_ref().unwrap_or(expression);
            let call = Node::new("RealRemainder").with("type", "real").with(
                "arguments",
                vec![
                    field(expression, "left")?.clone(),
                    field(expression, "right")?.clone(),
                ],
            );
            return super::runtime_operations::write(self, &call);
        }
        let binary64 = with_binary64_operands(expression, &self.syntax);
        let expression = binary64.as_ref().unwrap_or(expression);
        if expression.str("operator") == Some("power") {
            return write_power(self, expression, parent);
        }
        let converted = with_real_operands(expression, &self.syntax);
        let expression = converted.as_ref().unwrap_or(expression);
        let operator = expression.str("operator").unwrap_or_default();
        if matches!(operator, "stream" | "rightShift") && self.id() != "cpp" {
            return Err(GrammarError::new(format!(
                "C++ shift or stream operator requires a mapping for {}",
                self.id()
            )));
        }
        let (level, right_step) = if let Some(level) = (self.syntax.id == "gml")
            .then(|| gml_precedence(operator))
            .flatten()
        {
            (level, GML_PRECEDENCE_STEP)
        } else {
            (precedence(operator), 1.0)
        };
        let left_node = field(expression, "left")?;
        let right_node = field(expression, "right")?;
        // R's %% and %/% bind tighter than * and /, so their operands that are
        // themselves operations keep parentheses.
        let tight = self.id() == "r"
            && matches!(operator, "divide" | "floorDivide" | "remainder" | "modulo");
        // `a && b || c` keeps its meaning without parentheses, but readers (and
        // C compilers with -Wparentheses) expect them around the inner "and".
        let inner = if operator == "or" {
            precedence("and") + 1.0
        } else {
            level
        };
        // Nested boolean comparisons need explicit grouping: grammars may
        // chain them, reject adjacent operators, or warn at strict levels.
        let comparisons = [
            "equal",
            "notEqual",
            "less",
            "lessOrEqual",
            "greater",
            "greaterOrEqual",
        ];
        let comparison = |part: &Node| {
            comparisons.contains(&operator)
                && part.is("Binary")
                && part
                    .str("operator")
                    .is_some_and(|op| comparisons.contains(&op))
        };
        // Grouping an invalid comparison chain changes Rattle's diagnostic.
        let left_level =
            if self.syntax.id == "rattle" && expression.flag("rattleChain") == Some(true) {
                inner
            } else if comparison(left_node) {
                9.0
            } else if tight {
                7.0
            } else {
                inner
            };
        let right_level = if comparison(right_node) {
            9.0
        } else if tight {
            7.0
        } else {
            inner.max(level + right_step)
        };
        let mut left = self.expression_in(left_node, left_level)?;
        // A bare cast before < starts a generic argument list in Rust.
        if self.id() == "rust" && operator == "less" && left.ends_with(" as i64") {
            left = format!("({left})");
        }
        let mut right = self.expression_in(right_node, right_level)?;
        if self.syntax.preserve_borrows {
            let before = self.operator_comments(expression, "beforeOperator");
            if !before.is_empty() {
                left.push('\n');
                left.push_str(&before);
            }
            right.insert_str(0, &self.operator_comments(expression, "afterOperator"));
        }
        let result = if matches!(operator, "divide" | "floorDivide") {
            if let Some(integer) = self.syntax.operators.integer_divide {
                format!("{left} {integer} {right}")
            } else if let Some(spelling) = self.syntax.integer_division {
                return Ok(match spelling {
                    IntegerDivision::RuntimeWrapper(kind) => {
                        let (_, name) = self
                            .runtime_operations
                            .iter()
                            .find(|(op, _)| *op == kind)
                            .ok_or_else(|| GrammarError::new(format!("Missing {kind} helper")))?;
                        format!("{name}({left} / {right})")
                    }
                    IntegerDivision::Wrapper(wrapper) => format!("{wrapper}({left} / {right})"),
                    IntegerDivision::Call(call) => format!(
                        "{call}({}, {})",
                        self.expression(left_node)?,
                        self.expression(right_node)?
                    ),
                    IntegerDivision::Method(method) => format!(
                        "{}.{method}({})",
                        self.expression_in(left_node, 8.0)?,
                        self.expression(right_node)?
                    ),
                });
            } else {
                format!("{left} / {right}")
            }
        } else {
            let spelled = self
                .syntax
                .operator(if operator == "modulo" {
                    "remainder"
                } else {
                    operator
                })
                .unwrap_or_else(|| symbol(operator));
            super::wide_accumulators::operation(&self.syntax, expression, &left, spelled, &right)
        };
        Ok(if round_go_product(expression, &self.syntax) {
            format!("float64({result})")
        } else if level < parent {
            format!("({result})")
        } else {
            result
        })
    }

    pub(crate) fn return_statement(&mut self, statement: &Node) -> Result<String> {
        let dialect = self.dialect;
        dialect.return_statement(self, statement)
    }

    pub(crate) fn base_return_statement(&mut self, statement: &Node) -> Result<String> {
        let end = self.terminator();
        Ok(match statement.node("value") {
            // R's return is a function: a bare `return` would not leave.
            Some(value) if self.id() == "r" => format!("return({})", self.expression(value)?),
            Some(value) if matches!(self.id(), "java" | "csharp") && value.is("ArrayLiteral") => {
                format!("return {}{end}", self.array_call_argument(value)?)
            }
            Some(value) => format!("return {}{end}", self.expression(value)?),
            None if self.id() == "r" => "return(invisible())".to_owned(),
            None => format!("return{end}"),
        })
    }

    pub(crate) fn comment(&mut self, text: &str) {
        self.comment_with(text, None, false);
    }

    /// Concrete syntax: a comment keeps its text, its lines and, after code,
    /// its place at the end of the line.
    pub(crate) fn comment_with(&mut self, text: &str, trailing: Option<&str>, block: bool) {
        // Rocq keeps every comment whole, on a line of its own.
        if self.id() == "rocq" {
            return self.line(&format!("(* {text} *)"));
        }
        let lines = comment_lines(&self.syntax, self.id(), text, block);
        if let (Some(trailing), [only]) = (trailing, lines.as_slice())
            && let Some(last) = self.lines.last_mut().filter(|last| !last.is_empty())
        {
            last.push_str(trailing);
            last.push_str(only);
            self.lines.append_origin();
            return;
        }
        for line in &lines {
            self.line(line);
        }
    }

    /// Empty lines kept from the source, never two runs in a row.
    pub(crate) fn blank(&mut self, lines: usize) {
        let lines_now = self.lines.iter().rev();
        let present = lines_now.take_while(|line| line.is_empty()).count();
        for _ in present.min(lines)..lines {
            self.line("");
        }
    }

    pub(crate) fn condition(&mut self, expression: &Node) -> Result<String> {
        let dialect = self.dialect;
        dialect.condition(self, expression)
    }

    pub(crate) fn base_condition(&mut self, expression: &Node) -> Result<String> {
        let value = self.expression(expression)?;
        Ok(
            if matches!(
                self.id(),
                "c" | "cpp"
                    | "csharp"
                    | "java"
                    | "javascript"
                    | "typescript"
                    | "kotlin"
                    | "php"
                    | "perl"
                    | "dart"
                    | "scala"
                    | "r"
                    | "groovy"
                    | "d"
            ) {
                format!("({value})")
            } else {
                value
            },
        )
    }

    pub(crate) fn open_block(&mut self, header: &str) {
        match self.syntax.blocks {
            Blocks::Braces if header.is_empty() => self.line("{"),
            Blocks::Braces => self.line(&format!("{header} {{")),
            // Nim's procedure heads end with "=" instead of ":".
            Blocks::Indentation if header.ends_with('=') => self.line(header),
            Blocks::Indentation => self.line(&format!("{header}:")),
            Blocks::End | Blocks::Keywords => self.line(header),
        }
        self.depth += 1;
    }

    pub(crate) fn close_block(&mut self) {
        self.depth -= 1;
        match self.syntax.blocks {
            Blocks::Braces => self.line("}"),
            Blocks::End => self.line("end"),
            // Keyword blocks close with the words of their own statement.
            Blocks::Indentation | Blocks::Keywords => {}
        }
    }

    pub(crate) fn body(&mut self, block: &Node) -> Result<()> {
        let dialect = self.dialect;
        dialect.body(self, block)
    }

    pub(crate) fn base_body(&mut self, block: &Node) -> Result<()> {
        let statements = layout(block.node_list("statements"));
        for statement in &statements {
            self.statement(statement)?;
        }
        // A nested block that only holds comments still needs a statement.
        let trivia = |it: &&Node| matches!(it.kind.as_str(), "Comment" | "Blank");
        let indented = self.syntax.blocks == Blocks::Indentation && self.depth > 0;
        if indented && statements.iter().all(|it| trivia(&it)) {
            self.line(self.syntax.empty_statement.unwrap_or("pass"));
        }
        Ok(())
    }

    pub(crate) fn statement(&mut self, statement: &Node) -> Result<()> {
        let _origin = crate::emission_map::active(statement);
        let dialect = self.dialect;
        dialect.statement(self, statement)
    }

    pub(crate) fn base_statement(&mut self, statement: &Node) -> Result<()> {
        if let Some(written) = self.array_statement(statement) {
            return written;
        }
        if statement.is("Import")
            && self.id() == "cpp"
            && let Some(using) =
                super::cpp_library::cpp_using_statement(statement.str("text").unwrap_or_default())
        {
            self.line(&using);
            return Ok(());
        }
        let end = self.terminator();
        match statement.kind.as_str() {
            "Comment" => self.comment_with(
                statement.str("text").unwrap_or_default(),
                statement.str("trailing"),
                statement.flag("block") == Some(true),
            ),
            "Blank" => self.blank(statement.number("lines").unwrap_or(1.0) as usize),
            "Print" => {
                let line = self.print(statement)?;
                self.line(&line);
            }
            "PrintError" => {
                let line = self.dialect.print_error(self, statement)?;
                self.line(&line);
            }
            "Evaluate" => {
                let line = format!("{}{end}", self.expression(field(statement, "expression")?)?);
                self.line(&line);
            }
            "RecordFieldWrite" => {
                let member = super::records::write_field(self, statement)?;
                let value = super::records::record_value(self, field(statement, "value")?)?;
                self.line(&format!("{member} = {value}{end}"));
            }
            "ArrayAppend" => {
                let line = super::array_growth::write(self, statement)?;
                self.line(&line);
            }
            "PropertyAssignment" | "ObjectFieldWrite"
                if matches!(self.id(), "python" | "javascript" | "typescript")
                    || (statement.is("ObjectFieldWrite")
                        && super::objects::supports(self.id())) =>
            {
                let object = self.expression(field(statement, "object")?)?;
                let value = self.expression(field(statement, "value")?)?;
                self.line(&format!(
                    "{object}{}{} = {value}{end}",
                    super::objects::member_separator(self.id()),
                    statement.str("property").unwrap_or_default()
                ));
            }
            "Return" => {
                let line = self.return_statement(statement)?;
                self.line(&line);
            }
            "Declaration" => {
                let line = self.declaration(statement)?;
                self.line(&line);
            }
            "Assignment" => {
                let line = self.assignment(statement)?;
                self.line(&line);
            }
            "If" => self.if_statement(statement)?,
            "LoopControl" => {
                let action = statement.str("action").unwrap_or_default();
                let word = super::loop_control::word(self.id(), action).ok_or_else(|| {
                    GrammarError::new(format!("Cannot emit loop {action} in {}", self.id()))
                })?;
                self.line(&format!("{word}{end}"));
            }
            "While" => self.while_statement(statement)?,
            "CountingLoop" => self.counting_loop(statement)?,
            "ForEach" => self.for_each_loop(statement)?,
            "Try" | "Throw" => self.exception_statement(statement)?,
            kind => {
                return Err(GrammarError::new(format!(
                    "Cannot emit {kind} as a statement"
                )));
            }
        }
        Ok(())
    }

    pub(crate) fn declaration(&mut self, statement: &Node) -> Result<String> {
        let dialect = self.dialect;
        dialect.declaration(self, statement)
    }

    pub(crate) fn base_declaration(&mut self, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let kind = statement.str("type").unwrap_or_default();
        if let Some(value) = statement.node("value")
            && value.is("CppDirectInitializer")
        {
            if self.id() != "cpp" {
                return Err(GrammarError::new(format!(
                    "C++ direct initialization requires a library mapping for {}",
                    self.id()
                )));
            }
            let cpp_kind = self.type_name(statement.str("cppType").unwrap_or(kind));
            let arguments = value
                .nodes("arguments")
                .into_iter()
                .map(|argument| self.expression(argument))
                .collect::<Result<Vec<_>>>()?;
            return Ok(format!("{cpp_kind} {name}({});", arguments.join(", ")));
        }
        if statement.flag("cppTemplateType") == Some(true) {
            if self.id() != "cpp" {
                return Err(GrammarError::new(format!(
                    "C++ template type requires a library mapping for {}",
                    self.id()
                )));
            }
            if statement.node("value").is_none() {
                return Ok(format!(
                    "{} {name}{}",
                    self.type_name(kind),
                    self.terminator()
                ));
            }
            if let Some(value) = statement.node("value")
                && value.is("CppInitializerList")
                && value.flag("direct") == Some(true)
            {
                return Ok(format!(
                    "{} {name}{};",
                    self.type_name(kind),
                    self.expression(value)?
                ));
            }
        }
        if statement.node("value").is_none() && statement.flag("uninitializedScalar") == Some(true)
        {
            let ty = super::wide_accumulators::type_name(self.id(), statement)
                .map(str::to_owned)
                .unwrap_or_else(|| self.type_name(kind));
            return Ok(format!("{ty} {name}{}", self.terminator()));
        }
        let initial = match statement.node("value") {
            Some(value) => self.initial_value(value, kind)?,
            None => self.initial_value(&number(0.0), kind)?,
        };
        if let Some(ty) = super::collection_writer::declaration(self.id(), kind) {
            return Ok(format!("{ty} {name} = {initial};"));
        }
        if let Some(declaration) =
            super::wide_accumulators::declaration(self.syntax.id, statement, &initial)
        {
            return Ok(declaration);
        }
        let mutable = statement.flag("mutable").unwrap_or(false);
        if self.id() == "csharp" && statement.node("value").is_some_and(|v| v.is("Query")) {
            return Ok(format!("var {name} = {initial};"));
        }
        Ok(match self.id() {
            "javascript" | "typescript" => {
                let keyword = self.syntax.declaration_keyword.unwrap_or(
                    if statement.flag("functionScoped") == Some(true) {
                        "var"
                    } else if mutable {
                        "let"
                    } else {
                        "const"
                    },
                );
                format!("{keyword} {name} = {initial};")
            }
            "csharp" if kind == "record-type" => {
                if name == "System" {
                    return Err(GrammarError::new("A C# record variable would hide System"));
                }
                format!("var {name} = {initial};")
            }
            "groovy" if kind == "record-type" => format!("def {name} = {initial}"),
            "python" | "ruby" => format!("{name} = {initial}"),
            "php" => format!("${name} = {initial};"),
            "lua" => format!("local {name} = {initial}"),
            "go" => format!("{name} := {initial}"),
            "rust" => {
                let mutable = mutable
                    || (matches!(
                        kind,
                        "record-type" | "map" | "stack" | "queue" | "array<text>"
                    ) && statement.flag("elementsAssigned") == Some(true));
                let annotation = if statement.flag("emptyCollection") == Some(true) {
                    super::collection_writer::empty_type(kind)
                        .unwrap_or_default()
                        .to_owned()
                } else {
                    super::callable_writer::type_name(self, kind)
                        .map_or_else(|| rust_type(kind).to_owned(), |kind| format!(": {kind}"))
                };
                format!(
                    "let {}{name}{annotation} = {initial};",
                    if mutable { "mut " } else { "" },
                )
            }
            "kotlin" => format!(
                "{} {name} = {initial}{}",
                if mutable { "var" } else { "val" },
                self.terminator()
            ),
            "swift" => format!("{} {name} = {initial}", if mutable { "var" } else { "let" }),
            "julia" => format!("{name} = {initial}"),
            "perl" => format!("my {} = {initial};", self.variable(name)),
            "dart" if initial == "[]" => format!("{} {name} = {initial};", self.type_name(kind)),
            "dart" => format!(
                "{} {name} = {initial};",
                if mutable { "var" } else { "final" }
            ),
            "scala" => format!(
                "{} {} = {initial}",
                if mutable { "var" } else { "val" },
                scala_binding(name, &self.type_name(kind))
            ),
            "r" => format!("{name} <- {initial}"),
            "nim" => {
                let annotation = super::callable_writer::type_name(self, kind)
                    .map_or_else(String::new, |kind| format!(": {kind}"));
                format!(
                    "{} {name}{annotation} = {initial}",
                    if mutable { "var" } else { "let" },
                )
            }
            _ => format!(
                "{} {name} = {initial}{}",
                self.type_name(kind),
                self.terminator()
            ),
        })
    }

    /// The meta language only knows `x = value`; `x = x + 1` is written back
    /// as `x += 1` in every language that has compound assignment.
    pub(crate) fn assignment(&mut self, statement: &Node) -> Result<String> {
        let dialect = self.dialect;
        dialect.assignment(self, statement)
    }

    pub(crate) fn base_assignment(&mut self, statement: &Node) -> Result<String> {
        let identifier = statement.str("name").unwrap_or_default();
        let target = self.variable(identifier);
        let original = field(statement, "value")?;
        if self.id() == "d" && statement.str("operator") == Some("~=") {
            let value = self.expression(original)?;
            return Ok(format!("{target} ~= [{value}]{}", self.terminator()));
        }
        let converted = with_real_operands(original, &self.syntax);
        let value = converted.as_ref().unwrap_or(original);
        let compound = value.str("operator").and_then(compound_operator);
        let plain_division = self.plain_division(value);
        if let Some(compound) = compound
            && (compound != "%=" || self.syntax.operator("remainder").unwrap_or("%") == "%")
            && plain_division
            && !super::runtime_operations::needs_real_remainder(self, value)
            && !needs_binary64_operands(value, &self.syntax)
            && !round_go_product(value, &self.syntax)
            && self.syntax.compound_assignment
            && value.is("Binary")
            && value
                .node("left")
                .is_some_and(|left| left.is_name(identifier))
        {
            let right = self.expression(field(value, "right")?)?;
            return Ok(format!("{target} {compound} {right}{}", self.terminator()));
        }
        Ok(format!(
            "{target} {} {}{}",
            self.syntax.assignment.unwrap_or("="),
            self.expression(value)?,
            self.terminator()
        ))
    }

    pub(crate) fn if_statement(&mut self, statement: &Node) -> Result<()> {
        let dialect = self.dialect;
        dialect.if_statement(self, statement)
    }

    pub(crate) fn base_if_statement(&mut self, statement: &Node) -> Result<()> {
        let then = if self.id() == "lua" { " then" } else { "" };
        let condition = self.condition(field(statement, "condition")?)?;
        self.open_block(&format!("if {condition}{then}"));
        self.body(field(statement, "then")?)?;
        let mut otherwise = statement.node("otherwise");
        // else-if chains stay flat in every language.
        while let Some(chained) = otherwise.filter(|node| node.is("If")) {
            self.depth -= 1;
            let header = self.else_if_header(field(chained, "condition")?)?;
            self.line(&header);
            self.depth += 1;
            self.body(field(chained, "then")?)?;
            otherwise = chained.node("otherwise");
        }
        if let Some(otherwise) = otherwise {
            self.depth -= 1;
            self.line(match self.syntax.blocks {
                Blocks::Braces => "} else {",
                Blocks::Indentation => "else:",
                Blocks::End | Blocks::Keywords => "else",
            });
            self.depth += 1;
            self.body(otherwise)?;
        }
        self.close_block();
        Ok(())
    }

    pub(crate) fn else_if_header(&mut self, expression: &Node) -> Result<String> {
        let condition = self.condition(expression)?;
        Ok(if self.syntax.blocks == Blocks::Braces {
            format!(
                "}} {} {condition} {{",
                self.syntax.braced_else_if.unwrap_or("else if")
            )
        } else if self.syntax.blocks == Blocks::Indentation {
            format!("{} {condition}:", self.syntax.else_if.unwrap_or("elif"))
        } else if self.id() == "lua" {
            format!("elseif {condition} then")
        } else {
            format!("{} {condition}", self.syntax.else_if.unwrap_or("undefined"))
        })
    }

    pub(crate) fn while_statement(&mut self, statement: &Node) -> Result<()> {
        let dialect = self.dialect;
        dialect.while_statement(self, statement)
    }

    pub(crate) fn base_while_statement(&mut self, statement: &Node) -> Result<()> {
        let test = field(statement, "condition")?;
        // Only the unconditional forms can satisfy a function's return check.
        let forever = test.is("Boolean") && test.flag("value") == Some(true);
        let condition = self.condition(test)?;
        let header = match self.id() {
            "go" | "kova" if forever => "for".to_owned(),
            "rust" if forever => "loop".to_owned(),
            "go" | "kova" => format!("for {condition}"),
            "lua" => format!("while {condition} do"),
            _ => format!("while {condition}"),
        };
        self.open_block(&header);
        self.body(field(statement, "body")?)?;
        self.close_block();
        Ok(())
    }

    pub(crate) fn counting_loop(&mut self, statement: &Node) -> Result<()> {
        let dialect = self.dialect;
        dialect.counting_loop(self, statement)
    }

    pub(crate) fn base_counting_loop(&mut self, statement: &Node) -> Result<()> {
        let identifier = statement.str("variable").unwrap_or_default();
        let start = field(statement, "start")?;
        let end = field(statement, "end")?;
        let from = self.expression(start)?;
        if let Some(step) = statement
            .node("step")
            .filter(|_| self.range_iterator.is_some())
        {
            let limit = self.expression(end)?;
            let step = self.expression(step)?;
            let iterator = self.range_iterator.as_deref().unwrap_or_default();
            let call = format!("{iterator}({from}, {limit}, {step})");
            let (header, discard) =
                super::stepped_range::range_header(self.id(), statement, identifier, &call)?;
            self.open_block(&header);
            if discard {
                self.line(&format!("_ = {identifier}"));
            }
            self.body(field(statement, "body")?)?;
            self.close_block();
            return Ok(());
        }
        let last = self.expression_in(&add(end.clone(), number(-1.0)), 5.0)?;
        let to = self.expression_in(end, 5.0)?;
        let target = self.variable(identifier);
        let c_style = |keyword: &str| {
            format!("for ({keyword} {identifier} = {from}; {identifier} < {to}; {identifier}++)")
        };
        let header = match self.id() {
            "c" | "cpp" | "java" | "csharp" => {
                c_style(self.syntax.types.map_or("int", |t| t.integer))
            }
            "javascript" | "typescript" => {
                c_style(self.syntax.declaration_keyword.unwrap_or("let"))
            }
            "php" => format!("for ({target} = {from}; {target} < {to}; {target}++)"),
            "go" => format!("for {identifier} := {from}; {identifier} < {to}; {identifier}++"),
            "python" => {
                let limit = self.expression(end)?;
                if let Some(step) = statement.node("step") {
                    let step = self.expression(step)?;
                    format!("for {identifier} in range({from}, {limit}, {step})")
                } else if start.is_number(0.0) {
                    format!("for {identifier} in range({limit})")
                } else {
                    format!("for {identifier} in range({from}, {limit})")
                }
            }
            "blood" | "kova" => {
                // A typed endpoint keeps the inferred index signed even for 0 - n.
                let blood = self.id() == "blood";
                let signed = |value: &str| {
                    if blood {
                        format!("{value}i64")
                    } else {
                        format!("i64({value})")
                    }
                };
                let separator = if blood { ".." } else { "..<" };
                let (lower, upper) = if start.is("Number") {
                    (signed(&from), to)
                } else if end.is("Number") {
                    (from, signed(&to))
                } else {
                    (from, to)
                };
                format!("for {identifier} in {lower}{separator}{upper}")
            }
            "ruby" if self.syntax.id == "crystal" => {
                format!("({from}...{to}).each do |{identifier}|")
            }
            "ruby" => {
                if let Some(step) = statement.node("step") {
                    let last = literal_range_bound(start, end, step, -1)
                        .ok_or_else(|| GrammarError::new(RUBY_RANGE_ERROR))?;
                    let stride = self.expression(step)?;
                    format!("({from}).step({last}, {stride}) do |{identifier}|")
                } else {
                    format!("for {identifier} in {from}...{to}")
                }
            }
            "lua" => {
                if let Some(step) = statement.node("step") {
                    let last = lua_range_bound(start, end, step, true)
                        .ok_or_else(|| GrammarError::new(LUA_RANGE_ERROR))?;
                    let stride = self.expression(step)?;
                    format!("for {identifier} = {from}, {last}, {stride} do")
                } else {
                    let last = self.expression(&add(end.clone(), number(-1.0)))?;
                    format!("for {identifier} = {from}, {last} do")
                }
            }
            "rust" => match statement.node("step") {
                Some(step) => rust_stepped_header(identifier, &from, start, end, step)?,
                None => format!("for {identifier} in {from}..{to}"),
            },
            "kotlin" => match statement.node("step") {
                Some(step) => kotlin_stepped_header(identifier, &from, start, end, step)?,
                None => format!("for ({identifier} in {from} until {to})"),
            },
            "swift" => {
                if let Some(step) = statement.node("step") {
                    if self.syntax.version == Some("1") {
                        return Err(GrammarError::new(
                            "Swift 1 stepped ranges require a separate lowering",
                        ));
                    }
                    let limit = literal_range_bound(start, end, step, 0)
                        .ok_or_else(|| GrammarError::new(SWIFT_RANGE_ERROR))?;
                    let stride = self.expression(step)?;
                    format!(
                        "for {identifier} in Swift.stride(from: {from}, to: {limit}, by: {stride})"
                    )
                } else if is_literal_range(start, end) && !to.starts_with('-') {
                    format!("for {identifier} in {from}..<{to}")
                } else {
                    format!("for {identifier} in {SWIFT_DYNAMIC_RANGE}({from}, {to})")
                }
            }
            "perl" => format!("for my {target} ({from} .. {last})"),
            "dart" => {
                format!("for (var {identifier} = {from}; {identifier} < {to}; {identifier}++)")
            }
            // A Long start makes the range Long, so a Long end fits.
            "scala" => {
                if let Some(step) = statement.node("step") {
                    let limit = scala_range_end(start, end, step, false)
                        .ok_or_else(|| GrammarError::new(SCALA_RANGE_ERROR))?;
                    let first = number_text(start);
                    let stride = number_text(step);
                    format!("for ({identifier} <- {first}L until {limit}L by {stride}L)")
                } else {
                    let first = if start.is("Number") && !from.ends_with('L') {
                        format!("{from}{}", self.syntax.long_suffix.unwrap_or_default())
                    } else {
                        from
                    };
                    format!("for ({identifier} <- {first} until {to})")
                }
            }
            "julia" => {
                if let Some(step) = statement.node("step") {
                    let last = literal_range_bound(start, end, step, -1)
                        .ok_or_else(|| GrammarError::new(JULIA_RANGE_ERROR))?;
                    let stride = self.expression(step)?;
                    format!("for {identifier} in {from}:{stride}:{last}")
                } else {
                    format!("for {identifier} in {from}:{last}")
                }
            }
            "r" => {
                let range = match statement.node("step") {
                    Some(step) => r_stepped_sequence(start, end, step)
                        .ok_or_else(|| GrammarError::new(R_RANGE_ERROR))?,
                    None if !is_literal_range(start, end) => {
                        format!("{R_DYNAMIC_RANGE}({from}, {to})")
                    }
                    None => format!("{from}:{last}"),
                };
                // Colon and seq.int can produce integer vectors even with double bounds.
                if self.syntax.number_suffix.is_none() {
                    format!("for ({identifier} in base::as.double({range}))")
                } else {
                    format!("for ({identifier} in {range})")
                }
            }
            "groovy" if is_literal_range(start, end) && !to.starts_with('-') => {
                format!("for ({identifier} in {from}..<{to})")
            }
            "groovy" => format!("for ({identifier} in {GROOVY_DYNAMIC_RANGE}([{from}, {to}]))"),
            "nim" => format!("for {identifier} in {from} ..< {to}"),
            "d" => c_style("long"),
            _ => "undefined".to_owned(),
        };
        self.open_block(&header);
        self.body(field(statement, "body")?)?;
        self.close_block();
        Ok(())
    }

    /// The loop header is the language's `for_each` template with the loop
    /// variable, its type and the array filled in.
    pub(crate) fn for_each_loop(&mut self, statement: &Node) -> Result<()> {
        if self.syntax.id == "objc"
            && statement
                .node("array")
                .is_some_and(|a| super::objpak_objc::collection(self, a))
        {
            return super::objpak_objc::for_each(self, statement);
        }
        let array = field(statement, "array")?;
        let meta = statement.str("type").unwrap_or("integer");
        let element = if self.id() == "cpp" && meta == "text" {
            "auto".to_owned()
        } else {
            self.type_name(meta)
        };
        let variable = self.variable(statement.str("variable").unwrap_or_default());
        let written = self.expression(array)?;
        let header = if self.id() == "rust" && array.str("type") == Some("set<text>") {
            format!("for {variable} in {written}.iter()")
        } else if self.id() == "rust" && array.str("type") == Some("array<text>") {
            format!("for {variable} in &{written}")
        } else if self.id() == "rust"
            && array
                .str("type")
                .is_some_and(|ty| ty.starts_with("source:&"))
        {
            format!("for &{variable} in {written}")
        } else {
            self.syntax
                .for_each
                .unwrap_or_default()
                .replace("{type}", &element)
                .replace("{variable}", &variable)
                .replace("{array-name}", array.str("name").unwrap_or_default())
                .replace("{array}", &written)
        };
        self.open_block(&header);
        if self.id() == "matlab" && array.str("type") == Some("array<text>") {
            self.line(&format!("{variable} = {variable}{{1}};"));
        }
        self.body(field(statement, "body")?)?;
        self.close_block();
        Ok(())
    }

    // ---- functions and program ----
    pub(crate) fn signature(&mut self, item: &Node) -> String {
        let dialect = self.dialect;
        dialect.signature(self, item)
    }

    pub(crate) fn base_signature(&mut self, item: &Node) -> String {
        let name = item.str("name").unwrap_or_default();
        let cpp = self.id() == "cpp";
        let parameters: Vec<(String, String)> = item
            .nodes("parameters")
            .iter()
            .map(|parameter| {
                let kind = if cpp { parameter.str("cppType") } else { None };
                (
                    parameter.str("name").unwrap_or_default().to_owned(),
                    kind.or_else(|| parameter.str("type"))
                        .unwrap_or_default()
                        .to_owned(),
                )
            })
            .collect();
        let typed = |emitter: &mut Self, render: &dyn Fn(&str, &str) -> String| {
            parameters
                .iter()
                .zip(item.nodes("parameters"))
                .map(|((id, kind), parameter)| {
                    let mut written = emitter.type_name(kind);
                    if parameter.str("passing") == Some("mutable-reference") {
                        match emitter.id() {
                            "rust" => written = format!("&mut {written}"),
                            "cpp" => written.push('&'),
                            "swift" => written = format!("inout {written}"),
                            "nim" => written = format!("var {written}"),
                            _ => {}
                        }
                    }
                    let text = if emitter.syntax.id == "rattle"
                        && let Some(pattern) = parameter.node("pattern")
                    {
                        let binding = crate::formal::rattle_contracts::pattern_text(pattern)
                            .unwrap_or_default();
                        render(&binding, &written)
                    } else if emitter.id() == "rust" && parameter.flag("mutable") == Some(true) {
                        render(&format!("mut {id}"), &written)
                    } else {
                        render(id, &written)
                    };
                    if emitter.syntax.id == "rattle"
                        && let Some(attrs) = parameter.str("attributes")
                    {
                        format!("{attrs} {text}")
                    } else {
                        text
                    }
                })
                .collect::<Vec<_>>()
                .join(", ")
        };
        let names = parameters
            .iter()
            .map(|(id, _)| id.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        let return_type = item.str("returnType").unwrap_or_default().to_owned();
        let returns = super::wide_accumulators::type_name(self.id(), item)
            .map_or_else(|| self.type_name(&return_type), str::to_owned);
        let after = |arrow: &str| {
            if return_type == "nothing" {
                String::new()
            } else {
                format!("{arrow}{returns}")
            }
        };
        match self.id() {
            "javascript" => format!("function {name}({names})"),
            "typescript" => format!(
                "function {name}({}): {returns}",
                typed(self, &|id, kind| format!("{id}: {kind}"))
            ),
            "python" | "ruby" => format!("def {name}({names})"),
            "lua" => format!("local function {name}({names})"),
            "php" => format!(
                "function {name}({})",
                item.nodes("parameters")
                    .iter()
                    .map(|p| {
                        let prefix = if p.str("passing") == Some("mutable-reference") {
                            "&"
                        } else {
                            ""
                        };
                        format!("{prefix}${}", p.str("name").unwrap_or_default())
                    })
                    .collect::<Vec<_>>()
                    .join(", ")
            ),
            "go" => {
                let list = typed(self, &|id, kind| format!("{id} {kind}"));
                format!("func {name}({list}){}", after(" "))
            }
            "rust" => {
                let list = typed(self, &|id, kind| format!("{id}: {kind}"));
                format!("fn {name}({list}){}", after(" -> "))
            }
            "kotlin" => {
                let list = typed(self, &|id, kind| format!("{id}: {kind}"));
                format!("fun {name}({list}){}", after(": "))
            }
            "swift" => {
                let legacy = self.syntax.version == Some("1");
                let list = typed(self, &|id, kind| {
                    if legacy {
                        if let Some(value) = kind.strip_prefix("inout ") {
                            return format!("inout {id}: {value}");
                        }
                        return format!("{id}: {kind}");
                    }
                    let escaping = if kind.starts_with('(') {
                        "@escaping "
                    } else {
                        ""
                    };
                    format!("_ {id}: {escaping}{kind}")
                });
                format!("func {name}({list}){}", after(" -> "))
            }
            "perl" => format!("sub {name}"),
            "scala" => format!("def {name}({}): {returns} =", typed(self, &scala_binding)),
            "julia" => format!("function {name}({names})"),
            "r" => format!("{name} <- function({names})"),
            "nim" => {
                let list = typed(self, &|id, kind| format!("{id}: {kind}"));
                format!("proc {name}({list}){} =", after(": "))
            }
            "csharp" | "java" => format!(
                "static {returns} {name}({})",
                typed(self, &|id, kind| format!("{kind} {id}"))
            ),
            "c" => {
                let parameters = parameters
                    .iter()
                    .map(|(id, kind)| match kind.as_str() {
                        kind if kind.starts_with("function<") => {
                            self.type_name(kind).replace("(*)", &format!("(*{id})"))
                        }
                        "array<text>" => format!("const char *{id}[]"),
                        "array<real>" => format!("double {id}[]"),
                        "array" => format!("{} {id}[]", self.type_name("integer")),
                        _ => format!("{} {id}", self.type_name(kind)),
                    })
                    .collect::<Vec<_>>()
                    .join(", ");
                format!("{returns} {name}({parameters})")
            }
            _ => format!(
                "{returns} {name}({})",
                typed(self, &|id, kind| format!("{kind} {id}"))
            ),
        }
    }

    pub(crate) fn function_definition(&mut self, item: &Node) -> Result<()> {
        let _origin = crate::emission_map::active(item);
        if item.node("documentation").is_some()
            && !matches!(self.id(), "python" | "javascript" | "typescript")
        {
            return Err(GrammarError::new(format!(
                "Cannot emit runtime documentation in {}",
                self.id()
            )));
        }
        let dialect = self.dialect;
        dialect.function_definition(self, item)
    }

    pub(crate) fn comments(&mut self, owner: &Node, key: &str) {
        crate::emission_map::for_each_comment(owner, key, |text| self.comment(text));
    }

    pub(crate) fn base_function_definition(&mut self, item: &Node) -> Result<()> {
        self.comments(item, "comments");
        self.write_annotations(item)?;
        let mut signature = self
            .metadata_signature(item)?
            .unwrap_or_else(|| self.signature(item));
        // Lua defines a function it declared ahead without `local`, which
        // would declare a second variable.
        if self.syntax.forward_declarations == ForwardDeclarations::Local
            && self
                .announced
                .contains(item.str("name").unwrap_or_default())
        {
            signature = signature.trim_start_matches("local ").to_owned();
        }
        self.open_block(&signature);
        if self.id() == "python"
            && let Some(documentation) = item.node("documentation")
        {
            let written = self.expression(documentation)?;
            self.line(&written);
        }
        // Perl receives its arguments in @_.
        let parameters = item.nodes("parameters");
        if self.syntax.unpacked_parameters && !parameters.is_empty() {
            let names = parameters
                .iter()
                .map(|parameter| self.variable(parameter.str("name").unwrap_or_default()))
                .collect::<Vec<_>>();
            self.line(&format!("my ({}) = @_;", names.join(", ")));
        }
        if self.uses.contains("eager-calls") {
            for parameter in &parameters {
                let name = self.variable(parameter.str("name").unwrap_or_default());
                self.line(&format!("base::force({name})"));
            }
        }
        self.body(field(item, "body")?)?;
        self.close_block();
        super::documentation::write_assignment(self, item)?;
        Ok(())
    }

    pub(crate) fn main_header(&self) -> Option<&'static str> {
        match self.id() {
            "c" => Some("int main(void)"),
            "cpp" => Some("int main()"),
            "go" => Some("func main()"),
            "rust" => Some("fn main()"),
            "kotlin" => Some("fun main()"),
            "csharp" => Some("static void Main()"),
            "java" => Some("public static void main(String[] args)"),
            "dart" => Some("void main()"),
            "scala" => Some("def main(args: Array[String]): Unit ="),
            "julia" => Some("function main()"),
            "d" => Some("void main()"),
            _ => None,
        }
    }

    /// `int male(int index);` in C, `proc male(index: int): int` in Nim and
    /// `local male` in Lua.
    pub(crate) fn forward_declaration(&mut self, item: &Node) -> String {
        let dialect = self.dialect;
        dialect.forward_declaration(self, item)
    }

    pub(crate) fn base_forward_declaration(&mut self, item: &Node) -> String {
        match self.syntax.forward_declarations {
            ForwardDeclarations::Local => {
                format!("local {}", item.str("name").unwrap_or_default())
            }
            ForwardDeclarations::Heading => {
                let signature = self.signature(item);
                signature.trim_end_matches('=').trim_end().to_owned()
            }
            _ => format!("{};", self.signature(item)),
        }
    }

    /// The top-level statements, in a main procedure where the language has
    /// one.
    pub(crate) fn main(&mut self, program: &Node) -> Result<()> {
        let dialect = self.dialect;
        dialect.main(self, program)
    }

    pub(crate) fn base_main(&mut self, program: &Node) -> Result<()> {
        self.comments(program, "mainComments");
        if self.exception_main(program)? || super::objpak_writer::argument_main(self, program)? {
            return Ok(());
        }
        let main = field(program, "main")?;
        let parameters = program.nodes("mainParameters");
        let header = if let [count, vector] = parameters.as_slice() {
            Some(format!(
                "int main(int {}, char **{})",
                self.variable(count.str("name").unwrap_or_default()),
                self.variable(vector.str("name").unwrap_or_default()),
            ))
        } else if self.syntax.id == "rattle" && main.str("returnType") == Some("integer") {
            Some("fn main() -> u8".to_owned())
        } else if self.syntax.id == "rattle"
            && let Some(ty) = main.str("returnType").filter(|s| s.starts_with("source:"))
        {
            Some(format!("fn main() -> {}", self.type_name(ty)))
        } else {
            self.main_header().map(str::to_owned)
        };
        if let Some(header) = header {
            self.open_block(&header);
            self.body(main)?;
            self.close_block();
            // Julia calls its main function itself.
            if let Some(call) = self.syntax.call_main {
                self.line("");
                self.line(call);
            }
        } else {
            self.body(main)?;
        }
        Ok(())
    }

    pub(crate) fn program(&mut self, program: &Node) -> Result<String> {
        let dialect = self.dialect;
        dialect.program(self, program)
    }

    pub(crate) fn base_program(&mut self, program: &Node) -> Result<String> {
        self.range_iterator = super::stepped_range::emit_name(program, &self.syntax);
        if self.id() == "python" {
            self.python_names = super::names::declared_names(program);
        }
        self.prepare_exceptions(program);
        super::callable_writer::prepare(self, program);
        let items = if self.id() == "cpp" {
            super::cpp_library::cpp_file_items(program)
        } else {
            program.nodes("functions")
        };
        let inside_class = self.syntax.entry_point == EntryPoint::ClassMethod;
        if inside_class {
            let container = self.syntax.container.unwrap_or(if self.id() == "csharp" {
                "class Program"
            } else {
                "class Main"
            });
            self.open_block(container);
            for line in super::runtime_operations::definitions(self) {
                self.line(&line);
            }
        }
        if self.syntax.forward_declarations != ForwardDeclarations::None {
            let announced = later_calls(items.iter().copied());
            for item in &announced {
                let name = item.str("name").unwrap_or_default().to_owned();
                let announcement = self.forward_declaration(item);
                self.line(&announcement);
                self.announced.insert(name);
            }
            if !announced.is_empty() {
                self.line("");
            }
        }
        for definition in program.nodes("definitions") {
            if definition.is("ClassDefinition") {
                super::objects::write_class(self, definition)?;
            } else {
                super::records::write_record(self, definition)?;
            }
            self.line("");
        }
        for (index, item) in items.iter().enumerate() {
            if !item.is("Function") {
                self.statement(item)?;
                continue;
            }
            self.function_definition(item)?;
            // A main procedure of its own is set apart from the functions.
            if item.flag("blankAfter") != Some(false)
                || (index + 1 == items.len() && self.main_header().is_some())
            {
                self.line("");
            }
        }
        self.main(program)?;
        if inside_class {
            if self.id() == "java" {
                super::callable_writer::write_java_declarations(self);
            }
            self.close_block();
        }
        while self.lines.last().is_some_and(String::is_empty) {
            self.lines.pop();
        }
        let body = std::mem::take(&mut self.lines);
        // File comments come first, except where a header must open the file.
        if self.id() == "php" {
            self.lines.push("<?php".into());
            self.lines.push(String::new());
        }
        let comments = program.texts("comments");
        self.comments(program, "comments");
        if !comments.is_empty() {
            self.line("");
        }
        let mut all = std::mem::take(&mut self.lines);
        all.extend(self.prelude(program));
        if !inside_class {
            all.extend(super::runtime_operations::definitions(self));
        }
        if let Some(iterator) = &self.range_iterator {
            let runtime = super::stepped_range::runtime(iterator, self.id());
            all.extend(runtime.lines().map(str::to_owned));
            all.push(String::new());
        }
        all.extend(body);
        if self.id() == "python" && self.syntax.print_statement {
            let encoding = super::versions::PYTHON_UTF8_DECLARATION;
            let index = usize::from(all.first().is_some_and(|line| line.starts_with("#!")));
            if all.get(index).map(String::as_str) != Some(encoding)
                && all.iter().any(|line| !line.is_ascii())
            {
                all.insert(index, encoding.into());
            }
        }
        Ok(all.render(self.syntax.id))
    }
}

/// Render a typed, adapted meta program in a language.
/// An empty line after a function unless the source had none before the
/// next function; the last one is always set apart from the main program.
pub fn spaced_after<N: std::borrow::Borrow<Node>>(functions: &[N], index: usize) -> bool {
    functions[index].borrow().flag("blankAfter") != Some(false) || index + 1 == functions.len()
}

pub fn emit_program(program: &Node, language: &str) -> Result<String> {
    let syntax = language_syntax(language)?;
    if let Some(result) = super::c_pointers::write(program, syntax.id) {
        return result;
    }
    if syntax.id == "sql"
        || matches!(syntax.id, "c" | "objc")
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
    {
        crate::meta::ontology::require_concept_support(
            program,
            language,
            crate::translator::support_groups(),
            crate::meta::ontology::Route {
                read_back: true,
                ..Default::default()
            },
        )?;
    }
    if let Some(written) = crate::meta::scalar_selections::plan(program, language) {
        return Ok(written);
    }
    if language == "agda"
        && let Some(written) = crate::meta::agda_equations::plan(program)
    {
        return Ok(written);
    }
    if language == "sql"
        && let Some(written) =
            super::regex_sql::write(program).or_else(|| super::sqlite_lookup::write(program))
    {
        return Ok(written);
    }
    if let Some(written) = super::real_reductions::write(program, language) {
        return Ok(written);
    }
    let mut syntax = super::wide_accumulators::scalar_syntax(program, syntax);
    syntax.preserve_borrows = syntax.id == "rattle" && program.node("rattle").is_some();
    let carried = super::c_array_lengths::carry(program, &syntax)?;
    let (program, prelude) = carried
        .as_ref()
        .map_or((program, ""), |(tree, prelude)| (tree, prelude.as_str()));
    let files = super::c_array_lengths::prepare_file_bytes(program, &syntax)?;
    let program = files.as_ref().unwrap_or(program);
    let widened = super::wide_accumulators::widen(program, &syntax);
    let program = widened.as_ref().unwrap_or(program);
    let closures = super::c_closures::prelude(program, &syntax);
    let stored = super::c_array_storage::store(program, &syntax, files.is_some())?;
    let (program, storage) = stored
        .as_ref()
        .map_or((program, ""), |(tree, header)| (tree, header.as_str()));
    let typed = super::subprogram_closures::write(program);
    let program = typed.as_ref().unwrap_or(program);
    let mut emitter = Emitter::new(syntax);
    if emitter.id() == "cpp"
        && emitter
            .syntax
            .types
            .is_some_and(|t| t.integer == "std::int64_t")
    {
        emitter.uses.insert("cstdint");
    }
    super::objpak_writer::prepare(&mut emitter, program);
    super::sql_values::prepare_emitter(&mut emitter, program);
    super::real_printing::prepare_emitter(&mut emitter, program);
    super::text_building::prepare_emitter(&mut emitter, program);
    super::runtime_operations::prepare(&mut emitter, program)?;
    if emitter.syntax.id == "csharp" {
        emitter.program(&super::query_writer::csharp_query_names(program.clone()))
    } else {
        emitter
            .program(program)
            .map(|written| prelude.to_owned() + storage + &closures + &written)
            .and_then(|source| super::dart_async::write(source, &emitter.syntax))
    }
}
