//! Ada (GNAT): a main procedure whose declarative part holds the
//! subprograms and variables, and whose statements follow begin.

use super::shared::{comment_node, declared_variables, read_callback_type};
use super::{EmitterDialect, ParserDialect};
use crate::formal::ada_vectors::{VECTORS, instance, read_vectors};
use crate::formal::arrays::offset;
use crate::formal::emitter::{Emitter, Result, field, spaced_after};
use crate::formal::lexer::{Token, TokenType};
use crate::formal::numbers::is_real;
use crate::formal::parser::{Parsed, Parser};
use crate::formal::real_printing::{printed, routine_lines};
use crate::formal::stepped_range::{DESCENDING_RANGE_ERROR, literal_range_bound};
use crate::formal::text_building::ADA_CONTROLS;
use crate::meta::{GrammarError, Node, add, block, later_calls, number, text, walk};

pub(crate) struct Ada;

#[derive(Default)]
struct AdaImports {
    inputs: std::collections::HashSet<String>,
    gnat_io: bool,
    local_pool: bool,
    common_library: bool,
    vectors: std::collections::HashMap<String, &'static str>,
}

// Unwrap calls only after recognizing the complete expression function.
fn read_input_function(p: &mut Parser) -> bool {
    let name = p.value(1).to_ascii_lowercase();
    let Some((prefix, suffix)) = name.rsplit_once('_') else {
        return false;
    };
    if !prefix
        .strip_prefix("ut_input")
        .is_some_and(|digits| digits.bytes().all(|b| b.is_ascii_digit()))
    {
        return false;
    }
    let kind = match suffix {
        "boolean" => "Boolean",
        "integer" => "Long_Long_Integer",
        _ => return false,
    };
    let tokens = [
        "function", &name, "(", "Item", ":", kind, ")", "return", kind, "is", "(", "Item", ")", ";",
    ];
    if !tokens
        .iter()
        .enumerate()
        .all(|(index, word)| p.is_at(word, index))
    {
        return false;
    }
    p.position += tokens.len();
    p.state::<AdaImports>().inputs.insert(name);
    true
}

fn accept_gnat_output(p: &mut Parser) -> Option<(&'static str, bool)> {
    if !p.state::<AdaImports>().gnat_io {
        return None;
    }
    let word = if p.is_at("put", 4) {
        "put"
    } else if p.is_at("put_line", 4) {
        "put_line"
    } else {
        return None;
    };
    let (stream, kind) = if p.is_at("standard_output", 10) {
        ("standard_output", "Print")
    } else if p.is_at("standard_error", 10) {
        ("standard_error", "PrintError")
    } else {
        return None;
    };
    let prefix = [
        "gnat", ".", "io", ".", word, "(", "gnat", ".", "io", ".", stream, ",",
    ];
    if prefix
        .iter()
        .enumerate()
        .all(|(index, token)| p.is_at(token, index))
    {
        p.position += prefix.len();
        Some((kind, word == "put_line"))
    } else {
        None
    }
}

/// The output procedures of Ada.Text_IO and of an Integer_IO instance.
fn is_output(word: &str) -> bool {
    ["put", "put_line", "new_line"]
        .iter()
        .any(|output| output.eq_ignore_ascii_case(word))
}

// ---- reading ----

impl ParserDialect for Ada {
    /// "and then" and "or else" are single operators.
    fn tokens(&self, tokens: Vec<Token>) -> Vec<Token> {
        let mut merged: Vec<Token> = Vec::with_capacity(tokens.len());
        for token in tokens {
            let word = token.value.to_ascii_lowercase();
            if let Some(previous) = merged.last_mut() {
                let before = previous.value.to_ascii_lowercase();
                if token.kind == TokenType::Name
                    && ((before == "and" && word == "then") || (before == "or" && word == "else"))
                {
                    previous.value = format!("{before} {word}");
                    continue;
                }
            }
            merged.push(token);
        }
        merged
    }

    fn program(&self, p: &mut Parser) -> Parsed {
        let mut items = Vec::new();
        p.gather_comments(&mut items);
        while p.is("with") || p.is("use") {
            if p.accept("with") {
                loop {
                    let mut unit = p.expect_name()?;
                    while p.accept(".") {
                        unit.push('.');
                        unit.push_str(&p.expect_name()?);
                    }
                    p.state::<AdaImports>().common_library |=
                        unit.eq_ignore_ascii_case("common_library");
                    p.state::<AdaImports>().gnat_io |= unit.eq_ignore_ascii_case("gnat.io");
                    p.state::<AdaImports>().local_pool |=
                        unit.eq_ignore_ascii_case("system.pool_local");
                    items.push(
                        Node::new("Import")
                            .with("text", format!("with {}", unit.to_ascii_lowercase())),
                    );
                    if !p.accept(",") {
                        break;
                    }
                }
                p.expect(";")?;
            } else {
                skip_declaration(p)?;
            }
            p.gather_comments(&mut items);
        }
        p.expect("procedure")?;
        p.expect_name()?;
        p.expect("is")?;
        while !p.accept("begin") {
            p.gather_comments(&mut items);
            p.skip_lines();
            if p.is("package")
                && let Some((kind, owner, item, array)) =
                    VECTORS.into_iter().find(|row| p.is_at(row.1, 1))
            {
                if !p.state::<AdaImports>().common_library {
                    return Err(GrammarError::new("Missing Common_Library"));
                }
                for token in [
                    "package",
                    owner,
                    "is",
                    "new",
                    "Common_Library",
                    ".",
                    "Growing_Arrays",
                    "(",
                    item,
                    ",",
                    array,
                    ")",
                    ";",
                ] {
                    p.expect(token)?;
                }
                p.state::<AdaImports>()
                    .vectors
                    .insert(owner.to_ascii_lowercase(), kind);
            } else if p.is("function") || p.is("procedure") {
                if read_input_function(p) {
                    continue;
                }
                if let Some(routine) = routine(p)? {
                    items.push(routine);
                }
            } else if !p.is("begin") {
                object_declaration(p, &mut items)?;
            }
        }
        items.extend(statements(p, &|p| p.is("end"))?);
        p.expect("end")?;
        p.skip_line();
        p.skip_lines();
        Ok(Node::new("SourceProgram")
            .with("language", p.syntax.id)
            .with("items", items))
    }

    /// Statements: if, while, for, return, null, assignments, calls and
    /// output.
    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.accept("if") {
            return ada_if(p);
        }
        if p.accept("while") {
            let condition = p.expression()?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", loop_body(p)?));
        }
        if p.accept("for") {
            return ada_for(p);
        }
        if p.accept("exit") {
            let transfer = Node::new("LoopControl").with("action", "break");
            let result = if p.accept("when") {
                Node::new("If")
                    .with("condition", p.expression()?)
                    .with("then", block(vec![transfer]))
            } else {
                transfer
            };
            p.expect(";")?;
            return Ok(result);
        }
        if p.accept("return") {
            let value = if p.is(";") {
                None
            } else {
                Some(p.expression()?)
            };
            return Ok(Node::new("Return").with_opt("value", value));
        }
        if let Some((kind, newline)) = accept_gnat_output(p) {
            let value = p.expression()?;
            p.expect(")")?;
            p.expect(";")?;
            if kind == "PrintError" && !value.is("Text") {
                return Err(GrammarError::syntax(
                    "Ada standard error requires literal text",
                    p.current().line,
                ));
            }
            return Ok(Node::new(kind)
                .with("value", value)
                .with("newline", newline));
        }
        if is_output(&p.current().value) {
            return output(p);
        }
        if p.accept("declare") {
            return declare_block(p);
        }
        if let Some(close) = p.is_element_assignment() {
            return p.element_assignment(close);
        }
        if p.kind(0) == TokenType::Name && p.is_at(":=", 1) {
            let name = p.next()?.value;
            p.position += 1;
            return Ok(Node::new("Assignment")
                .with("name", name)
                .with("operator", "=")
                .with("value", p.expression()?));
        }
        let expression = Parser::called(p.expression()?);
        Ok(Node::new("Evaluate").with("expression", expression))
    }

    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.is_at("(", 1) {
            let name = p.value(0).to_ascii_lowercase();
            if p.state::<AdaImports>().inputs.contains(&name) {
                p.position += 2;
                let value = p.expression()?;
                p.expect(")")?;
                return Ok(value);
            }
        }
        if p.kind(0) == TokenType::Name && p.is_at(".", 1) && p.is_at("all", 2) {
            let callee = p.expect_name()?;
            p.position += 2;
            return Ok(Node::new("Call")
                .with("callee", callee)
                .with("arguments", Vec::<Node>::new()));
        }
        // A bare empty aggregate of an unconstrained array would use the
        // predecessor of the index type's minimum as its upper bound.
        if p.is("[")
            && p.kind(1) == TokenType::Number
            && p.value(1) == "0"
            && p.is_at("..", 2)
            && p.is_at("-", 3)
            && p.kind(4) == TokenType::Number
            && p.value(4) == "1"
            && ["=>", "<", ">", "]"]
                .iter()
                .enumerate()
                .all(|(index, token)| p.is_at(token, index + 5))
        {
            p.position += 9;
            return Ok(Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()));
        }
        let value = p.base_primary()?;
        if value.is("Name") && p.is("'") && p.is_at("access", 1) {
            p.position += 2;
            return Ok(
                Node::new("FunctionReference").with("name", value.str("name").unwrap_or_default())
            );
        }
        if value.is("Name")
            && value
                .str("name")
                .and_then(|name| ada_type(p, name))
                .is_some_and(is_array_type)
            && p.is("'")
            && p.is_at("[", 1)
        {
            p.position += 2;
            let mut elements = Vec::new();
            loop {
                let index = p.next()?;
                if index.kind != TokenType::Number || index.value != elements.len().to_string() {
                    return Err(GrammarError::syntax(
                        "Ada array literal indices must start at zero and be consecutive",
                        index.line,
                    ));
                }
                p.expect("=>")?;
                elements.push(p.expression()?);
                if !p.accept(",") {
                    break;
                }
            }
            p.expect("]")?;
            return Ok(Node::new("ArrayLiteral").with("elements", elements));
        }
        if value.is("Name")
            && value
                .str("name")
                .is_some_and(|name| name.eq_ignore_ascii_case("long_long_integer"))
            && p.is("'")
            && p.is_at("(", 1)
        {
            p.position += 2;
            let operand = p.expression()?;
            p.expect(")")?;
            return Ok(operand);
        }
        if value.is("Name")
            && value.str("name").is_some_and(|name| {
                name.eq_ignore_ascii_case("long_long_integer")
                    || name.eq_ignore_ascii_case("boolean")
            })
            && p.is("'")
            && p.is_at("image", 1)
        {
            p.position += 2;
            p.expect("(")?;
            let operand = p.expression()?;
            p.expect(")")?;
            return Ok(Node::new("AdaTextImage").with("value", operand));
        }
        Ok(value)
    }

    /// Both names and function results can be array attribute prefixes.
    fn postfix(&self, p: &mut Parser) -> Parsed {
        let value = p.base_postfix()?;
        if p.is("'") && p.is_at("length", 1) {
            p.position += 2;
            return Ok(if value.is("Name") {
                Node::new("Length").with("array", value)
            } else {
                Node::new("AdaArrayLength").with("value", value)
            });
        }
        Ok(value)
    }
}

/// declare Name : Integer_Array (0 .. Last) := ...; begin ... end; holds
/// arrays and the statements after them, which the meta program lists in
/// the same block.
fn declare_block(p: &mut Parser) -> Parsed {
    let mut found = Vec::new();
    p.skip_lines();
    while !p.accept("begin") {
        let variable = p.expect_name()?;
        p.expect(":")?;
        if p.is("system") {
            found.push(pool_array(p, &variable)?);
            p.expect(";")?;
            p.skip_lines();
            continue;
        }
        p.accept("constant");
        let array_type = p.expect_name()?;
        if let Some(kind) = p
            .state::<AdaImports>()
            .vectors
            .get(&array_type.to_ascii_lowercase())
            .copied()
        {
            for token in [".", "Vector", ":=", &array_type, ".", "Create", "("] {
                p.expect(token)?;
            }
            let value = p.expression()?;
            p.expect(")")?;
            p.expect(";")?;
            p.skip_lines();
            found.push(
                Node::new("Declaration")
                    .with("name", variable)
                    .with("type", kind)
                    .with("value", value)
                    .with("growing", true),
            );
            continue;
        }
        let length = p.is("(").then(|| array_constraint(p)).transpose()?;
        p.expect(":=")?;
        let value = match length {
            Some(length) => aggregate(p, length)?,
            None => p.expression()?,
        };
        found.push(
            Node::new("Declaration")
                .with("name", variable)
                .with("type", ada_type(p, &array_type).unwrap_or("array"))
                .with("value", value),
        );
        p.expect(";")?;
        p.skip_lines();
    }
    found.extend(statements(p, &|p| p.is("end"))?);
    p.expect("end")?;
    Ok(Node::new("Sequence").with("statements", read_vectors(found)))
}

// The local pool must own the exact access type used in the renaming.
// Do not infer native array semantics from an arbitrary pointer alias.
fn pool_array(p: &mut Parser, pool: &str) -> Parsed {
    if !p.state::<AdaImports>().local_pool {
        return Err(GrammarError::new("Missing System.Pool_Local"));
    }
    for token in [
        "system",
        ".",
        "pool_local",
        ".",
        "unbounded_reclaim_pool",
        ";",
    ] {
        p.expect(token)?;
    }
    p.skip_lines();
    p.expect("type")?;
    let pointer = p.expect_name()?;
    p.expect("is")?;
    p.expect("access")?;
    let array = p.expect_name()?;
    let kind = ada_type(p, &array)
        .filter(|kind| is_array_type(kind))
        .ok_or_else(|| GrammarError::new("Expected an Ada array type"))?;
    p.expect(";")?;
    p.skip_lines();
    for token in ["for", &pointer, "'", "storage_pool", "use", pool, ";"] {
        p.expect(token)?;
    }
    p.skip_lines();
    let name = p.expect_name()?;
    for token in [
        ":", &array, "renames", &pointer, "'", "(", "new", &array, "'", "[",
    ] {
        p.expect(token)?;
    }
    let length = array_length(p)?;
    p.expect("=>")?;
    let fill = p.expression()?;
    for token in ["]", ")", ".", "all"] {
        p.expect(token)?;
    }
    Ok(Node::new("Declaration")
        .with("name", name)
        .with("type", kind)
        .with(
            "value",
            Node::new("NewArray")
                .with("length", length)
                .with("fill", fill),
        ))
}

/// [others => V] is the array of n values V; [A, B] and [0 => A] list the
/// values. Ada 2022 writes array aggregates in square brackets; the older
/// parentheses are read too.
fn aggregate(p: &mut Parser, length: Node) -> Parsed {
    let close = if p.accept("[") {
        "]"
    } else {
        p.expect("(")?;
        ")"
    };
    if p.accept("others") {
        p.expect("=>")?;
        let fill = p.expression()?;
        p.expect(close)?;
        return Ok(
            if length.is("Number") && length.number("value") == Some(0.0) {
                Node::new("ArrayLiteral").with("elements", Vec::<Node>::new())
            } else {
                Node::new("NewArray")
                    .with("length", length)
                    .with("fill", fill)
            },
        );
    }
    if p.kind(0) == TokenType::Number && p.is_at("=>", 1) {
        p.position += 2;
    }
    p.array_literal(close)
}

/// Statements up to the word that ends the block; `null;` stands for a
/// block without statements.
fn statements(p: &mut Parser, done: &dyn Fn(&Parser) -> bool) -> Parsed<Vec<Node>> {
    let mut found = Vec::new();
    p.skip_lines();
    loop {
        while p.accept("null") {
            p.skip_lines();
        }
        if done(p) || p.kind(0) == TokenType::End {
            return Ok(found);
        }
        if p.kind(0) == TokenType::Comment {
            let comment = p.next()?;
            found.push(comment_node(p, &comment));
        } else {
            let statement = p.statement()?;
            if statement.is("Sequence") {
                found.extend(statement.node_list("statements"));
            } else {
                found.push(statement);
            }
        }
        p.skip_lines_keeping(&mut found);
    }
}

/// Put (A, 0); Put (": "); Put_Line (B); on one line print one line.
fn output(p: &mut Parser) -> Parsed {
    let mut parts = Vec::new();
    while is_output(&p.current().value) {
        let word = p.next()?.value.to_ascii_lowercase();
        if word == "new_line" {
            p.accept(";");
            return Ok(print(parts, true));
        }
        p.expect("(")?;
        let value = p.expression()?;
        if value.is("Call")
            && value
                .str("callee")
                .is_some_and(|name| name.eq_ignore_ascii_case("ada.characters.handling.to_lower"))
            && let [image] = value.nodes("arguments").as_slice()
            && image.is("AdaTextImage")
            && let Some(operand) = image.node("value")
        {
            parts.push(operand.clone());
        } else {
            parts.push(value);
        }
        // The width of an integer, or the layout of a real.
        while p.accept(",") {
            p.expression()?;
        }
        p.expect(")")?;
        p.accept(";");
        if word == "put_line" {
            return Ok(print(parts, true));
        }
    }
    Ok(print(parts, false))
}

fn print(mut parts: Vec<Node>, newline: bool) -> Node {
    let value = match parts.len() {
        0 => text(""),
        1 => parts.remove(0),
        _ => Node::new("Interpolation")
            .with("parts", parts)
            .with("type", "text"),
    };
    Node::new("Print")
        .with("value", value)
        .with("newline", newline)
}

/// for I in T range First .. Last loop: the meta loop stops before its end.
fn ada_for(p: &mut Parser) -> Parsed {
    let variable = p.expect_name()?;
    p.expect("in")?;
    let reverse = p.accept("reverse");
    if p.is_at("range", 1) {
        p.position += 2;
    }
    let first = p.expression()?;
    p.expect("..")?;
    let last = p.expression()?;
    if reverse {
        let step = number(-1.0);
        let end = literal_range_bound(&last, &first, &step, 1)
            .ok_or_else(|| GrammarError::syntax(DESCENDING_RANGE_ERROR, p.current().line))?;
        return Ok(Node::new("CountingLoop")
            .with("variable", variable)
            .with("start", last)
            .with("end", number(end))
            .with("step", step)
            .with("body", loop_body(p)?));
    }
    Ok(Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", first)
        .with("end", add(last, number(1.0)))
        .with("body", loop_body(p)?))
}

fn loop_body(p: &mut Parser) -> Parsed {
    p.expect("loop")?;
    let body = statements(p, &|p| p.is("end"))?;
    p.expect("end")?;
    p.expect("loop")?;
    Ok(block(body))
}

/// if ... then ... elsif ... then ... else ... end if;
fn ada_if(p: &mut Parser) -> Parsed {
    let condition = p.expression()?;
    p.expect("then")?;
    let then = block(statements(p, &|p| {
        p.is("elsif") || p.is("else") || p.is("end")
    })?);
    let found = Node::new("If")
        .with("condition", condition)
        .with("then", then);
    if p.accept("elsif") {
        return Ok(found.with("otherwise", ada_if(p)?));
    }
    let mut otherwise = None;
    if p.accept("else") {
        otherwise = Some(block(statements(p, &|p| p.is("end"))?));
    }
    p.expect("end")?;
    p.expect("if")?;
    Ok(found.with_opt("otherwise", otherwise))
}

/// A variable, a package instance or a use clause, up to its semicolon.
fn skip_declaration(p: &mut Parser) -> Parsed<()> {
    while !p.accept(";") {
        p.next()?;
    }
    Ok(())
}

// Array indices in the meta language start at zero.
fn array_constraint(p: &mut Parser) -> Parsed {
    p.expect("(")?;
    let length = array_length(p)?;
    p.expect(")")?;
    Ok(length)
}

fn array_length(p: &mut Parser) -> Parsed {
    let first = p.next()?;
    if first.kind != TokenType::Number || first.value != "0" {
        return Err(GrammarError::syntax(
            "Ada array indices must start at zero",
            first.line,
        ));
    }
    p.expect("..")?;
    Ok(offset(p.expression()?, 1))
}

/// Read the initializers of objects whose types the portable ontology knows.
fn object_declaration(p: &mut Parser, items: &mut Vec<Node>) -> Parsed<()> {
    let mut end = 0;
    while p.kind(end) == TokenType::Name && p.is_at(",", end + 1) {
        end += 2;
    }
    let mutable = !p.is_at("constant", end + 2);
    let type_offset = end + if mutable { 2 } else { 3 };
    let Some(kind) = ada_type(p, p.value(type_offset)) else {
        return skip_declaration(p);
    };
    let bounded = is_array_type(kind) && p.is_at("(", type_offset + 1);
    if p.kind(end) != TokenType::Name
        || !p.is_at(":", end + 1)
        || (!bounded && !p.is_at(":=", type_offset + 1))
    {
        return skip_declaration(p);
    }
    let names: Vec<_> = (0..=end)
        .step_by(2)
        .map(|offset| p.value(offset).to_owned())
        .collect();
    p.position += type_offset + 1;
    let length = bounded.then(|| array_constraint(p)).transpose()?;
    if !p.accept(":=") {
        p.expect(";")?;
        return Ok(());
    }
    let value = match length {
        Some(n) => aggregate(p, n)?,
        None => p.expression()?,
    };
    p.expect(";")?;
    items.extend(names.into_iter().map(|name| {
        Node::new("Declaration")
            .with("name", name)
            .with("type", kind)
            .with("value", value.clone())
            .with("mutable", mutable)
    }));
    Ok(())
}

/// function Name (A, B : T; C : T) return T is ... begin ... end Name;
/// A heading that ends with a semicolon only announces the body.
fn ada_type(p: &Parser, spelling: &str) -> Option<&'static str> {
    match spelling.to_ascii_lowercase().as_str() {
        "integer_array" => Some("array"),
        "real_array" => Some("array<real>"),
        "text_array" => Some("array<text>"),
        "long_float" => Some("real"),
        _ => p.type_of(spelling),
    }
}

fn routine(p: &mut Parser) -> Parsed<Option<Node>> {
    let is_function = p.next()?.value.eq_ignore_ascii_case("function");
    let name = p.expect_name()?;
    let mut parameters = Vec::new();
    if p.accept("(") {
        while !p.is(")") {
            let mut names = vec![p.expect_name()?];
            while p.accept(",") {
                names.push(p.expect_name()?);
            }
            p.expect(":")?;
            p.accept("in");
            let kind = if p.accept("access") {
                Some(read_callback_type(p, "return")?)
            } else {
                let spelled = p.expect_name()?;
                ada_type(p, &spelled).map(str::to_owned)
            };
            parameters.extend(names.into_iter().map(|parameter| (parameter, kind.clone())));
            if !p.accept(";") {
                break;
            }
        }
        p.expect(")")?;
    }
    let return_type = if is_function {
        p.expect("return")?;
        let spelled = p.expect_name()?;
        ada_type(p, &spelled)
    } else {
        Some("nothing")
    };
    if p.accept(";") {
        return Ok(None);
    }
    p.expect("is")?;
    let mut declarations = Vec::new();
    p.gather_comments(&mut declarations);
    while !p.accept("begin") {
        object_declaration(p, &mut declarations)?;
        p.gather_comments(&mut declarations);
    }
    let mut body = statements(p, &|p| p.is("end"))?;
    p.expect("end")?;
    p.skip_line();
    // `Number := Initial_Number;` first declares the copy of a parameter.
    for statement in &mut body {
        let copied = statement.is("Assignment")
            && !declarations.iter().any(|declaration| {
                declaration.is("Declaration")
                    && declaration
                        .str("name")
                        .zip(statement.str("name"))
                        .is_some_and(|(declared, assigned)| declared.eq_ignore_ascii_case(assigned))
            })
            && statement.node("value").is_some_and(|value| {
                value.is("Name")
                    && parameters
                        .iter()
                        .any(|(source, _)| Some(source.as_str()) == value.str("name"))
            });
        if !copied {
            break;
        }
        let copy = statement.str("name").unwrap_or_default().to_owned();
        let value = statement.node("value").cloned();
        *statement = Node::new("Declaration")
            .with("name", copy)
            .with_opt("value", value)
            .with("mutable", true);
    }
    declarations.extend(body);
    let parameters: Vec<Node> = parameters
        .into_iter()
        .map(|(parameter, kind)| {
            Node::new("Parameter")
                .with("name", parameter)
                .with_opt("type", kind)
        })
        .collect();
    Ok(Some(
        Node::new("Function")
            .with("name", name)
            .with("parameters", parameters)
            .with_opt("returnType", return_type)
            .with("body", block(declarations)),
    ))
}

// ---- writing ----

fn as_text(value: &str) -> String {
    format!("Ada.Strings.Unbounded.To_Unbounded_String ({value})")
}

fn as_string(value: &str) -> String {
    format!("Ada.Strings.Unbounded.To_String ({value})")
}

#[derive(Default)]
struct LoopIndices(Vec<String>);

impl EmitterDialect for Ada {
    fn quote(&self, _: &Emitter, value: &str) -> String {
        let mut literal = String::from("\"");
        for character in value.chars() {
            if character.is_ascii_control() {
                let index = if character == '\x7f' {
                    32
                } else {
                    character as usize
                };
                literal.push_str("\" & Ada.Characters.Latin_1.");
                literal.push_str(ADA_CONTROLS[index]);
                literal.push_str(" & \"");
            } else {
                if character == '"' {
                    literal.push('"');
                }
                literal.push(character);
            }
        }
        literal.push('"');
        literal
    }

    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        e.uses.insert("unbounded-use");
        let mut values = Vec::new();
        if parts.len() < 2 {
            values.push(as_text("\"\""));
        }
        for part in parts {
            let kind = part.str("type");
            let value = if part.is("Text") || kind == Some("text") {
                e.expression(part)?
            } else if kind == Some("real") {
                as_text(&printed(e, part, 0.0)?)
            } else {
                let value = e.expression(part)?;
                if kind == Some("boolean") {
                    e.uses.insert("text-handling");
                    as_text(&format!(
                        "Ada.Characters.Handling.To_Lower (Boolean'Image ({value}))"
                    ))
                } else {
                    e.uses.insert("text-fixed");
                    as_text(&format!(
                        "Ada.Strings.Fixed.Trim (Long_Long_Integer'Image ({value}), Ada.Strings.Left)"
                    ))
                }
            };
            values.push(value);
        }
        Ok(format!("({})", values.join(" & ")))
    }

    /// Ada writes a space between a subprogram and its arguments, and calls
    /// a subprogram without parameters by its name alone.
    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if crate::formal::runtime_operations::needs_integer_power(expression) {
            let call = Node::new("IntegerPower").with(
                "arguments",
                vec![
                    field(expression, "left")?.clone(),
                    field(expression, "right")?.clone(),
                ],
            );
            return crate::formal::runtime_operations::write(e, &call);
        }
        // A loop index has a constrained subtype. Qualify it with the full
        // integer type so GNAT accepts comparisons outside that range.
        if expression.is("Binary") && expression.str("type") == Some("boolean") {
            let mut qualified = None;
            for side in ["left", "right"] {
                let part = field(expression, side)?;
                if part.is("Name")
                    && let Some(name) = part.str("name")
                    && e.state::<LoopIndices>().0.iter().any(|index| index == name)
                {
                    let operand = part
                        .clone()
                        .with("name", format!("Long_Long_Integer'({name})"));
                    qualified
                        .get_or_insert_with(|| expression.clone())
                        .set(side, operand);
                }
            }
            if let Some(binary) = qualified {
                return e.base_expression_in(&binary, parent);
            }
        }
        if expression.is("ProcessArguments") {
            return crate::formal::runtime_operations::write(e, expression);
        }
        if expression.is("ReadLine") || expression.is("ReadCharacter") {
            let call = if expression.is("ReadLine") {
                "Common_Library.Read_Line"
            } else {
                "Common_Library.Read_Character"
            };
            return Ok(if e.built_text {
                as_text(call)
            } else {
                call.to_owned()
            });
        }
        if let Some(spec) = crate::meta::io::OPERATIONS.get(expression.kind.as_str())
            && (spec.filesystem || spec.stream)
        {
            let bytes = matches!(expression.kind.as_str(), "ReadFileBytes" | "WriteFileBytes");
            let values = expression
                .nodes("arguments")
                .into_iter()
                .enumerate()
                .map(|(index, arg)| {
                    let value = e.expression(arg)?;
                    let parameter = &spec.parameters[index];
                    let string = parameter != "size" && !(bytes && parameter == "contents");
                    Ok(if e.built_text && string {
                        as_string(&value)
                    } else {
                        value
                    })
                })
                .collect::<Result<Vec<_>>>()?;
            let prefix = if bytes { "" } else { "Common_Library." };
            let call = format!(
                "{prefix}{} ({})",
                expression.str("callee").unwrap_or_default(),
                values.join(", ")
            );
            return Ok(if e.built_text && spec.result == "text" {
                as_text(&call)
            } else {
                call
            });
        }
        if expression.is("ArrayLiteral") {
            let kind = expression.str("type").unwrap_or("array");
            if !is_array_type(kind) {
                return Err(GrammarError::new(format!(
                    "Ada cannot write an inline {kind} literal"
                )));
            }
            let elements = expression.nodes("elements");
            if elements.is_empty() {
                return Ok("[0 .. -1 => <>]".into());
            }
            let real = kind == "array<real>";
            let values = elements
                .into_iter()
                .enumerate()
                .map(|(index, element)| Ok(format!("{index} => {}", e.array_value(element, real)?)))
                .collect::<Result<Vec<_>>>()?;
            return Ok(format!("{}'[{}]", routine_type(e, kind), values.join(", ")));
        }
        if e.built_text && expression.is("Text") {
            let value = expression.str("value").unwrap_or_default();
            return Ok(as_text(&e.quote(value)));
        }
        if !expression.is("Call") && !expression.is("CollectionCall") {
            return e.base_expression_in(expression, parent);
        }
        let values = expression
            .nodes("arguments")
            .into_iter()
            .map(|part| {
                let value = e.expression(part)?;
                Ok(
                    if e.built_text
                        && (expression.str("library") == Some("common")
                            || expression.is("CollectionCall"))
                        && part.str("type") == Some("text")
                    {
                        as_string(&value)
                    } else {
                        value
                    },
                )
            })
            .collect::<Result<Vec<_>>>()?;
        let callee = expression.str("callee").unwrap_or_default();
        let written = if values.is_empty() {
            callee.to_owned()
        } else {
            format!("{callee} ({})", values.join(", "))
        };
        Ok(
            if e.built_text
                && expression.is("CollectionCall")
                && expression.str("type") == Some("text")
            {
                as_text(&written)
            } else {
                written
            },
        )
    }

    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let newline = statement.flag("newline") == Some(true);
        // GNAT.IO writes the integer without Ada.Text_IO closing the line at exit.
        if !newline
            && value.is("Number")
            && value.number("value").is_some_and(|x| {
                x.fract() == 0.0 && (f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(&x)
            })
        {
            e.uses.insert("gnat_io");
            return Ok(format!(
                "GNAT.IO.Put (GNAT.IO.Standard_Output, {});",
                e.expression(value)?
            ));
        }
        if !newline
            && !value.is("Interpolation")
            && (value.is("Text") || value.str("type") == Some("text"))
        {
            e.uses.insert("gnat_io");
            let item = e.expression(value)?;
            let text = if e.built_text { as_string(&item) } else { item };
            return Ok(format!("GNAT.IO.Put (GNAT.IO.Standard_Output, {text});"));
        }
        let parts = if value.is("Interpolation") {
            value.node_list("parts")
        } else {
            vec![value.clone()]
        };
        if newline && parts.len() == 1 && parts[0].is("Text") {
            e.uses.insert("text_io");
            return Ok(if parts[0].str("value") == Some("") {
                "New_Line;".to_owned()
            } else {
                format!(
                    "Put_Line ({});",
                    e.quote(parts[0].str("value").unwrap_or_default())
                )
            });
        }
        let count = parts.len();
        Ok(parts
            .iter()
            .enumerate()
            .map(|(index, part)| put(e, part, newline && index == count - 1))
            .collect::<Result<Vec<_>>>()?
            .join(" "))
    }

    /// An array is declared, with its bounds, in a declare block that holds
    /// the statements after it.
    fn body(&self, e: &mut Emitter, block: &Node) -> Result<()> {
        let all = block.node_list("statements");
        if all.is_empty() {
            e.line("null;");
        }
        let Some(first) = all.iter().position(is_array_declaration) else {
            return e.base_body(block);
        };
        let part = |statements: &[Node]| block.clone().with("statements", statements.to_vec());
        e.base_body(&part(&all[..first]))?;
        let mut last = first;
        while last < all.len() && is_array_declaration(&all[last]) {
            last += 1;
        }
        e.line("declare");
        e.depth += 1;
        for statement in &all[first..last] {
            let name = statement.str("name").unwrap_or_default();
            let constant = !changes(&all[last..], name);
            let written = array_declaration(e, statement, constant)?;
            e.line(&written);
        }
        e.depth -= 1;
        e.line("begin");
        indented(e, &part(&all[last..]))?;
        e.line("end;");
        Ok(())
    }

    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let value = match statement.node("value") {
            Some(value) => e.expression(value)?,
            None => e.expression(&number(0.0))?,
        };
        let kind = statement.str("type").unwrap_or("integer");
        // Stream reads are already dynamic. Keep each read at its assignment.
        if !statement.node("value").is_some_and(|v| v.is("ReadByte"))
            && matches!(kind, "integer" | "boolean")
            && e.state::<Inputs>().tested.contains(name)
        {
            e.uses.insert(if kind == "integer" {
                "ada-input-integer"
            } else {
                "ada-input-boolean"
            });
            let prefix = &e.state::<Inputs>().prefix;
            return Ok(format!("{name} := {prefix}{kind} ({value});"));
        }
        Ok(format!("{name} := {value};"))
    }

    fn print_error(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let text = value
            .str("value")
            .filter(|text| value.is("Text") && !text.bytes().any(|byte| byte.is_ascii_control()));
        let text = text.ok_or_else(|| {
            GrammarError::new("Ada standard error requires a printable text literal")
        })?;
        e.uses.insert("gnat_io");
        let call = if statement.flag("newline") == Some(true) {
            "Put_Line"
        } else {
            "Put"
        };
        Ok(format!(
            "GNAT.IO.{call} (GNAT.IO.Standard_Error, {});",
            e.quote(text)
        ))
    }

    fn if_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("if {condition} then"));
        let mut current = statement;
        indented(e, field(current, "then")?)?;
        while let Some(chained) = current.node("otherwise").filter(|node| node.is("If")) {
            current = chained;
            let condition = e.expression(field(current, "condition")?)?;
            e.line(&format!("elsif {condition} then"));
            indented(e, field(current, "then")?)?;
        }
        if let Some(otherwise) = current.node("otherwise") {
            e.line("else");
            indented(e, otherwise)?;
        }
        e.line("end if;");
        Ok(())
    }

    fn while_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("while {condition} loop"));
        indented(e, field(statement, "body")?)?;
        e.line("end loop;");
        Ok(())
    }

    /// The loop declares its own variable, of the type its range names
    /// (literal bounds alone would make it an Integer).
    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let variable = statement.str("variable").unwrap_or_default();
        let end = field(statement, "end")?.clone();
        let last = e.expression(&add(end, number(-1.0)))?;
        let kind = e.type_name("integer");
        let start = e.expression(field(statement, "start")?)?;
        e.line(&format!(
            "for {variable} in {kind} range {start} .. {last} loop"
        ));
        e.state::<LoopIndices>().0.push(variable.to_owned());
        indented(e, field(statement, "body")?)?;
        e.state::<LoopIndices>().0.pop();
        e.line("end loop;");
        Ok(())
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        let heading = heading(e, item);
        e.line(&format!("{heading} is"));
        e.depth += 1;
        crate::formal::subprogram_closures::unused_parameters(e, item);
        variables(e, field(item, "body")?);
        e.depth -= 1;
        e.line("begin");
        indented(e, field(item, "body")?)?;
        e.line(&format!("end {};", item.str("name").unwrap_or_default()));
        Ok(())
    }

    /// The subprograms come first, announced by their specifications when
    /// an earlier one calls them, then the variables of the main procedure.
    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        e.state::<PoolPrefix>().0 = fresh_prefix(program, "Ut_Heap");
        e.state::<Inputs>().prefix = fresh_prefix(program, "Ut_Input");
        walk(program, |current| {
            if current.is("Text")
                && current
                    .str("value")
                    .is_some_and(|value| value.bytes().any(|byte| byte.is_ascii_control()))
            {
                e.uses.insert("text-latin-1");
            }
            if current.is("ReadFileBytes")
                || current.is("CollectionCall")
                || current.kind.starts_with("Thread")
                || current.kind.starts_with("Tcp")
                || current.is("WriteFileBytes")
                || current.str("library") == Some("common")
            {
                e.uses.insert("ada-library-use");
            }
        });
        e.depth = 1;
        let functions = program.node_list("functions");
        let mut announced: Vec<String> = later_calls(&functions)
            .iter()
            .map(|item| format!("    {};", heading(e, item)))
            .collect();
        if !announced.is_empty() {
            announced.push(String::new());
        }
        for (index, item) in functions.iter().enumerate() {
            e.function_definition(item)?;
            if spaced_after(&functions, index) {
                e.line("");
            }
        }
        let main = field(program, "main")?;
        if variables(e, main) > 0 {
            e.line("");
        }
        e.depth = 0;
        e.line("begin");
        e.depth = 1;
        e.comments(program, "mainComments");
        // Close array declare blocks before the fragment's closing marker.
        if program.flag("statementFragment") == Some(true)
            && let Some((marker, body)) = main.node_list("statements").split_last()
            && marker.is("Comment")
        {
            e.body(&block(body.to_vec()))?;
            e.statement(marker)?;
        } else {
            e.body(main)?;
        }
        e.depth = 0;
        e.line("end Main;");
        let body = std::mem::take(&mut e.lines);
        let comments = program.texts("comments");
        e.comments(program, "comments");
        if !comments.is_empty() {
            e.line("");
        }
        prelude(e, program);
        let mut all = std::mem::take(&mut e.lines);
        all.extend(announced);
        all.extend(body);
        Ok(all.render(e.syntax.id))
    }
}

/// Integers are written by an Integer_IO instance, without padding.
fn put(e: &mut Emitter, part: &Node, last: bool) -> Result<String> {
    let value = e.expression(part)?;
    e.uses.insert("text_io");
    if part.is("Text") || part.str("type") == Some("text") {
        let call = if last { "Put_Line" } else { "Put" };
        let value = if e.built_text {
            as_string(&value)
        } else {
            value
        };
        return Ok(format!("{call} ({value});"));
    }
    // A real is written as the text the routine makes of it.
    if is_real(part) {
        let call = if last { "Put_Line" } else { "Put" };
        return Ok(format!("{call} ({});", printed(e, part, 0.0)?));
    }
    if part.str("type") == Some("boolean") {
        e.uses.insert("text-handling");
        let call = if last { "Put_Line" } else { "Put" };
        return Ok(format!(
            "{call} (Ada.Characters.Handling.To_Lower (Boolean'Image ({value})));"
        ));
    }
    e.uses.insert("integer_io");
    let written = format!("Put ({value}, 0);");
    Ok(if last {
        format!("{written} New_Line;")
    } else {
        written
    })
}

fn indented(e: &mut Emitter, body: &Node) -> Result<()> {
    e.depth += 1;
    e.body(body)?;
    e.depth -= 1;
    Ok(())
}

fn is_array_type(kind: &str) -> bool {
    matches!(
        kind,
        "array" | "array<integer>" | "array<real>" | "array<text>"
    )
}

fn is_array_declaration(statement: &Node) -> bool {
    statement.is("Declaration")
        && (statement.str("type").is_some_and(is_array_type)
            || statement
                .node("value")
                .is_some_and(|value| value.is("ArrayLiteral") || value.is("NewArray")))
}

/// Whether a statement after an array's declaration stores into it. GNAT
/// (-gnatwk) wants an array that nothing stores into to be constant.
fn changes(statements: &[Node], name: &str) -> bool {
    let mut found = false;
    let tree = Node::new("Block").with("statements", statements.to_vec());
    walk(&tree, |current| {
        if (current.is("IndexAssignment") || current.is("Assignment"))
            && current.str("name") == Some(name)
        {
            found = true;
        }
    });
    found
}

#[derive(Default)]
struct PoolPrefix(String);

fn fresh_prefix(program: &Node, base: &str) -> String {
    let mut names = std::collections::HashSet::new();
    walk(program, |node| {
        for field in ["name", "variable", "callee"] {
            if let Some(word) = node.str(field) {
                names.insert(word.to_ascii_lowercase());
            }
        }
    });
    let mut prefix = format!("{base}_");
    let mut suffix = 2;
    while names
        .iter()
        .any(|name| name.starts_with(&prefix.to_ascii_lowercase()))
    {
        prefix = format!("{base}{suffix}_");
        suffix += 1;
    }
    prefix
}

// GNAT reclaims the entire local pool on block exit, including on return.
fn allocated_array(e: &mut Emitter, name: &str, kind: &str, bounds: &str, fill: &str) -> String {
    e.uses.insert("ada-local-pool");
    let prefix = &e.state::<PoolPrefix>().0;
    let pool = format!("{prefix}{name}_Pool");
    let pointer = format!("{prefix}{name}_Access");
    e.line(&format!(
        "{pool} : System.Pool_Local.Unbounded_Reclaim_Pool;"
    ));
    e.line(&format!("type {pointer} is access {kind};"));
    e.line(&format!("for {pointer}'Storage_Pool use {pool};"));
    format!("{name} : {kind} renames {pointer}'(new {kind}'[{bounds} => {fill}]).all;")
}

/// Name : Integer_Array (0 .. Last) := [others => V], or the values.
fn array_declaration(e: &mut Emitter, statement: &Node, constant: bool) -> Result<String> {
    let array_type = statement.str("type").unwrap_or("array");
    let real = array_type == "array<real>";
    let qualifier = if constant { "constant " } else { "" };
    let kind = routine_type(e, array_type);
    let name = statement.str("name").unwrap_or_default();
    let value = field(statement, "value")?;
    if statement.flag("growing") == Some(true) {
        let owner = instance(array_type);
        if array_type == "array<text>" {
            e.uses.insert("unbounded-use");
        }
        e.uses.insert(owner);
        return Ok(format!(
            "{name} : {owner}.Vector := {owner}.Create ({});",
            e.expression(value)?
        ));
    }
    // An existing array or a subprogram result supplies its own bounds.
    if !matches!(value.kind.as_str(), "ArrayLiteral" | "NewArray") {
        return Ok(format!(
            "{name} : {qualifier}{kind} := {};",
            e.expression(value)?
        ));
    }
    let elements = value.node_list("elements");
    let length = if value.is("NewArray") {
        field(value, "length")?.clone()
    } else {
        number(elements.len() as f64)
    };
    let heap = length.number("value").is_none_or(|size| size >= 65_536.0);
    let bounds = format!("0 .. {}", e.expression(&offset(length, -1))?);
    let values = if value.is("NewArray") || elements.is_empty() {
        let fill = value.node("fill").cloned().unwrap_or_else(|| {
            if array_type == "array<text>" {
                text("")
            } else {
                number(0.0)
            }
        });
        let item = e.array_value(&fill, real)?;
        if heap {
            return Ok(allocated_array(e, name, &kind, &bounds, &item));
        }
        format!("[others => {item}]")
    } else {
        let written = elements
            .iter()
            .map(|element| e.array_value(element, real))
            .collect::<Result<Vec<_>>>()?;
        if written.len() == 1 {
            format!("[0 => {}]", written[0])
        } else {
            format!("[{}]", written.join(", "))
        }
    };
    Ok(format!(
        "{name} : {qualifier}{kind} ({bounds}) := {values};"
    ))
}

#[derive(Default)]
struct Inputs {
    prefix: String,
    tested: std::collections::HashSet<String>,
}

// GNAT diagnoses comparisons and negations of known locals as constant (-gnatwc).
fn tested_locals(body: &Node) -> std::collections::HashSet<String> {
    let mut names = std::collections::HashSet::new();
    walk(body, |node| {
        let operand = match node.str("operator") {
            Some("not") => node.node("operand"),
            Some("equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual") => {
                match (node.node("left"), node.node("right")) {
                    (Some(left), Some(right)) if left.is("Number") => Some(right),
                    (left, Some(right)) if right.is("Name") || right.is("Number") => left,
                    _ => None,
                }
            }
            _ => node.node("condition"),
        };
        if let Some(name) = operand.filter(|v| v.is("Name")).and_then(|v| v.str("name")) {
            names.insert(name.to_owned());
        }
    });
    names
}

/// Name : Long_Long_Integer;
fn variables(e: &mut Emitter, body: &Node) -> usize {
    e.state::<Inputs>().tested = tested_locals(body);
    let variables: Vec<_> = declared_variables(body, false)
        .into_iter()
        .filter(|(_, kind)| !is_array_type(kind))
        .collect();
    for (variable, kind) in &variables {
        let written = routine_type(e, kind);
        e.line(&format!("{variable} : {written};"));
    }
    variables.len()
}

fn routine_type(e: &mut Emitter, kind: &str) -> String {
    if kind == "text" && e.built_text {
        e.uses.insert("unbounded-use");
    }
    match kind {
        "array<text>" => {
            e.uses.insert("text_array");
            "Text_Array".into()
        }
        "array<real>" => {
            e.uses.insert("real_array");
            "Real_Array".into()
        }
        "array" | "array<integer>" => {
            e.uses.insert("array");
            "Integer_Array".into()
        }
        _ => e.type_name(kind),
    }
}

fn heading(e: &mut Emitter, item: &Node) -> String {
    let name = item.str("name").unwrap_or_default();
    let parameters = item
        .nodes("parameters")
        .iter()
        .map(|parameter| {
            let kind = routine_type(e, parameter.str("type").unwrap_or_default());
            format!("{} : {kind}", parameter.str("name").unwrap_or_default())
        })
        .collect::<Vec<_>>()
        .join("; ");
    let list = if parameters.is_empty() {
        String::new()
    } else {
        format!(" ({parameters})")
    };
    match item.str("returnType").unwrap_or_default() {
        "nothing" => format!("procedure {name}{list}"),
        returns => {
            let returns = routine_type(e, returns);
            format!("function {name}{list} return {returns}")
        }
    }
}

/// with clauses, the main procedure and the Integer_IO instance.
fn prelude(e: &mut Emitter, program: &Node) {
    let mut units = Vec::new();
    if e.uses.contains("text_io") {
        units.push("Ada.Text_IO".to_owned());
    }
    if e.built_text {
        units.push("Ada.Strings.Unbounded".to_owned());
    }
    units.extend(program.texts("libraryImports"));
    if VECTORS.iter().any(|row| e.uses.contains(row.1))
        && !units.iter().any(|unit| unit == "Common_Library")
    {
        units.push("Common_Library".to_owned());
    }
    // A linked Text_Array may only need fully qualified conversions.
    let linked = units.iter().any(|unit| unit == "Common_Library");
    for unit in &units {
        if (unit == "Ada.Strings.Unbounded"
            && !e.uses.contains("unbounded-use")
            && (linked || !e.uses.contains("text_array")))
            || (unit == "Common_Library"
                && !e.uses.contains("ada-library-use")
                && !e.uses.contains("text_array")
                && !e.uses.contains("array"))
        {
            e.line(&format!("with {unit};"));
        } else {
            e.line(&format!("with {unit}; use {unit};"));
        }
    }
    // The routine that writes a real names what it uses in full.
    let routine = routine_lines(e);
    let mut needed = Vec::new();
    if !routine.is_empty() {
        needed.push("Ada.Numerics.Big_Numbers.Big_Integers");
    }
    if !routine.is_empty() || e.uses.contains("text-fixed") {
        needed.push("Ada.Strings.Fixed");
    }
    if e.uses.contains("text-handling") {
        needed.push("Ada.Characters.Handling");
    }
    if e.uses.contains("text-latin-1") {
        needed.push("Ada.Characters.Latin_1");
    }
    if e.uses.contains("ada-utf8-encoding") {
        needed.push("Ada.Strings.UTF_Encoding.Wide_Wide_Strings");
    }
    if e.uses.contains("ada-local-pool") || program.flag("subprogramClosures") == Some(true) {
        needed.push("System.Pool_Local");
    }
    if e.uses.contains("ada-command-line") {
        needed.push("Ada.Command_Line");
    }
    if e.uses.contains("ada-discrete-random") {
        needed.push("Ada.Numerics.Discrete_Random");
    }
    if e.uses.contains("gnat_io") {
        needed.push("GNAT.IO");
    }
    for unit in &needed {
        if !units.iter().any(|used| used == unit) {
            e.line(&format!("with {unit};"));
        }
    }
    if !units.is_empty() || !needed.is_empty() {
        e.line("");
    }
    e.line("procedure Main is");
    if e.uses.contains("integer_io") {
        e.line("    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;");
        e.line("");
    }
    if e.uses.contains("array") && !linked {
        e.line(
            "    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;",
        );
        e.line("");
    }
    if e.uses.contains("real_array") {
        e.line("    type Real_Array is array (Long_Long_Integer range <>) of Long_Float;");
        e.line("");
    }
    if e.uses.contains("text_array") && !linked {
        e.line("    type Text_Array is array (Long_Long_Integer range <>) of Unbounded_String;");
        e.line("");
    }
    for (usage, kind) in [
        ("ada-input-boolean", "boolean"),
        ("ada-input-integer", "integer"),
    ] {
        if e.uses.contains(usage) {
            let ty = e.type_name(kind);
            let prefix = e.state::<Inputs>().prefix.clone();
            e.line(&format!(
                "    function {prefix}{kind} (Item : {ty}) return {ty} is (Item);"
            ));
            e.line("");
        }
    }
    for (_, owner, item, array) in VECTORS {
        if e.uses.contains(owner) {
            e.line(&format!(
                "    package {owner} is new Common_Library.Growing_Arrays ({item}, {array});"
            ));
            e.line("");
        }
    }
    for line in crate::formal::subprogram_closures::prelude(program, "ada") {
        e.line(&line);
    }
    if !routine.is_empty() {
        for line in &routine {
            if line.is_empty() {
                e.line("");
            } else {
                e.line(&format!("    {line}"));
            }
        }
        e.line("");
    }
    e.depth += 1;
    for line in crate::formal::runtime_operations::definitions(e) {
        e.line(&line);
    }
    e.depth -= 1;
}
