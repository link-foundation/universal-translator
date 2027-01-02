//! Rust's owned texts: the writer of the owned spellings rewrites the values
//! of the statements where ownership matters and leaves their layout to the
//! shared emitter, and the reader takes a borrow as the value it borrows.
use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Result, field};
use crate::formal::parser::{Parsed, Parser};
use crate::formal::rust_texts::{BuiltTexts, MAIN_SCOPE, built_texts};
use crate::meta::{Node, walk};
use std::fmt::Write;

pub(crate) struct Rust;

/// The library of the common library route, as its calls name it.
const COMMON_LIBRARY: &str = "common";

/// The built texts of the program being written, and the scope of the
/// statement being written.
#[derive(Default)]
struct Texts {
    built: BuiltTexts,
    scope: String,
}

fn is_built_variable(e: &mut Emitter, identifier: &str) -> bool {
    let texts = e.state::<Texts>();
    texts.built.is_variable(&texts.scope, identifier)
}

fn is_built(e: &mut Emitter, value: &Node) -> bool {
    let texts = e.state::<Texts>();
    texts.built.is_built(&texts.scope, value)
}

fn returns_built(e: &mut Emitter, function: &str) -> bool {
    e.state::<Texts>().built.returns(function)
}

fn call(callee: &str, values: Vec<Node>) -> Node {
    Node::new("Call")
        .with("callee", callee)
        .with("arguments", values)
}

/// How a statement takes the value it makes owned.
#[derive(Clone, Copy, PartialEq)]
enum Taking {
    /// The value stays in use, so a built variable is copied.
    Copy,
    /// The statement gives the value away.
    Given,
    /// The value is a parameter, which is borrowed.
    Parameter,
}

/// The value as an owned text. A built variable is copied unless the
/// statement gives it away; a borrowed value is converted.
fn owned(e: &mut Emitter, value: &Node, taking: Taking) -> Node {
    if value.is("Text") && value.str("value") == Some("") {
        return call("String::new", Vec::new());
    }
    if taking == Taking::Parameter || !is_built(e, value) {
        return call("String::from", vec![value.clone()]);
    }
    if value.is("Index") || (value.is("Name") && taking == Taking::Copy) {
        return call(".clone", vec![value.clone()]);
    }
    value.clone()
}

/// Storing text in a vector must leave the original binding usable.
pub(crate) fn array_text(e: &mut Emitter, value: &Node) -> Node {
    owned(e, value, Taking::Copy)
}

/// The value where a `&str` is expected.
pub(crate) fn borrowed(e: &mut Emitter, value: &Node) -> Node {
    if is_built(e, value) {
        Node::new("RustBorrow").with("operand", value.clone())
    } else {
        value.clone()
    }
}

fn mentions(tree: &Node, identifier: &str) -> bool {
    let mut found = false;
    walk(tree, |current| found |= current.is_name(identifier));
    found
}

/// The text a statement appends to the variable it assigns, as in
/// `result = result + text`.
fn appended<'a>(value: &'a Node, identifier: &str) -> Option<&'a Node> {
    let [first, appended] = value.nodes("parts")[..] else {
        return None;
    };
    (value.is("Interpolation")
        && first.is_name(identifier)
        && (appended.is("Text") || appended.str("type") == Some("text"))
        && !mentions(appended, identifier))
    .then_some(appended)
}

// A singleton needs the trailing comma to distinguish it from grouping.
fn projected_text(e: &mut Emitter, value: &Node) -> Result<String> {
    use crate::formal::rattle_contracts::{identifier, type_text};
    let mut path = if value.flag("absolute") == Some(true) {
        String::new()
    } else {
        type_text(field(value, "projection")?)?
    };
    for member in value.texts("members") {
        path.push_str("::");
        path.push_str(identifier(&member)?);
    }
    if value.get("arguments").is_some() {
        let args = value
            .nodes("arguments")
            .into_iter()
            .map(|item| e.expression(item))
            .collect::<Result<Vec<_>>>()?;
        path.push('(');
        path.push_str(&args.join(", "));
        path.push(')');
    }
    Ok(path)
}

fn binding_names(statement: &Node) -> Result<Vec<String>> {
    statement
        .nodes("bindings")
        .into_iter()
        .map(|item| {
            if item.is("RattlePattern") {
                return crate::formal::rattle_contracts::pattern_text(item);
            }
            let prefix = if item.flag("mutable") == Some(true) {
                "mut "
            } else {
                ""
            };
            let reference = if item.flag("byRef") == Some(true) {
                "&"
            } else {
                ""
            };
            Ok(format!(
                "{reference}{prefix}{}",
                item.str("name").unwrap_or_default()
            ))
        })
        .collect()
}

fn native_for(e: &mut Emitter, statement: &Node) -> Result<()> {
    let names = binding_names(statement)?;
    let prefix = if statement.flag("byRef") == Some(true) {
        "&"
    } else {
        ""
    };
    let pattern = if statement.flag("tuple") == Some(true) {
        tuple_text(&names)
    } else {
        names.first().cloned().unwrap_or_default()
    };
    let mut source = e.expression(field(statement, "source")?)?;
    if let Some(limit) = statement.node("limit") {
        source.push_str(if statement.flag("inclusive") == Some(true) {
            "..="
        } else {
            ".."
        });
        source.push_str(&e.expression(limit)?);
    }
    let label = statement
        .str("label")
        .map(|name| format!("'{name}: "))
        .unwrap_or_default();
    e.open_block(&format!("{label}for {prefix}{pattern} in {source}"));
    e.body(field(statement, "body")?)?;
    e.close_block();
    Ok(())
}

fn tuple_text(items: &[String]) -> String {
    let suffix = if items.len() == 1 { "," } else { "" };
    format!("({}{suffix})", items.join(", "))
}

pub(crate) fn byte_value(token: &crate::formal::lexer::Token) -> Node {
    use crate::formal::lexer::TokenType;
    let mut hex = String::new();
    for c in token.value.chars() {
        write!(hex, "{:02x}", u32::from(c)).unwrap();
    }
    Node::new("RattleBytes")
        .with("value", hex)
        .with_opt(
            "nulTerminated",
            (token.kind == TokenType::CString).then_some(true),
        )
        .with("single", token.quote == Some('\''))
}

// Hex pairs encode octets, including values outside ASCII and embedded NULs.
pub(crate) fn byte_literal(expr: &Node) -> Result<String> {
    let invalid = || crate::meta::GrammarError::new("Invalid Rattle byte literal");
    let single = expr.flag("single") == Some(true);
    let c_string = expr.flag("nulTerminated") == Some(true);
    let value = expr.str("value").ok_or_else(invalid)?;
    if !value.len().is_multiple_of(2)
        || (single && (value.len() != 2 || c_string))
        || !value.bytes().all(|b| b.is_ascii_hexdigit())
    {
        return Err(invalid());
    }
    let quote = if single { '\'' } else { '"' };
    let prefix = if c_string { 'c' } else { 'b' };
    let mut out = format!("{prefix}{quote}");
    for i in (0..value.len()).step_by(2) {
        let byte = u8::from_str_radix(&value[i..i + 2], 16).map_err(|_| invalid())?;
        if c_string && byte == 0 {
            return Err(invalid());
        }
        let c = char::from(byte);
        if c == quote || c == '\\' {
            out.push('\\');
            out.push(c);
        } else if (32..127).contains(&byte) {
            out.push(c);
        } else {
            write!(out, "\\x{byte:02x}").unwrap();
        }
    }
    out.push(quote);
    Ok(out)
}

fn borrowed_operand(p: &mut Parser) -> Parsed {
    let qualified = matches!(p.value(1), "mut" | "const");
    let raw = qualified && p.accept("raw");
    let pinned = qualified && !raw && p.accept("pin");
    let mutable = p.accept("mut");
    if (raw || pinned) && !mutable {
        p.expect("const")?;
    }
    Ok(Node::new("RustBorrow")
        .with("operand", p.unary()?)
        .with_opt("mutable", mutable.then_some(true))
        .with_opt("raw", raw.then_some(true))
        .with_opt("pinned", pinned.then_some(true)))
}

impl ParserDialect for Rust {
    /// `&text` and `&mut text` denote the value they borrow.
    fn primary(&self, p: &mut Parser) -> Parsed {
        use crate::formal::lexer::TokenType;
        if p.kind(0) == TokenType::MacroTree {
            return crate::formal::rattle_contracts::macro_invocation(&p.next()?.value);
        }
        if matches!(p.kind(0), TokenType::Bytes | TokenType::CString) {
            let token = p.next()?;
            return Ok(byte_value(&token));
        }
        if p.syntax.preserve_borrows && p.accept("(") {
            p.skip_newlines();
            if p.accept(")") {
                return Ok(Node::new("RattleUnitLiteral"));
            }
            let first = p.expression()?;
            p.skip_newlines();
            if p.accept(")") {
                return Ok(first);
            }
            p.expect(",")?;
            let mut elements = vec![first];
            elements.extend(p.element_list(")")?);
            return Ok(Node::new("RattleTuple").with("elements", elements));
        }
        if p.syntax.preserve_borrows && p.accept("*") {
            return Ok(Node::new("RattleDeref").with("operand", p.postfix()?));
        }
        if p.syntax.preserve_borrows && (p.is("<") || p.is("::")) {
            if p.is("::") || !p.is_at("[", 1) || !p.is_at("]", 3) || !p.is_at("(", 7) {
                return crate::formal::rattle_contracts::projected_value(p);
            }
            p.position += 1;
            p.expect("[")?;
            let ty = p.expect_name()?;
            p.expect("]")?;
            p.expect(">")?;
            p.expect("::")?;
            let method = p.expect_name()?;
            p.expect("(")?;
            return Ok(Node::new("RattleSliceCall")
                .with("elementType", ty)
                .with("method", method)
                .with("arguments", p.element_list(")")?));
        }
        if p.syntax.preserve_borrows && p.accept("&&") {
            return Ok(Node::new("RustBorrow").with("operand", borrowed_operand(p)?));
        }
        if p.accept("&") {
            if p.syntax.preserve_borrows {
                return borrowed_operand(p);
            }
            p.accept("mut");
            return p.primary();
        }
        p.base_primary()
    }
}

fn commented_text(e: &Emitter, comments: Vec<&Node>, value: String) -> String {
    let mut lines = Vec::new();
    for comment in comments {
        lines.extend(crate::formal::emitter::comment_lines(
            &e.syntax,
            e.id(),
            comment.str("text").unwrap_or_default(),
            comment.flag("block") == Some(true),
        ));
    }
    lines.push(value);
    lines.join("\n")
}

fn array_element(e: &mut Emitter, item: &Node) -> Result<String> {
    let value = e.expression(item)?;
    Ok(commented_text(e, item.nodes("leadingComments"), value))
}

// Borrowing preserves the storage and the type passed to the callee.
fn borrow_operand(e: &mut Emitter, value: &Node) -> Result<String> {
    // An inferred &mut Vec parameter needs the ordinary vector constructor.
    if e.syntax.id == "rust" && value.str("passing") == Some("mutable-reference") {
        return e.expression_in(value, 9.0);
    }
    // Growth normalization consumes growable. Fixed storage remains explicit.
    let vector = e.syntax.id == "rattle"
        && value.flag("rattleFixed") != Some(true)
        && !value.is("RattleRepeat");
    let prefix = if vector { "vec!" } else { "" };
    match value.kind.as_str() {
        "ArrayLiteral" => {
            let items = value
                .nodes("elements")
                .into_iter()
                .map(|item| array_element(e, item))
                .collect::<Result<Vec<_>>>()?;
            let closing = value.nodes("closingComments");
            let comma = if !items.is_empty() && !closing.is_empty() {
                ", "
            } else {
                ""
            };
            let end = commented_text(e, closing, "]".to_owned());
            Ok(format!("{prefix}[{}{comma}{end}", items.join(", ")))
        }
        "NewArray" | "RattleRepeat" => Ok(format!(
            "{prefix}[{}; {}]",
            array_element(e, field(value, "fill")?)?,
            e.expression(field(value, "length")?)?
        )),
        _ => e.expression_in(value, 9.0),
    }
}

fn slice_expression(e: &mut Emitter, slice: &Node) -> Result<String> {
    let inclusive = slice.flag("inclusive") == Some(true);
    if inclusive && slice.node("end").is_none() {
        return Err(crate::meta::GrammarError::new(
            "Inclusive Rattle slice needs an upper bound",
        ));
    }
    let mut bound = |key: &str| slice.node(key).map(|item| e.expression(item)).transpose();
    let start = bound("start")?.unwrap_or_default();
    let end = bound("end")?.unwrap_or_default();
    let op = if inclusive { "..=" } else { ".." };
    if slice.is("RattleRange") {
        return Ok(format!("{start}{op}{end}"));
    }
    let array = e.expression_in(field(slice, "array")?, 10.0)?;
    Ok(format!("{array}[{start}{op}{end}]"))
}

impl EmitterDialect for Rust {
    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        *e.state::<Texts>() = Texts {
            built: built_texts(program),
            scope: MAIN_SCOPE.to_owned(),
        };
        e.base_program(program)
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.state::<Texts>().scope = item.str("name").unwrap_or_default().to_owned();
        let written = e.base_function_definition(item);
        e.state::<Texts>().scope = MAIN_SCOPE.to_owned();
        written
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        if e.syntax.id == "rattle"
            && statement.is("Import")
            && let Some(item) = statement.str("text").filter(|s| s.starts_with("use "))
        {
            e.line(&format!("{item};"));
            return Ok(());
        }
        if statement.is("RattleLocalItem") {
            e.line(&crate::formal::rattle_contracts::write_local(field(
                statement, "item",
            )?)?);
            return Ok(());
        }
        if statement.is("RattleAttributed") {
            e.line(statement.str("attributes").unwrap_or_default());
            return e.statement(field(statement, "value")?);
        }
        if statement.is("RattleJump") {
            let text = jump_text(e, statement)?;
            e.line(&format!("{text};"));
            return Ok(());
        }
        if statement.is("While")
            && let Some(label) = statement.str("label")
        {
            let test = e.condition(field(statement, "condition")?)?;
            e.open_block(&format!("'{label}: while {test}"));
            e.body(field(statement, "body")?)?;
            e.close_block();
            return Ok(());
        }
        if statement.is("RattleFor") {
            return native_for(e, statement);
        }
        if statement.is("RattleTupleBinding") || statement.is("RattlePatternBinding") {
            let mut pattern = if statement.is("RattlePatternBinding") {
                crate::formal::rattle_contracts::pattern_text(field(statement, "pattern")?)?
            } else {
                tuple_text(&binding_names(statement)?)
            };
            if let Some(annotation) = statement.node("annotation") {
                pattern.push_str(": ");
                pattern.push_str(&crate::formal::rattle_contracts::type_text(annotation)?);
            }
            if let Some(value) = statement.node("value") {
                pattern.push_str(" = ");
                pattern.push_str(&e.expression(value)?);
                if let Some(otherwise) = statement.node("otherwise") {
                    pattern.push_str(" else ");
                    pattern.push_str(&closure_value(e, otherwise)?);
                }
            }
            e.line(&format!("let {pattern};"));
            return Ok(());
        }
        if statement.is("RattleProof") {
            let term = crate::formal::rattle_contracts::braced_term(
                statement.str("term").unwrap_or_default(),
            );
            e.line(&format!("prove! {term};"));
            return Ok(());
        }
        if statement.is("RattleDiscard") {
            let value = e.expression(field(statement, "value")?)?;
            e.line(&format!("let _ = {value};"));
            return Ok(());
        }
        if statement.is("RattleYield") {
            let expression = e.expression(field(statement, "expression")?)?;
            e.line(&expression);
            return Ok(());
        }
        if statement.is("RattlePatternStore") {
            let pattern =
                crate::formal::rattle_contracts::pattern_text(field(statement, "pattern")?)?;
            let value = e.expression(field(statement, "value")?)?;
            e.line(&format!("{pattern} = {value};"));
            return Ok(());
        }
        if statement.is("RattleStore") {
            let target = e.expression(field(statement, "target")?)?;
            let value = e.expression(field(statement, "value")?)?;
            let operator = statement.str("operator").unwrap_or("=");
            e.line(&format!("{target} {operator} {value};"));
            return Ok(());
        }
        e.base_statement(statement)
    }

    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if e.syntax.id == "rattle" && expression.is("NamedArgument") {
            return Ok(format!(
                "{} = {}",
                expression.str("name").unwrap_or_default(),
                e.expression(field(expression, "value")?)?
            ));
        }
        if expression.is("RattleAttributed") {
            return Ok(format!(
                "{} {}",
                expression.str("attributes").unwrap_or_default(),
                e.expression_in(field(expression, "value")?, parent)?
            ));
        }
        if e.syntax.id == "rattle" && expression.is("FunctionReference") {
            return Ok(expression.str("name").unwrap_or_default().to_owned());
        }
        if expression.is("Index") && expression.flag("rattleIndex") == Some(true) {
            let array = e.expression_in(field(expression, "array")?, 10.0)?;
            let index = e.expression(field(expression, "index")?)?;
            return Ok(format!("{array}[{index}]"));
        }
        if e.syntax.id == "rattle" && expression.is("Method") {
            let name = crate::formal::rattle_contracts::identifier(
                expression.str("name").unwrap_or_default(),
            )?;
            let receiver = e.expression_in(field(expression, "receiver")?, 10.0)?;
            return Ok(format!("{receiver}.{name}"));
        }
        if expression.is("RattleRepeat") {
            return borrow_operand(e, expression);
        }
        if expression.is("RattleRecord") {
            let record = record_text(e, expression)?;
            return Ok(if parent > 0.0 && !(9.0..10.0).contains(&parent) {
                format!("({record})")
            } else {
                record
            });
        }
        if expression.is("RattleLet") {
            let pattern =
                crate::formal::rattle_contracts::pattern_text(field(expression, "pattern")?)?;
            let value = e.expression_in(field(expression, "value")?, 3.0)?;
            return Ok(format!("let {pattern} = {value}"));
        }
        if expression.is("RattleMatches") {
            let value = e.expression(field(expression, "value")?)?;
            let pattern =
                crate::formal::rattle_contracts::pattern_text(field(expression, "pattern")?)?;
            let guard = match expression.node("guard") {
                Some(test) => format!(" if {}", e.expression(test)?),
                None => String::new(),
            };
            return Ok(format!("matches!({value}, {pattern}{guard})"));
        }
        if expression.is("RattleMatch") {
            let value = e.expression(field(expression, "value")?)?;
            let mut arms = Vec::new();
            let multiline = expression.nodes("arms").iter().any(|arm| arm.is("Comment"));
            let indent = e.unit.repeat(e.depth);
            let line = format!("\n{indent}{}", e.unit);
            for arm in expression.nodes("arms") {
                if arm.is("Comment") {
                    let lines = crate::formal::emitter::comment_lines(
                        &e.syntax,
                        e.id(),
                        arm.str("text").unwrap_or_default(),
                        arm.flag("block") == Some(true),
                    );
                    arms.push(format!(
                        "{}{}",
                        arm.str("trailing").unwrap_or(&line),
                        lines.join(&line)
                    ));
                    continue;
                }
                let pattern =
                    crate::formal::rattle_contracts::pattern_text(field(arm, "pattern")?)?;
                let guard = match arm.node("guard") {
                    Some(test) => format!(" if {}", e.expression(test)?),
                    None => String::new(),
                };
                let operand = field(arm, "body")?;
                let body = if operand.is("RattleJump") {
                    jump_text(e, operand)?
                } else {
                    closure_value(e, operand)?
                };
                let prefix = arm
                    .str("attributes")
                    .map(|attrs| format!("{attrs} "))
                    .unwrap_or_default();
                let content = format!("{prefix}{pattern}{guard} => {body}");
                arms.push(if multiline {
                    format!("{line}{content},")
                } else {
                    content
                });
            }
            let value = if multiline {
                format!("match {value} {{{}\n{indent}}}", arms.concat())
            } else {
                format!("match {value} {{ {} }}", arms.join(", "))
            };
            return Ok(if parent > 0.0 {
                format!("({value})")
            } else {
                value
            });
        }
        if expression.is("RattleBlock") {
            let mut qualifier = expression
                .str("label")
                .map_or_else(String::new, |label| format!("'{label}: "));
            for word in ["loop", "unsafe", "const", "async", "move"] {
                if expression.flag(word) == Some(true) {
                    qualifier.push_str(word);
                    qualifier.push(' ');
                }
            }
            let conditions = expression.nodes("conditions");
            if !conditions.is_empty() {
                qualifier.pop();
                crate::formal::rattle_contracts::write_conditions(&conditions, " ", &mut qualifier);
                qualifier.push(' ');
            }
            let body = closure_value(e, field(expression, "body")?)?;
            let block = if expression.flag("do") == Some(true) {
                let finalizer = closure_value(e, field(expression, "finalizer")?)?;
                format!("do {body} finally {finalizer}")
            } else {
                format!("{qualifier}{body}")
            };
            // A block at the start of a statement can end it before an operator.
            return Ok(if parent > 0.0 && !(9.0..10.0).contains(&parent) {
                format!("({block})")
            } else {
                block
            });
        }
        if expression.is("RattleJump") {
            let value = jump_text(e, expression)?;
            return Ok(if parent > 0.0 {
                format!("({value})")
            } else {
                value
            });
        }
        if expression.is("RattleIfValue") {
            let test = e.expression(field(expression, "test")?)?;
            let then = closure_value(e, field(expression, "then")?)?;
            let mut value = format!("if {test} {then}");
            if let Some(other) = expression.node("otherwise") {
                value.push_str(" else ");
                value.push_str(&closure_value(e, other)?);
            }
            return Ok(if parent > 0.0 {
                format!("({value})")
            } else {
                value
            });
        }
        if expression.is("RattleClosure") {
            return write_closure(e, expression, parent);
        }
        if e.syntax.id == "rattle"
            && (expression.is("ArrayLiteral") || expression.is("NewArray"))
            && (expression.flag("rattleFixed") == Some(true)
                || !expression.nodes("closingComments").is_empty()
                || expression
                    .nodes("elements")
                    .iter()
                    .any(|item| !item.nodes("leadingComments").is_empty())
                || expression
                    .node("fill")
                    .is_some_and(|item| !item.nodes("leadingComments").is_empty()))
        {
            return borrow_operand(e, expression);
        }
        if expression.is("Number")
            && (expression.str("rattleSuffix").is_some()
                || expression.str("rattleDecimal").is_some())
        {
            let width = expression.str("rattleSuffix").unwrap_or_default();
            let literal = |value: String| {
                if parent >= 9.0 && value.starts_with('-') {
                    format!("({value}{width})")
                } else {
                    format!("{value}{width}")
                }
            };
            if expression.str("type") == Some("real") {
                if matches!(width, "" | "f32" | "f64")
                    && let Some(value) = expression.number("value").filter(|v| v.is_finite())
                {
                    if let Some(decimal) = expression.str("rattleDecimal")
                        && decimal.starts_with(|ch: char| ch.is_ascii_digit())
                        && decimal.contains(['.', 'e', 'E'])
                        && decimal.parse::<f64>() == Ok(value.abs())
                    {
                        let sign = if value.is_sign_negative() { "-" } else { "" };
                        return Ok(literal(format!("{sign}{decimal}")));
                    }
                    return Ok(literal(crate::formal::numbers::real_text(value)));
                }
                return Err(crate::meta::GrammarError::new(
                    "Invalid Rattle real literal",
                ));
            }
            let value = expression
                .str("value")
                .map(str::to_owned)
                .or_else(|| expression.number("value").map(|n| n.to_string()))
                .unwrap_or_default();
            let digits = value.strip_prefix('-').unwrap_or(&value);
            if crate::formal::rattle_contracts::cast_type(width) != Some("integer")
                || digits.is_empty()
                || !digits.bytes().all(|c| c.is_ascii_digit())
            {
                return Err(crate::meta::GrammarError::new(
                    "Invalid Rattle integer literal",
                ));
            }
            return Ok(literal(value));
        }
        if expression.is("RattleTuple") {
            let items = expression
                .nodes("elements")
                .into_iter()
                .map(|item| e.expression(item))
                .collect::<Result<Vec<_>>>()?;
            return Ok(tuple_text(&items));
        }
        if expression.is("RattleUpdate") {
            let update = closure_value(e, expression)?;
            return Ok(if parent > 0.0 {
                format!("({update})")
            } else {
                update
            });
        }
        if expression.is("RattleInvocation") && expression.get("tokens").is_some() {
            return crate::formal::rattle_contracts::macro_text(expression);
        }
        if expression.is("RattleBytes") {
            return byte_literal(expression);
        }
        if expression.is("RattleUnitLiteral") {
            return Ok("()".to_owned());
        }
        if expression.is("RattleProjection") {
            let name = expression.str("name").unwrap_or_default();
            if !crate::formal::rattle_contracts::tuple_index(name) {
                crate::formal::rattle_contracts::identifier(name)?;
            }
            let object = field(expression, "object")?;
            let value = e.expression_in(object, 10.0)?;
            return Ok(format!("{value}.{name}"));
        }
        if expression.is("RattleDeref") {
            let operand = e.expression_in(field(expression, "operand")?, 9.0)?;
            return Ok(if parent >= 10.0 {
                format!("(*{operand})")
            } else {
                format!("*{operand}")
            });
        }
        if expression.is("RattleGenericCall") {
            let target = field(expression, "target")?;
            let name = target.str("name").unwrap_or_default();
            let base = if target.is("Method") && !name.is_empty() {
                format!(
                    "{}.{name}",
                    e.expression_in(field(target, "receiver")?, 10.0)?
                )
            } else if target.is("Name") || target.is("FunctionReference") {
                name.to_owned()
            } else if target.get("arguments").is_none()
                && (target.is("RattleQualifiedValue")
                    || (target.is("RattleGenericCall") && !target.texts("members").is_empty()))
            {
                e.expression(target)?
            } else {
                return Err(crate::meta::GrammarError::new(
                    "Invalid Rattle generic call",
                ));
            };
            let types = expression
                .nodes("typeArguments")
                .into_iter()
                .map(crate::formal::rattle_contracts::type_text)
                .collect::<Result<Vec<_>>>()?;
            if expression.get("typeArguments").is_none() || base.is_empty() {
                return Err(crate::meta::GrammarError::new(
                    "Invalid Rattle generic call",
                ));
            }
            let mut path = format!("{base}::<{}>", types.join(", "));
            for member in expression.texts("members") {
                path.push_str("::");
                path.push_str(crate::formal::rattle_contracts::identifier(&member)?);
            }
            if expression.get("arguments").is_none() {
                return Ok(path);
            }
            let args = expression
                .nodes("arguments")
                .into_iter()
                .map(|arg| e.expression(arg))
                .collect::<Result<Vec<_>>>()?;
            return Ok(format!("{path}({})", args.join(", ")));
        }
        if expression.is("RattleQualifiedValue") {
            return projected_text(e, expression);
        }
        if expression.is("RattleSliceCall") || expression.is("RattleMethodCall") {
            use crate::formal::rattle_contracts::identifier;
            let method = identifier(expression.str("method").unwrap_or_default())?;
            let args = expression
                .nodes("arguments")
                .into_iter()
                .map(|item| e.expression(item))
                .collect::<Result<Vec<_>>>()?;
            if expression.is("RattleMethodCall") {
                let receiver = e.expression_in(field(expression, "receiver")?, 10.0)?;
                return Ok(format!("{receiver}.{method}({})", args.join(", ")));
            }
            let ty = identifier(expression.str("elementType").unwrap_or_default())?;
            return Ok(format!("<[{ty}]>::{method}({})", args.join(", ")));
        }
        if expression.is("RattleTry") {
            return Ok(format!(
                "{}?",
                e.expression_in(field(expression, "operand")?, 10.0)?
            ));
        }
        if expression.is("RattleRange") {
            let bounds = slice_expression(e, expression)?;
            return Ok(if parent > 0.0 {
                format!("({bounds})")
            } else {
                bounds
            });
        }
        if expression.is("RattleSlice") {
            return slice_expression(e, expression);
        }
        if expression.is("RattleFunctionCast")
            || expression.is("RattleArrayCast")
            || expression.is("RattleNamedCast")
            || expression.is("RattlePointerCast")
        {
            let annotation = field(expression, "annotation")?;
            if expression.is("RattleArrayCast") {
                if !annotation.is("RattleArrayType") {
                    return Err(crate::meta::GrammarError::new("Invalid Rattle array cast"));
                }
            } else if expression.is("RattleNamedCast") {
                if !annotation.is("RattleNamedType") {
                    return Err(crate::meta::GrammarError::new("Invalid Rattle named cast"));
                }
            } else if expression.is("RattlePointerCast") {
                let valid = annotation.is("RattlePointerType")
                    || annotation.is("RattleReferenceType")
                    || (annotation.is("RattleNamedType")
                        && !annotation.nodes("arguments").is_empty());
                if !valid {
                    return Err(crate::meta::GrammarError::new(
                        "Invalid Rattle pointer cast",
                    ));
                }
            } else if !annotation.is("RattleCallableType") || annotation.str("name") != Some("fn") {
                return Err(crate::meta::GrammarError::new(
                    "Invalid Rattle function pointer cast",
                ));
            }
            let ty = crate::formal::rattle_contracts::type_text(annotation)?;
            let operand = e.expression_in(field(expression, "operand")?, 9.0)?;
            return Ok(format!("({operand} as {ty})"));
        }
        if expression.is("RattleInferredCast") {
            let operand = e.expression_in(field(expression, "operand")?, 9.0)?;
            return Ok(format!("({operand} as _)"));
        }
        if expression.is("RattleNumericCast") {
            let ty = expression.str("castType").unwrap_or_default();
            if crate::formal::rattle_contracts::cast_type(ty).is_none() {
                return Err(crate::meta::GrammarError::new(
                    "Invalid Rattle numeric cast",
                ));
            }
            let operand = e.expression_in(field(expression, "operand")?, 9.0)?;
            return Ok(format!("({operand} as {ty})"));
        }
        if expression.is("RustBorrow") {
            let operand = borrow_operand(e, field(expression, "operand")?)?;
            let qualifier = match (
                expression.flag("pinned") == Some(true),
                expression.flag("raw") == Some(true),
                expression.flag("mutable") == Some(true),
            ) {
                (true, _, true) => "pin mut ",
                (true, _, false) => "pin const ",
                (_, true, true) => "raw mut ",
                (_, true, false) => "raw const ",
                (_, _, true) => "mut ",
                (_, _, false) => "",
            };
            return Ok(if parent >= 10.0 {
                format!("(&{qualifier}{operand})")
            } else {
                format!("&{qualifier}{operand}")
            });
        }
        // A text parameter is a `&str`, so a built text is passed as `&text`:
        // to a function of the program, and to an operation of the common
        // library, which writes the text it is given.
        let library = expression.is("Call") && expression.str("library") == Some(COMMON_LIBRARY);
        let parameters = Some(expression)
            .filter(|expression| expression.is("Call") && !library)
            .and_then(|expression| expression.str("callee"))
            .and_then(|callee| e.state::<Texts>().built.text_parameters(callee))
            .map(<[bool]>::to_vec);
        if !library && parameters.is_none() {
            return e.base_expression_in(expression, parent);
        }
        let parameters = parameters.unwrap_or_default();
        let arguments: Vec<Node> = expression
            .nodes("arguments")
            .into_iter()
            .enumerate()
            .map(|(index, value)| {
                if library || parameters.get(index) == Some(&true) {
                    borrowed(e, value)
                } else if value.str("passing") == Some("mutable-reference") {
                    Node::new("RustBorrow")
                        .with("operand", value.clone())
                        .with("mutable", true)
                } else if value.str("passing") == Some("reborrow") {
                    value.clone()
                } else if value.is("Name")
                    && matches!(
                        value.str("type"),
                        Some("array" | "array<real>" | "array<text>")
                    )
                {
                    // A Vec parameter takes ownership. Keep the caller's vector.
                    call(".clone", vec![value.clone()])
                } else {
                    value.clone()
                }
            })
            .collect();
        e.base_expression_in(&expression.clone().with("arguments", arguments), parent)
    }

    /// `-> String` for a function that returns a built text.
    fn signature(&self, e: &mut Emitter, item: &Node) -> String {
        if item.str("returnType") == Some("text")
            && returns_built(e, item.str("name").unwrap_or_default())
        {
            return e.base_signature(&item.clone().with("returnType", "source:String"));
        }
        e.base_signature(item)
    }

    /// `let mut text = text;` copies a parameter, which is borrowed, into a
    /// variable of the same name.
    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let identifier = statement.str("name").unwrap_or_default();
        let Some(value) = statement
            .node("value")
            .filter(|_| is_built_variable(e, identifier))
        else {
            return e.base_declaration(statement);
        };
        let taking = if value.is_name(identifier) {
            Taking::Parameter
        } else {
            Taking::Copy
        };
        let value = owned(e, value, taking);
        e.base_declaration(&statement.clone().with("value", value))
    }

    /// `result = result + text` appends to the owned text it already is.
    fn assignment(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let identifier = statement.str("name").unwrap_or_default();
        // Native Rattle blocks retain the literal operator and unlowered RHS.
        if e.syntax.preserve_borrows {
            let op = statement.str("operator").unwrap_or("=");
            if !crate::formal::rattle_contracts::closure_write(op) {
                return Err(crate::meta::GrammarError::new("Unknown native assignment"));
            }
            let value = e.expression(field(statement, "value")?)?;
            return Ok(format!(
                "{} {op} {value}{}",
                e.variable(identifier),
                e.terminator()
            ));
        }
        if !is_built_variable(e, identifier) {
            return e.base_assignment(statement);
        }
        let value = field(statement, "value")?;
        if let Some(appended) = appended(value, identifier) {
            let part = borrowed(e, appended);
            let part = e.expression(&part)?;
            return Ok(format!(
                "{}.push_str({part}){}",
                e.variable(identifier),
                e.terminator()
            ));
        }
        let value = owned(e, value, Taking::Copy);
        e.base_assignment(&statement.clone().with("value", value))
    }

    fn return_statement(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        if e.syntax.preserve_borrows && statement.flag("rattleImplicit") == Some(true) {
            return e.expression(field(statement, "value")?);
        }
        if let Some(value) = statement
            .node("value")
            .filter(|v| v.str("passing") == Some("clone"))
        {
            return e.base_return_statement(
                &statement
                    .clone()
                    .with("value", call(".clone", vec![value.clone()])),
            );
        }
        let scope = e.state::<Texts>().scope.clone();
        let Some(value) = statement.node("value").filter(|_| returns_built(e, &scope)) else {
            return e.base_return_statement(statement);
        };
        let value = owned(e, value, Taking::Given);
        e.base_return_statement(&statement.clone().with("value", value))
    }
}

fn record_text(e: &mut Emitter, expression: &Node) -> Result<String> {
    use crate::formal::rattle_contracts::identifier;
    let path = if let Some(generic) = expression.node("genericPath") {
        if !generic.is("RattleGenericCall") || generic.get("arguments").is_some() {
            return Err(crate::meta::GrammarError::new(
                "Invalid Rattle record constructor",
            ));
        }
        e.expression(generic)?
    } else {
        let name = expression.str("name").unwrap_or_default();
        for segment in name.split("::") {
            identifier(segment)?;
        }
        name.to_owned()
    };
    let mut fields = Vec::new();
    for item in expression.nodes("fields") {
        let name = item.str("name").unwrap_or_default();
        if item.flag("shorthand") == Some(true)
            || !crate::formal::rattle_contracts::tuple_index(name)
        {
            identifier(name)?;
        }
        let value = field(item, "value")?;
        let text = if item.flag("shorthand") == Some(true) && value.is_name(name) {
            name.to_owned()
        } else {
            format!("{name}: {}", e.expression(value)?)
        };
        fields.push(commented_text(e, item.nodes("leadingComments"), text));
    }
    if let Some(base) = expression.node("base") {
        let text = format!("..{}", e.expression(base)?);
        fields.push(commented_text(e, expression.nodes("baseComments"), text));
    }
    let closing = commented_text(e, expression.nodes("closingComments"), "}".to_owned());
    Ok(format!("{path} {{ {} {closing}", fields.join(", ")))
}

fn jump_text(e: &mut Emitter, jump: &Node) -> Result<String> {
    let mut text = jump.str("action").unwrap_or_default().to_owned();
    if let Some(label) = jump.str("label") {
        text.push_str(" '");
        text.push_str(label);
    }
    if let Some(value) = jump.node("value") {
        text.push(' ');
        text.push_str(&e.expression(value)?);
    }
    Ok(text)
}

fn closure_value(e: &mut Emitter, body: &Node) -> Result<String> {
    if body.is("Block") {
        let lines = std::mem::take(&mut e.lines);
        let depth = e.depth;
        e.depth += 1;
        let result = e.body(body);
        let nested = std::mem::replace(&mut e.lines, lines);
        e.depth = depth;
        result?;
        let mut text = String::from("{\n");
        for line in nested.iter() {
            text.push_str(line);
            text.push('\n');
        }
        text.push_str(&e.unit.repeat(depth));
        text.push('}');
        return Ok(text);
    }
    if body.is("RattleUpdate") {
        let op = body.str("operator").unwrap_or_default();
        if !crate::formal::rattle_contracts::closure_write(op) {
            return Err(crate::meta::GrammarError::new("Unknown closure assignment"));
        }
        let target = e.expression(field(body, "target")?)?;
        let value = e.expression(field(body, "value")?)?;
        return Ok(format!("{target} {op} {value}"));
    }
    e.expression(body)
}

fn write_closure(e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
    let mut text = crate::formal::rattle_contracts::closure_signature(expression)?;
    if expression.flag("async") == Some(true) {
        text.insert_str(0, "async ");
    }
    crate::formal::rattle_contracts::write_conditions(
        &expression.nodes("conditions"),
        " ",
        &mut text,
    );
    text.push(' ');
    text.push_str(&closure_value(e, field(expression, "body")?)?);
    Ok(if parent > 0.0 {
        format!("({text})")
    } else {
        text
    })
}
