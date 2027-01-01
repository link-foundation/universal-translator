//! MATLAB and GNU Octave: a script whose functions come first (Octave
//! defines them as the script runs, so `1;` keeps the file a script), and
//! whose output goes through fprintf with a format. A function returns by
//! setting its output variable and leaving with `return`. Numbers are
//! doubles: fix(a / b) divides and rem(a, b) is the remainder.

use std::collections::VecDeque;

use super::shared::each_statement;
use super::{EmitterDialect, ParserDialect};
use crate::formal::arrays::offset;
use crate::formal::emitter::{Emitter, Result, field, spaced_after};
use crate::formal::lexer::TokenType;
use crate::formal::loop_control;
use crate::formal::numbers::is_real;
use crate::formal::parser::{Parsed, Parser};
use crate::formal::real_printing::{printed, routine_lines};
use crate::formal::stepped_range::literal_range_bound;
use crate::meta::GrammarError;
use crate::meta::{Node, add, block, number, text};

pub(crate) struct Matlab;

/// The output variable of every function that returns a value.
const RESULT: &str = "result";
const RANGE_ERROR: &str =
    "MATLAB stepped ranges require literal 32-bit integer controls and a nonzero stride";

fn stepped_bound(start: &Node, bound: &Node, step: &Node, inclusive: bool) -> Option<f64> {
    let shifted = literal_range_bound(start, bound, step, if inclusive { 1 } else { -1 })?;
    let last = if inclusive {
        bound.number("value")?
    } else {
        shifted
    };
    // Keep the distance and the individual terms exact in the native double range.
    let controls = [start.number("value")?, last, step.number("value")?];
    controls
        .into_iter()
        .all(|value| (f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(&value))
        .then_some(shifted)
}

/// The output variable of the function being read.
#[derive(Default)]
struct Output {
    name: Option<String>,
}

/// The parts of a format and its values: %d, %g and %s take the next value.
fn format_parts(
    format: &str,
    values: Vec<Node>,
    line: usize,
    literal_only: bool,
) -> Parsed<Vec<Node>> {
    let invalid = || {
        GrammarError::syntax(
            "MATLAB standard error requires a literal format and values",
            line,
        )
    };
    let mut values = VecDeque::from(values);
    let mut parts = Vec::new();
    let mut literal = String::new();
    let mut chars = format.chars().peekable();
    while let Some(character) = chars.next() {
        match (character, chars.peek().copied()) {
            ('%', Some('%')) => {
                chars.next();
                literal.push('%');
            }
            ('%', Some('c')) => {
                chars.next();
                if !values
                    .pop_front()
                    .is_some_and(|value| value.is("Number") && value.number("value") == Some(0.0))
                {
                    return Err(GrammarError::syntax(
                        "MATLAB %c requires a literal zero",
                        line,
                    ));
                }
                literal.push('\0');
            }
            ('%', Some(conversion @ ('d' | 'g' | 's'))) => {
                chars.next();
                if !literal.is_empty() {
                    parts.push(text(std::mem::take(&mut literal)));
                }
                let value = values.pop_front();
                if literal_only
                    && (conversion != 's' || !value.as_ref().is_some_and(|item| item.is("Text")))
                {
                    return Err(invalid());
                }
                parts.extend(value);
            }
            ('\\', Some(escaped)) => {
                chars.next();
                match escaped {
                    'n' => literal.push('\n'),
                    't' => literal.push('\t'),
                    'r' => literal.push('\r'),
                    '\\' => literal.push('\\'),
                    _ if literal_only => return Err(invalid()),
                    other => {
                        literal.push('\\');
                        literal.push(other);
                    }
                }
            }
            ('%' | '\\', _) if literal_only => return Err(invalid()),
            _ => literal.push(character),
        }
    }
    if !literal.is_empty() {
        parts.push(text(literal));
    }
    if literal_only && !values.is_empty() {
        return Err(invalid());
    }
    Ok(parts)
}

/// Text in one piece is plain text.
fn merged(value: Node) -> Node {
    if !value.is("Interpolation") {
        return value;
    }
    let parts = value.nodes("parts");
    if parts.iter().all(|part| part.is("Text")) {
        let joined: String = parts
            .iter()
            .map(|part| part.str("value").unwrap_or_default())
            .collect();
        return text(joined);
    }
    value
}

// ---- reading ----

impl ParserDialect for Matlab {
    /// `1;`, functions, then the statements of the script; source(...)
    /// loads the common library.
    fn program(&self, p: &mut Parser) -> Parsed {
        let mut items = Vec::new();
        while p.kind(0) != TokenType::End {
            p.gather_comments(&mut items);
            if p.kind(0) == TokenType::End {
                break;
            }
            if p.kind(0) == TokenType::Number && p.is_at(";", 1) {
                p.position += 1;
            } else if p.is("source") && p.is_at("(", 1) {
                let start = p.position;
                p.skip_line();
                // Preserve quoted paths and distinguish variables from literals.
                let used: String = p.tokens[start..p.position]
                    .iter()
                    .map(|token| {
                        if token.kind == TokenType::Text {
                            format!("'{}'", token.value.replace('\'', "''"))
                        } else {
                            token.value.clone()
                        }
                    })
                    .collect();
                items.push(Node::new("Import").with("text", used));
            } else if p.accept("function") {
                items.push(p.function_definition()?);
            } else {
                items.push(p.statement()?);
            }
            p.skip_lines_keeping(&mut items);
        }
        Ok(Node::new("SourceProgram")
            .with("language", p.syntax.id)
            .with("items", items))
    }

    /// function output = name(a, b) ... end, or function name(a, b) ... end.
    fn function_definition(&self, p: &mut Parser) -> Parsed {
        let output = if p.is_at("=", 1) {
            Some(p.next()?.value)
        } else {
            None
        };
        if output.is_some() {
            p.expect("=")?;
        }
        p.state::<Output>().name = output;
        let name = p.expect_name()?;
        let mut parameters = Vec::new();
        if p.accept("(") {
            while !p.accept(")") {
                parameters.push(Node::new("Parameter").with("name", p.expect_name()?));
                p.accept(",");
            }
        }
        let body = until_end(p)?;
        p.state::<Output>().name = None;
        Ok(Node::new("Function")
            .with("name", name)
            .with("parameters", parameters)
            .with("body", body))
    }

    /// Statements: if, while, for, fprintf, return, assignments and calls.
    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.kind(0) == TokenType::Name
            && let Some(action) = loop_control::action(p.syntax.id, p.value(0))
        {
            p.position += 1;
            p.end_statement()?;
            return Ok(Node::new("LoopControl").with("action", action));
        }
        if p.accept("if") {
            return matlab_if(p);
        }
        if p.accept("while") {
            let condition = p.expression()?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", until_end(p)?));
        }
        if p.accept("for") {
            return matlab_for(p);
        }
        if p.accept("return") {
            return Ok(Node::new("Return"));
        }
        if p.is("fprintf") || p.is("disp") {
            return output(p);
        }
        if let Some(close) = p.is_element_assignment() {
            return p.element_assignment(close);
        }
        if p.kind(0) == TokenType::Name && p.is_at("=", 1) {
            let name = p.next()?.value;
            p.position += 1;
            let value = p.expression()?;
            // A function returns by setting its output variable and leaving.
            if p.state::<Output>().name.as_deref() == Some(name.as_str()) {
                p.skip_lines();
                p.accept("return");
                return Ok(Node::new("Return").with("value", value));
            }
            return Ok(Node::new("Assignment")
                .with("name", name)
                .with("operator", "=")
                .with("value", value));
        }
        let expression = Parser::called(p.expression()?);
        Ok(Node::new("Evaluate").with("expression", expression))
    }

    /// rem(a, b) is the remainder and sprintf(format, ...) is text.
    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.accept("{") {
            let elements = p.element_list("}")?;
            if elements
                .iter()
                .any(|item| matches!(item.kind.as_str(), "Number" | "Boolean" | "ArrayLiteral"))
            {
                return Err(GrammarError::syntax(
                    "Expected a text cell vector",
                    p.current().line,
                ));
            }
            return Ok(Node::new("ArrayLiteral")
                .with("elements", elements)
                .with("type", "array<text>"));
        }
        if p.kind(0) == TokenType::Name && p.is_at("{", 1) {
            let array = Node::new("Name").with("name", p.expect_name()?);
            p.expect("{")?;
            let index = offset(p.expression()?, -1);
            p.expect("}")?;
            return Ok(Node::new("Index").with("array", array).with("index", index));
        }
        if p.accept("@") {
            if !p.is("(") {
                return Ok(Node::new("FunctionReference").with("name", p.expect_name()?));
            }
            let parameters = p
                .parameter_list()?
                .into_iter()
                .filter_map(|p| p.str("name").map(str::to_owned))
                .collect::<Vec<_>>();
            return Ok(Node::new("Lambda")
                .with("parameters", parameters)
                .with("body", p.expression()?));
        }
        if p.is("rem") && p.is_at("(", 1) {
            p.position += 2;
            let left = p.expression()?;
            p.expect(",")?;
            let right = p.expression()?;
            p.expect(")")?;
            return Ok(Node::new("Binary")
                .with("operator", "remainder")
                .with("left", left)
                .with("right", right));
        }
        if p.is("sprintf") && p.is_at("(", 1) {
            p.position += 2;
            let (format, values, line) = formatted(p)?;
            let parts = format_parts(&format, values, line, false)?;
            return Ok(merged(Node::new("Interpolation").with("parts", parts)));
        }
        p.base_primary()
    }
}

/// fprintf('format\n', values) and disp(value).
fn output(p: &mut Parser) -> Parsed {
    let callee = p.next()?.value;
    p.expect("(")?;
    if callee == "disp" {
        let value = p.expression()?;
        p.expect(")")?;
        return Ok(Node::new("Print")
            .with("value", value)
            .with("newline", true));
    }
    let stderr = p.kind(0) == TokenType::Number && p.value(0) == "2";
    if stderr {
        p.next()?;
        p.expect(",")?;
    }
    let (format, values, line) = formatted(p)?;
    let newline = format.strip_suffix('n').is_some_and(|prefix| {
        prefix
            .bytes()
            .rev()
            .take_while(|byte| *byte == b'\\')
            .count()
            % 2
            == 1
    });
    let format = if newline {
        &format[..format.len() - 2]
    } else {
        &format
    };
    let mut parts = format_parts(format, values, line, stderr)?;
    let value = if parts.len() > 1 || parts.first().is_some_and(|part| part.is("Text")) {
        Node::new("Interpolation").with("parts", parts)
    } else if parts.is_empty() {
        text("")
    } else {
        parts.remove(0)
    };
    Ok(Node::new(if stderr { "PrintError" } else { "Print" })
        .with("value", merged(value))
        .with("newline", newline))
}

/// The format (as written) and the values of fprintf or sprintf, after the
/// opening bracket.
fn formatted(p: &mut Parser) -> Parsed<(String, Vec<Node>, usize)> {
    let format = p.next()?;
    if format.kind != TokenType::Text {
        return Err(GrammarError::syntax("A format must be text", format.line));
    }
    let mut values = Vec::new();
    while p.accept(",") {
        values.push(p.expression()?);
    }
    p.expect(")")?;
    Ok((format.value, values, format.line))
}

/// Each MATLAB iteration reads a column. Reshape the vector into a row so
/// each column is a scalar, including for a column vector or an empty array.
fn iteration_vector(expression: &Node) -> Option<Node> {
    if !expression.is("Call") || expression.str("callee") != Some("builtin") {
        return None;
    }
    let args = expression.nodes("arguments");
    let [callee, array, rows, columns] = args.as_slice() else {
        return None;
    };
    (callee.is("Text")
        && callee.str("value") == Some("reshape")
        && rows.is_number(1.0)
        && columns.is("ArrayLiteral")
        && columns.nodes("elements").is_empty())
    .then(|| (*array).clone())
}

/// The colon range includes its last bound when the stride reaches it.
fn matlab_for(p: &mut Parser) -> Parsed {
    let variable = p.expect_name()?;
    p.expect("=")?;
    let start = p.expression()?;
    if !p.accept(":") {
        let array = iteration_vector(&start).ok_or_else(|| {
            GrammarError::syntax(
                "MATLAB iteration expects a scalar range or a row vector",
                p.current().line,
            )
        })?;
        p.skip_lines();
        let unpack = [
            variable.as_str(),
            "=",
            variable.as_str(),
            "{",
            "1",
            "}",
            ";",
        ];
        if unpack
            .iter()
            .enumerate()
            .all(|(i, token)| p.peek(i).value == *token)
        {
            for _ in unpack {
                p.next()?;
            }
        }
        return Ok(Node::new("ForEach")
            .with("variable", variable)
            .with("array", array)
            .with("body", until_end(p)?));
    }
    let control = p.expression()?;
    let mut range = Node::new("CountingLoop").with("variable", variable);
    if p.accept(":") {
        let last = p.expression()?;
        let end = stepped_bound(&start, &last, &control, true)
            .ok_or_else(|| GrammarError::syntax(RANGE_ERROR, p.current().line))?;
        range = range.with("end", number(end)).with("step", control);
    } else {
        range = range.with("end", add(control, number(1.0)));
    }
    Ok(range.with("start", start).with("body", until_end(p)?))
}

fn until_end(p: &mut Parser) -> Parsed {
    let statements = p.statements_until(&|p| p.is("end"))?;
    p.expect("end")?;
    Ok(block(statements))
}

/// if ... elseif ... else ... end: the chain shares one `end`.
fn matlab_if(p: &mut Parser) -> Parsed {
    let condition = p.expression()?;
    let then = block(p.statements_until(&|p| p.is("elseif") || p.is("else") || p.is("end"))?);
    let found = Node::new("If")
        .with("condition", condition)
        .with("then", then);
    if p.accept("elseif") {
        return Ok(found.with("otherwise", matlab_if(p)?));
    }
    if p.accept("else") {
        return Ok(found.with("otherwise", until_end(p)?));
    }
    p.expect("end")?;
    Ok(found)
}

// ---- writing ----

/// Text in a format: % and \ are doubled, a line end is \n.
fn format_text(value: &str, values: &mut Vec<String>) -> String {
    values.extend(value.matches('\0').map(|_| String::from("0")));
    value
        .replace('\'', "''")
        .replace('%', "%%")
        .replace('\\', "\\\\")
        .replace('\0', "%c")
        .replace('\n', "\\n")
        .replace('\t', "\\t")
        .replace('\r', "\\r")
}

/// Text literals go in the format. Text and formatted reals use %s.
fn format(e: &mut Emitter, parts: &[Node], ending: &str) -> Result<String> {
    let mut values = Vec::new();
    let mut pieces = String::new();
    for part in parts {
        if part.is("Text") {
            pieces.push_str(&format_text(
                part.str("value").unwrap_or_default(),
                &mut values,
            ));
        } else {
            values.push(printed(e, part, 0.0)?);
            pieces.push_str(if part.str("type") == Some("text") || is_real(part) {
                "%s"
            } else {
                "%d"
            });
        }
    }
    Ok(format_arguments(&format!("{pieces}{ending}"), values))
}

fn format_arguments(format: &str, values: Vec<String>) -> String {
    std::iter::once(format!("'{format}'"))
        .chain(values)
        .collect::<Vec<_>>()
        .join(", ")
}

impl EmitterDialect for Matlab {
    /// Single quotes keep backslashes; text with a line end is a format.
    fn quote(&self, _: &Emitter, value: &str) -> String {
        if value.contains(['\0', '\n', '\t', '\r']) {
            let mut values = Vec::new();
            let format = format_text(value, &mut values);
            return format!("sprintf({})", format_arguments(&format, values));
        }
        format!("'{}'", value.replace('\'', "''"))
    }

    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        Ok(format!("sprintf({})", format(e, parts, "")?))
    }

    fn binary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if expression.str("operator") != Some("remainder") {
            return e.base_binary(expression, parent);
        }
        let left = e.expression(field(expression, "left")?)?;
        let right = e.expression(field(expression, "right")?)?;
        Ok(format!("rem({left}, {right})"))
    }

    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let parts = if value.is("Interpolation") {
            value.node_list("parts")
        } else {
            vec![value.clone()]
        };
        let ending = if statement.flag("newline") == Some(true) {
            "\\n"
        } else {
            ""
        };
        Ok(format!("fprintf({});", format(e, &parts, ending)?))
    }

    fn print_error(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        if !value.is("Text") {
            return Err(GrammarError::new(
                "MATLAB standard error requires literal text",
            ));
        }
        let ending = if statement.flag("newline") == Some(true) {
            "\\n"
        } else {
            ""
        };
        Ok(format!(
            "fprintf(2, {});",
            format(e, std::slice::from_ref(value), ending)?
        ))
    }

    fn return_statement(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        if let Some(value) = statement.node("value") {
            let value = e.expression(value)?;
            let result = e.state::<Output>().name.as_deref().unwrap_or(RESULT);
            let assignment = format!("{result} = {value};");
            e.line(&assignment);
        }
        Ok("return;".to_owned())
    }

    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let value = match statement.node("value") {
            Some(value) => e.expression(value)?,
            None => e.expression(&number(0.0))?,
        };
        Ok(format!("{name} = {value};"))
    }

    fn if_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("if {condition}"));
        let mut current = statement;
        indented(e, field(current, "then")?)?;
        while let Some(chained) = current.node("otherwise").filter(|node| node.is("If")) {
            current = chained;
            let condition = e.expression(field(current, "condition")?)?;
            e.line(&format!("elseif {condition}"));
            indented(e, field(current, "then")?)?;
        }
        if let Some(otherwise) = current.node("otherwise") {
            e.line("else");
            indented(e, otherwise)?;
        }
        e.line("end");
        Ok(())
    }

    fn while_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("while {condition}"));
        indented(e, field(statement, "body")?)?;
        e.line("end");
        Ok(())
    }

    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let variable = statement.str("variable").unwrap_or_default();
        let end = field(statement, "end")?;
        let start = field(statement, "start")?;
        let suffix = if let Some(step) = statement.node("step") {
            let last = stepped_bound(start, end, step, false)
                .ok_or_else(|| GrammarError::new(RANGE_ERROR))?;
            format!("{}:{last}", e.expression(step)?)
        } else {
            e.expression(&add(end.clone(), number(-1.0)))?
        };
        let start = e.expression(start)?;
        e.line(&format!("for {variable} = {start}:{suffix}"));
        indented(e, field(statement, "body")?)?;
        e.line("end");
        Ok(())
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        let body = field(item, "body")?;
        let mut returns = false;
        each_statement(body, &mut |statement| {
            returns |= statement.is("Return") && statement.node("value").is_some();
        });
        let list = item
            .nodes("parameters")
            .iter()
            .map(|parameter| parameter.str("name").unwrap_or_default())
            .collect::<Vec<_>>()
            .join(", ");
        let output = if returns {
            format!("{RESULT} = ")
        } else {
            String::new()
        };
        let name = item.str("name").unwrap_or_default();
        e.line(&format!("function {output}{name}({list})"));
        indented(e, body)?;
        e.line("end");
        Ok(())
    }

    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let comments = program.texts("comments");
        e.comments(program, "comments");
        if !comments.is_empty() {
            e.line("");
        }
        // A file whose first statement defines a function is a function file.
        e.line("1;");
        for line in program.texts("libraryImports") {
            e.line(&line);
        }
        let runtime_start = e.lines.len();
        let helpers = super::super::runtime_operations::definitions(e);
        let has_helpers = !helpers.is_empty();
        if has_helpers {
            e.line("");
            for line in helpers {
                e.line(&line);
            }
        }
        let functions = program.nodes("functions");
        for (index, item) in functions.iter().enumerate() {
            if (index == 0 && !has_helpers) || (index > 0 && spaced_after(&functions, index - 1)) {
                e.line("");
            }
            e.function_definition(item)?;
        }
        e.line("");
        e.comments(program, "mainComments");
        e.state::<Output>().name = program.str("fragmentResult").map(str::to_owned);
        e.body(field(program, "main")?)?;
        let routine = routine_lines(e);
        if !routine.is_empty() {
            for (offset, line) in std::iter::once(String::new()).chain(routine).enumerate() {
                e.lines.insert(runtime_start + offset, line);
            }
        }
        Ok(e.lines.render(e.syntax.id))
    }
}

fn indented(e: &mut Emitter, body: &Node) -> Result<()> {
    e.depth += 1;
    e.body(body)?;
    e.depth -= 1;
    Ok(())
}
