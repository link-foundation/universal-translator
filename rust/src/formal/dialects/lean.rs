//! Lean 4 pure functions use `Id.run do`. Procedures, main and functions
//! that perform I/O directly or through calls use `IO`.
//! Variables are `let` (or `let mut` when they change) with
//! their type, a counting loop is `for i in (a : Int)...<b do`, and
//! functions call each other by juxtaposition: `f a (b + 1)`. Integers are
//! Int, so division and remainder truncate with Int.tdiv and Int.tmod, and
//! an array index becomes a natural number with Int.toNat.

use std::collections::HashSet;

use super::shared::{comment_node, default_value};
use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Format, Result, field};
use crate::formal::lexer::TokenType;
use crate::formal::parser::{Parsed, Parser};
use crate::formal::real_printing::printed;
use crate::formal::standard_error::standard_error_output;
use crate::meta::ontology::library_spellings;
use crate::meta::{GrammarError, Node, block, later_calls, name, number, walk};

pub(crate) struct Lean;

/// Words that end an application: `if f x then`, `for i in ... do`.
const KEYWORDS: [&str; 16] = [
    "then", "else", "do", "in", "with", "if", "let", "mut", "return", "for", "while", "fun", "def",
    "partial", "break", "continue",
];

/// Marks `()`, the argument of a function without parameters.
const UNIT_ARGUMENT: &str = "Unit";

fn empty() -> Node {
    Node::new("Statements").with("statements", Vec::<Node>::new())
}

/// The meta type of a Lean type spelling.
fn meta_type(spelled: &str) -> String {
    let spelled = spelled.strip_prefix("IO ").unwrap_or(spelled);
    let spelled = spelled
        .strip_prefix("( ")
        .and_then(|inner| inner.strip_suffix(" )"))
        .unwrap_or(spelled);
    match spelled {
        "Int" => "integer",
        "Float" => "real",
        "String" => "text",
        "Bool" => "boolean",
        "Unit" | "IO Unit" => "nothing",
        "Array Int" => "array",
        "Array String" => "array<text>",
        "Array Float" => "array<real>",
        other => other,
    }
    .to_owned()
}

// ---- reading ----

/// The words of a type up to the symbol that ends it.
fn type_until(p: &mut Parser, stop: &str) -> Parsed<String> {
    super::proof_callbacks::proof_type(p, stop, "→", meta_type)
}

/// partial def name (a : Int) (b : Int) : Int := Id.run do <block>
fn definition(p: &mut Parser) -> Parsed {
    p.accept("partial");
    p.expect("def")?;
    let function_name = p.expect_name()?;
    let mut parameters = Vec::new();
    while p.accept("(") {
        let parameter = p.expect_name()?;
        p.expect(":")?;
        let kind = type_until(p, ")")?;
        p.expect(")")?;
        // (_ : Unit) stands for no parameters.
        if parameter != "_" {
            parameters.push(
                Node::new("Parameter")
                    .with("name", parameter)
                    .with("type", kind),
            );
        }
    }
    p.expect(":")?;
    let io = p.is("IO");
    let mut return_type = type_until(p, ":=")?;
    p.expect(":=")?;
    let identity = p.accept("Id");
    if identity {
        p.expect(".")?;
        p.expect("run")?;
    }
    let direct = if !identity && io && return_type == "nothing" {
        direct_unit_action(p)?
    } else {
        None
    };
    let body = if let Some(action) = direct {
        block(if action.is("Statements") {
            Vec::new()
        } else {
            vec![action]
        })
    } else if identity || io || p.is("do") {
        p.expect("do")?;
        let mut statements = indented_block(p)?.node_list("statements");
        // `return default` fills in a do block that does not return.
        if statements.last().is_some_and(|last| {
            last.is("Return")
                && last
                    .node("value")
                    .and_then(|value| value.str("name"))
                    .is_some_and(|value| value == "default")
        }) {
            statements.pop();
        }
        block(statements)
    } else {
        let body = nat_match(p, &parameters)?;
        for parameter in &mut parameters {
            if parameter.str("type") == Some("Nat") {
                parameter.set("type", "integer");
            }
        }
        if return_type == "Nat" {
            return_type = "integer".into();
        }
        body
    };
    Ok(Node::new("Function")
        .with("name", function_name)
        .with("parameters", parameters)
        .with("returnType", return_type)
        .with("body", body))
}

fn direct_unit_action(p: &mut Parser) -> Parsed<Option<Node>> {
    let start = if p.is("_root_") && p.is_at(".", 1) {
        2
    } else {
        0
    };
    let method = p.value(start + 2);
    if p.is_at("IO", start)
        && p.is_at(".", start + 1)
        && matches!(method, "println" | "print" | "eprintln" | "eprint")
    {
        let newline = method.ends_with("ln");
        let error = method.starts_with('e');
        let line = p.current().line;
        p.position += start + 3;
        let value = atom(p)?;
        p.end_statement()?;
        if error {
            let output = value
                .str("value")
                .filter(|_| value.is("Text"))
                .ok_or_else(|| {
                    GrammarError::syntax("Lean standard error requires literal text", line)
                })?;
            return Ok(Some(standard_error_output(output.to_owned(), newline)));
        }
        return Ok(Some(
            Node::new("Print")
                .with("value", value)
                .with("newline", newline),
        ));
    }
    if p.is("pure") && p.is_at("(", 1) && p.is_at(")", 2) {
        p.position += 3;
        p.end_statement()?;
        return Ok(Some(empty()));
    }
    Ok(None)
}

/// A definition can return an exhaustive match on a Nat parameter.
fn nat_match(p: &mut Parser, parameters: &[Node]) -> Parsed {
    let indented = p.kind(0) == TokenType::Newline;
    if indented {
        p.skip_newlines();
        match_layout(p, TokenType::Indent)?;
    }
    p.expect("match")?;
    let subject = p.expect_name()?;
    if !parameters.iter().any(|parameter| {
        parameter.str("name") == Some(&subject) && parameter.str("type") == Some("Nat")
    }) {
        return Err(GrammarError::syntax(
            "Expected a Nat parameter in match",
            p.current().line,
        ));
    }
    p.expect("with")?;
    p.skip_newlines();
    let indented_arms = p.kind(0) == TokenType::Indent;
    if indented_arms {
        p.next()?;
    }
    let (first_zero, first, _) = nat_arm(p, &subject)?;
    let (second_zero, second, line) = nat_arm(p, &subject)?;
    if first_zero == second_zero || p.is("|") {
        return Err(GrammarError::syntax(
            "Expected just the zero and successor patterns",
            line,
        ));
    }
    if indented_arms {
        match_layout(p, TokenType::Dedent)?;
    }
    if indented {
        match_layout(p, TokenType::Dedent)?;
    }
    let (zero, successor) = if first_zero {
        (first, second)
    } else {
        (second, first)
    };
    Ok(block(vec![
        Node::new("If")
            .with(
                "condition",
                Node::new("Binary")
                    .with("operator", "equal")
                    .with("left", name(subject))
                    .with("right", number(0.0)),
            )
            .with("then", zero)
            .with("otherwise", successor),
    ]))
}

fn nat_arm(p: &mut Parser, subject: &str) -> Parsed<(bool, Node, usize)> {
    let mut statements = Vec::new();
    while p.kind(0) == TokenType::Comment {
        let token = p.next()?;
        statements.push(comment_node(p, &token));
        p.skip_newlines();
    }
    let line = p.current().line;
    p.expect("|")?;
    let predecessor = nat_pattern(p)?;
    p.expect("=>")?;
    let continued = p.kind(0) == TokenType::Newline;
    if continued {
        p.skip_newlines();
        match_layout(p, TokenType::Indent)?;
    }
    let value = p.expression()?;
    check_nat_arm(&value, line)?;
    let zero = predecessor.is_none();
    if let Some(predecessor) = predecessor.filter(|name| name != "_") {
        statements.push(
            Node::new("Declaration")
                .with("name", predecessor)
                .with("type", "integer")
                .with(
                    "value",
                    Node::new("Binary")
                        .with("operator", "subtract")
                        .with("left", name(subject))
                        .with("right", number(1.0)),
                )
                .with("mutable", false),
        );
    }
    statements.push(Node::new("Return").with("value", value));
    if p.kind(0) == TokenType::Comment && p.current().trailing.is_some() {
        let token = p.next()?;
        statements.push(comment_node(p, &token));
    }
    if !p.is("|") {
        p.end_statement()?;
    }
    if continued {
        match_layout(p, TokenType::Dedent)?;
    }
    Ok((zero, block(statements), line))
}

fn nat_pattern(p: &mut Parser) -> Parsed<Option<String>> {
    if p.kind(0) == TokenType::Number && p.value(0) == "0" {
        p.next()?;
        return Ok(None);
    }
    let qualified = p.accept("Nat");
    if qualified {
        p.expect(".")?;
    }
    if qualified || p.accept(".") {
        if p.accept("zero") {
            return Ok(None);
        }
        p.expect("succ")?;
        return Ok(Some(p.expect_name()?));
    }
    let predecessor = p.expect_name()?;
    p.expect("+")?;
    let offset = p.next()?;
    if offset.kind != TokenType::Number || offset.value != "1" {
        return Err(GrammarError::syntax(
            "Expected a Nat successor pattern",
            offset.line,
        ));
    }
    Ok(Some(predecessor))
}

fn match_layout(p: &mut Parser, kind: TokenType) -> Parsed<()> {
    if p.kind(0) != kind {
        return Err(GrammarError::syntax(
            format!("Expected {} in a Nat match", kind.word()),
            p.current().line,
        ));
    }
    p.next()?;
    Ok(())
}

/// Nat subtraction and division differ from the shared integer operators.
fn check_nat_arm(value: &Node, line: usize) -> Parsed<()> {
    let mut unsupported = false;
    walk(value, |entry| {
        unsupported |= match entry.kind.as_str() {
            "Binary" => !matches!(
                entry.str("operator"),
                Some(
                    "add"
                        | "multiply"
                        | "equal"
                        | "notEqual"
                        | "less"
                        | "lessOrEqual"
                        | "greater"
                        | "greaterOrEqual"
                        | "and"
                        | "or"
                )
            ),
            "Unary" => entry.str("operator") == Some("negate"),
            "Number" => entry.number("value").is_none_or(|value| {
                !(0.0..=9_007_199_254_740_991.0).contains(&value) || value.fract() != 0.0
            }),
            _ => false,
        };
    });
    if unsupported {
        return Err(GrammarError::syntax(
            "Unsupported arithmetic in a Nat match arm",
            line,
        ));
    }
    Ok(())
}

/// The statements indented below the line that opens a block.
fn indented_block(p: &mut Parser) -> Parsed {
    p.skip_newlines();
    let token = p.next()?;
    if token.kind != TokenType::Indent {
        return Err(GrammarError::syntax(
            "Expected an indented block",
            p.current().line,
        ));
    }
    let statements = p.items(&|p| matches!(p.kind(0), TokenType::Dedent | TokenType::End))?;
    p.next()?;
    Ok(block(statements))
}

fn is_statement_end(p: &Parser) -> bool {
    matches!(
        p.kind(0),
        TokenType::Newline | TokenType::Dedent | TokenType::End
    )
}

/// let x : Int := v, let mut x : Int := v and let _ := f x.
fn let_statement(p: &mut Parser) -> Parsed {
    p.next()?;
    let mutable = p.accept("mut");
    let variable = p.expect_name()?;
    let kind = if p.accept(":") {
        Some(type_until(p, ":=")?)
    } else {
        None
    };
    p.expect(":=")?;
    let value = p.expression()?;
    p.end_statement()?;
    if variable == "_" {
        return Ok(Node::new("Evaluate").with("expression", value));
    }
    Ok(Node::new("Declaration")
        .with("name", variable)
        .with_opt("type", kind)
        .with("value", value)
        .with("mutable", mutable))
}

/// x := v, and x := x.set! i v, which changes one element.
fn assignment(p: &mut Parser) -> Parsed {
    let variable = p.next_value()?;
    p.next()?;
    let value = p.expression()?;
    p.end_statement()?;
    if value.is("Call") && value.str("callee") == Some(&format!("{variable}.set!")) {
        let mut arguments = value.node_list("arguments").into_iter();
        let index = arguments.next().unwrap_or(Node::new("Number"));
        let element = arguments.next().unwrap_or(Node::new("Number"));
        return Ok(Node::new("IndexAssignment")
            .with("name", variable)
            .with("index", index)
            .with("value", element));
    }
    Ok(Node::new("Assignment")
        .with("name", variable)
        .with("operator", "=")
        .with("value", value))
}

/// if c then <block> else if d then <block> else <block>
fn if_statement(p: &mut Parser) -> Parsed {
    p.next()?;
    let condition = p.expression()?;
    p.expect("then")?;
    let then = indented_block(p)?;
    let mut otherwise = None;
    if p.accept("else") {
        otherwise = Some(if p.is("if") {
            if_statement(p)?
        } else {
            indented_block(p)?
        });
    }
    Ok(Node::new("If")
        .with("condition", condition)
        .with("then", then)
        .with_opt("otherwise", otherwise))
}

/// for i in (a : Int)...<b do <block>
fn for_statement(p: &mut Parser) -> Parsed {
    p.next()?;
    let variable = p.expect_name()?;
    p.expect("in")?;
    p.expect("(")?;
    let start = p.expression()?;
    p.expect(":")?;
    p.expect_name()?;
    p.expect(")")?;
    p.expect("...<")?;
    let end = p.expression()?;
    p.expect("do")?;
    Ok(Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", start)
        .with("end", end)
        .with("body", indented_block(p)?))
}

/// Whether the next token starts an argument of an application.
fn starts_atom(p: &Parser) -> bool {
    match p.kind(0) {
        TokenType::Number | TokenType::Text => true,
        TokenType::Name => !KEYWORDS.contains(&p.value(0)),
        _ => p.is("(") || (p.is("#") && p.is_at("[", 1)),
    }
}

/// The library functions the emitter writes for meta operations.
fn application(callee: String, values: Vec<Node>) -> Node {
    let mut values = values.into_iter();
    let first = values.next().unwrap_or(Node::new("Number"));
    let binary = |operator: &str, left: Node, right: Option<Node>| {
        Node::new("Binary")
            .with("operator", operator)
            .with("left", left)
            .with("right", right.unwrap_or(Node::new("Number")))
    };
    match callee.as_str() {
        "_root_.andM" => binary("and", first, values.next()),
        "_root_.orM" => binary("or", first, values.next()),
        "Int.tdiv" => binary("divide", first, values.next()),
        "Int.tmod" => binary("remainder", first, values.next()),
        "Int.toNat" => first,
        "Int.ofNat" => match first
            .str("name")
            .and_then(|array| array.strip_suffix(".size"))
        {
            Some(array) if first.is("Name") => Node::new("Length").with("array", name(array)),
            _ => first,
        },
        "Array.replicate" => Node::new("NewArray")
            .with("length", first)
            .with("fill", values.next().unwrap_or(Node::new("Number"))),
        _ => Node::new("Call").with("callee", callee).with(
            "arguments",
            std::iter::once(first).chain(values).collect::<Vec<_>>(),
        ),
    }
}

/// A literal, a parenthesized expression (perhaps with a type), an array
/// #[a, b], or a dotted name with an optional index a[i]!.
fn atom(p: &mut Parser) -> Parsed {
    // Juxtaposed arguments bypass expression(), so locate each atom independently.
    p.concrete_rule("atom", read_atom)
}

fn read_atom(p: &mut Parser) -> Parsed {
    if p.accept("fun") {
        return super::proof_callbacks::proof_lambda(p, type_until);
    }
    if p.accept("(") {
        if p.accept(")") {
            return Ok(Node::new(UNIT_ARGUMENT));
        }
        p.accept("←");
        if p.accept("do") {
            p.expect("return")?;
        }
        let inner = p.expression()?;
        if p.accept(":") {
            type_until(p, ")")?;
        }
        p.expect(")")?;
        return Ok(inner);
    }
    if p.is("#") && p.is_at("[", 1) {
        p.position += 2;
        return p.array_literal("]");
    }
    if p.kind(0) != TokenType::Name {
        return p.base_primary();
    }
    if p.is("true") || p.is("false") {
        return Ok(Node::new("Boolean").with("value", p.next_value()? == "true"));
    }
    let mut written = p.next_value()?;
    while p.is(".") && p.kind(1) == TokenType::Name {
        p.next()?;
        written = format!("{written}.{}", p.next_value()?);
    }
    if p.accept("[") {
        let index = p.expression()?;
        p.expect("]")?;
        p.expect("!")?;
        return Ok(Node::new("Index")
            .with("array", name(written))
            .with("index", index));
    }
    Ok(name(written))
}

impl ParserDialect for Lean {
    fn item(&self, p: &mut Parser) -> Parsed {
        if p.kind(0) == TokenType::Comment {
            let token = p.next()?;
            return Ok(comment_node(p, &token));
        }
        if p.accept("import") {
            let mut words = Vec::new();
            while p.kind(0) == TokenType::Name || p.is(".") {
                words.push(p.next_value()?);
            }
            return Ok(Node::new("Import").with("text", format!("import {}", words.concat())));
        }
        // `mutual ... end` only lets functions call each other.
        if p.is("mutual") || p.is("end") {
            p.next()?;
            return Ok(empty());
        }
        if p.is("partial") || p.is("def") {
            return definition(p);
        }
        p.statement()
    }

    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.is("let") {
            return let_statement(p);
        }
        if p.kind(0) == TokenType::Name && p.is_at(":=", 1) {
            return assignment(p);
        }
        if p.is("if") {
            return if_statement(p);
        }
        if p.accept("while") {
            let condition = p.expression()?;
            p.expect("do")?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", indented_block(p)?));
        }
        if p.is("for") {
            return for_statement(p);
        }
        if let Some(action) = crate::formal::loop_control::action("lean", &p.current().value) {
            p.next()?;
            p.end_statement()?;
            return Ok(Node::new("LoopControl").with("action", action));
        }
        if p.accept("return") {
            let value = if is_statement_end(p) {
                None
            } else {
                Some(p.expression()?)
            };
            p.end_statement()?;
            return Ok(Node::new("Return").with_opt("value", value));
        }
        if let Some(action) = direct_unit_action(p)? {
            return Ok(action);
        }
        let expression = p.expression()?;
        p.end_statement()?;
        Ok(Node::new("Evaluate").with("expression", expression))
    }

    /// f a b: a name applied to the atoms after it.
    fn primary(&self, p: &mut Parser) -> Parsed {
        let head = atom(p)?;
        if !matches!(head.kind.as_str(), "Name" | "Call" | "Invoke" | "Lambda") || !starts_atom(p) {
            return Ok(head);
        }
        let mut values = Vec::new();
        while starts_atom(p) {
            let value = atom(p)?;
            if !value.is(UNIT_ARGUMENT) {
                values.push(value);
            }
        }
        if !head.is("Name") {
            return Ok(Node::new("Invoke")
                .with("target", head)
                .with("arguments", values));
        }
        let callee = head.str("name").unwrap_or_default().to_owned();
        if values.is_empty() {
            return Ok(Node::new("Call")
                .with("callee", callee)
                .with("arguments", Vec::<Node>::new()));
        }
        Ok(application(callee, values))
    }
}

// ---- writing ----

/// Whether the functions form one mutual group.
#[derive(Default)]
struct Writing {
    mutual: bool,
    io_functions: HashSet<String>,
    process_arguments: bool,
}

fn io_expression(node: &Node) -> bool {
    node.is("ProcessArguments") || crate::meta::io::result(&node.kind).is_some()
}

fn uses_io(expression: &Node, effects: &HashSet<String>) -> bool {
    let mut found = false;
    walk(expression, |node| {
        found |= io_expression(node)
            || node.is("Print")
            || node.is("PrintError")
            || matches!(node.kind.as_str(), "RandomBelow" | "ReadByte" | "WriteByte")
            || node.is("CollectionCall")
            || (node.is("Call")
                && node
                    .str("callee")
                    .is_some_and(|callee| effects.contains(callee)));
    });
    found
}

fn effectful_functions(program: &Node) -> HashSet<String> {
    let mut effects = HashSet::new();
    loop {
        let before = effects.len();
        for function in program.nodes("functions") {
            let Some(name) = function.str("name").filter(|name| !effects.contains(*name)) else {
                continue;
            };
            if uses_io(function, &effects) {
                effects.insert(name.to_owned());
            }
        }
        if effects.len() == before {
            return effects;
        }
    }
}

fn indented(e: &mut Emitter, body: &Node) -> Result<()> {
    e.depth += 1;
    let result = e.body(body);
    e.depth -= 1;
    result
}

fn applied(written: String, parent: f64) -> String {
    if parent > 6.0 {
        format!("({written})")
    } else {
        written
    }
}

fn lean_printed(e: &mut Emitter, part: &Node, parent: f64) -> Result<String> {
    // Polymorphic output defaults literal arithmetic to Nat, truncating subtraction.
    if part.is("Binary") && part.str("type") == Some("integer") {
        return Ok(format!("({} : Int)", e.expression(part)?));
    }
    printed(e, part, parent)
}

/// An array index is a natural number.
fn natural(e: &mut Emitter, index: &Node, parent: f64) -> Result<String> {
    if index.is("Number") && index.number("value").is_some_and(|value| value >= 0.0) {
        return e.expression(index);
    }
    let written = format!("Int.toNat {}", e.expression_in(index, 8.0)?);
    Ok(applied(written, parent))
}

/// Applications bind tighter than every operator, but not than `!` and `-`,
/// and an argument that is not a single word is parenthesized.
pub(in crate::formal) fn call(
    e: &mut Emitter,
    callee: &str,
    values: &[&Node],
    parent: f64,
) -> Result<String> {
    let written = if values.is_empty() {
        "()".to_owned()
    } else {
        values
            .iter()
            .map(|value| e.expression_in(value, 8.0))
            .collect::<Result<Vec<_>>>()?
            .join(" ")
    };
    Ok(applied(format!("{callee} {written}"), parent))
}

fn always_returns(item: &Node) -> bool {
    match item.kind.as_str() {
        "Return" => true,
        "Block" => item
            .nodes("statements")
            .last()
            .is_some_and(|last| always_returns(last)),
        "If" => {
            item.node("then").is_some_and(always_returns)
                && item.node("otherwise").is_some_and(always_returns)
        }
        _ => false,
    }
}

fn is_procedure(item: &Node) -> bool {
    item.str("returnType").is_none_or(|kind| kind == "nothing")
}

/// A variable that changes, or whose elements change, is `let mut`.
fn declaration(e: &mut Emitter, statement: &Node) -> Result<String> {
    let variable = statement.str("name").unwrap_or_default();
    let value = statement.node("value");
    let kind = statement.str("type").unwrap_or("integer");
    let initial = match value {
        Some(value) => e.initial_value(value, kind)?,
        None => e.initial_value(&default_value(kind), kind)?,
    };
    let changes =
        statement.flag("mutable") == Some(true) || statement.flag("elementsAssigned") == Some(true);
    Ok(format!(
        "let {}{variable} : {} := {initial}",
        if changes { "mut " } else { "" },
        e.type_name(kind)
    ))
}

fn if_chain(e: &mut Emitter, statement: &Node) -> Result<()> {
    let condition = e.expression(field(statement, "condition")?)?;
    e.line(&format!("if {condition} then"));
    indented(e, field(statement, "then")?)?;
    let mut rest = statement.node("otherwise");
    while let Some(next) = rest.filter(|next| next.is("If")) {
        let condition = e.expression(field(next, "condition")?)?;
        e.line(&format!("else if {condition} then"));
        indented(e, field(next, "then")?)?;
        rest = next.node("otherwise");
    }
    if let Some(last) = rest.filter(|last| !last.nodes("statements").is_empty()) {
        e.line("else");
        indented(e, last)?;
    }
    Ok(())
}

impl EmitterDialect for Lean {
    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        let callee = expression.str("callee").unwrap_or_default();
        if io_expression(expression) {
            let include = Node::new("Boolean")
                .with("value", expression.flag("includeProgram").unwrap_or(false));
            let args = if expression.is("ProcessArguments") {
                vec![&include]
            } else {
                expression.nodes("arguments")
            };
            let written = call(e, callee, &args, 0.0)?;
            return Ok(
                if crate::meta::io::result(&expression.kind) == Some("nothing") {
                    written
                } else {
                    format!("(← {written})")
                },
            );
        }
        match expression.kind.as_str() {
            "Call" | "CollectionCall" => {
                let lift = expression.str("type").is_some_and(|ty| ty != "nothing")
                    && (expression.is("CollectionCall")
                        || e.state::<Writing>().io_functions.contains(callee));
                let written = call(
                    e,
                    callee,
                    &expression.nodes("arguments"),
                    if lift { 0.0 } else { parent },
                )?;
                Ok(if lift {
                    format!("(← {written})")
                } else {
                    written
                })
            }
            "ArrayLiteral" => Ok(format!(
                "#[{}]",
                expression
                    .nodes("elements")
                    .iter()
                    .map(|element| e
                        .array_value(element, expression.str("type") == Some("array<real>")))
                    .collect::<Result<Vec<_>>>()?
                    .join(", ")
            )),
            "NewArray" => {
                let length = natural(e, field(expression, "length")?, 8.0)?;
                let fill = field(expression, "fill")?;
                let converted = crate::formal::numbers::real_value(
                    fill,
                    if expression.str("type") == Some("array<real>") {
                        "real"
                    } else {
                        ""
                    },
                    &e.syntax,
                );
                let fill = e.expression_in(converted.as_ref().unwrap_or(fill), 8.0)?;
                Ok(applied(format!("Array.replicate {length} {fill}"), parent))
            }
            "Index" => {
                let array = field(expression, "array")?.str("name").unwrap_or_default();
                let index = natural(e, field(expression, "index")?, 0.0)?;
                Ok(format!("{array}[{index}]!"))
            }
            "Length" => {
                let array = field(expression, "array")?.str("name").unwrap_or_default();
                Ok(applied(format!("Int.ofNat {array}.size"), parent))
            }
            _ => e.base_expression_in(expression, parent),
        }
    }

    fn binary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        let spelled = match expression.str("operator") {
            Some(operator @ ("and" | "or")) => {
                let right = field(expression, "right")?;
                if uses_io(right, &e.state::<Writing>().io_functions) {
                    // Keep both lifts inside their actions and coerce propositions to Bool.
                    let action = if operator == "and" { "andM" } else { "orM" };
                    let left = e.expression(field(expression, "left")?)?;
                    let right = e.expression(right)?;
                    return Ok(format!(
                        "(← _root_.{action} (do return ({left} : Bool)) (do return ({right} : Bool)))"
                    ));
                }
                return e.base_binary(expression, parent);
            }
            Some("power") if expression.str("type") == Some("real") => {
                let callee = library_spellings("library-power", "call", Some("lean"))
                    .first()
                    .copied()
                    .ok_or_else(|| GrammarError::new("Missing Lean power spelling"))?;
                let promote = |operand: &Node| {
                    (operand.str("type") == Some("integer")).then(|| {
                        Node::new("ToReal")
                            .with("operand", operand.clone())
                            .with("type", "real")
                    })
                };
                let left = field(expression, "left")?;
                let right = field(expression, "right")?;
                let base = promote(left);
                let exponent = promote(right);
                return call(
                    e,
                    callee,
                    &[
                        base.as_ref().unwrap_or(left),
                        exponent.as_ref().unwrap_or(right),
                    ],
                    parent,
                );
            }
            Some("divide") => "Int.tdiv",
            Some("remainder") => "Int.tmod",
            _ => return e.base_binary(expression, parent),
        };
        let left = field(expression, "left")?;
        let right = field(expression, "right")?;
        call(e, spelled, &[left, right], parent)
    }

    /// s!"text {value}": a brace in the text is escaped.
    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let mut written = String::new();
        for part in parts {
            if part.is("Text") {
                let value = e.escape(part.str("value").unwrap_or_default(), Format::None);
                written.push_str(&value.replace('{', "\\{"));
            } else {
                written.push_str(&format!("{{{}}}", lean_printed(e, part, 0.0)?));
            }
        }
        Ok(format!("s!\"{written}\""))
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        match statement.kind.as_str() {
            "Print" => {
                let printer = if statement.flag("newline") == Some(true) {
                    "println"
                } else {
                    "print"
                };
                let value = lean_printed(e, field(statement, "value")?, 8.0)?;
                e.line(&format!("IO.{printer} {value}"));
            }
            "PrintError" => {
                let value = field(statement, "value")?;
                if !value.is("Text") {
                    return Err(GrammarError::new(
                        "Lean standard error requires literal text",
                    ));
                }
                let method = if statement.flag("newline") == Some(true) {
                    "eprintln"
                } else {
                    "eprint"
                };
                let value = e.expression(value)?;
                e.line(&format!("_root_.IO.{method} {value}"));
            }
            "Evaluate" => {
                // A value nobody reads is bound to _.
                let expression = field(statement, "expression")?;
                let written = e.expression(expression)?;
                if expression.str("type").is_some_and(|kind| kind != "nothing") {
                    e.line(&format!("let _ := {written}"));
                } else {
                    e.line(&written);
                }
            }
            "Return" => {
                let line = match statement.node("value") {
                    Some(value) => format!("return {}", e.expression(value)?),
                    None => "return".to_owned(),
                };
                e.line(&line);
            }
            "Declaration" => {
                let line = declaration(e, statement)?;
                e.line(&line);
            }
            "Assignment" => {
                let variable = statement.str("name").unwrap_or_default();
                let value = e.expression(field(statement, "value")?)?;
                e.line(&format!("{variable} := {value}"));
            }
            "IndexAssignment" => {
                let array = statement.str("name").unwrap_or_default();
                let index = natural(e, field(statement, "index")?, 8.0)?;
                let value = field(statement, "value")?;
                let converted = crate::formal::numbers::real_value(
                    value,
                    statement.str("type").unwrap_or_default(),
                    &e.syntax,
                );
                let value = e.expression_in(converted.as_ref().unwrap_or(value), 8.0)?;
                e.line(&format!("{array} := {array}.set! {index} {value}"));
            }
            "If" => if_chain(e, statement)?,
            "While" => {
                let condition = e.expression(field(statement, "condition")?)?;
                e.line(&format!("while {condition} do"));
                indented(e, field(statement, "body")?)?;
            }
            "CountingLoop" => {
                let variable = statement.str("variable").unwrap_or_default();
                let start = e.expression(field(statement, "start")?)?;
                let end = e.expression(field(statement, "end")?)?;
                e.line(&format!("for {variable} in ({start} : Int)...<{end} do"));
                indented(e, field(statement, "body")?)?;
            }
            _ => e.base_statement(statement)?,
        }
        Ok(())
    }

    fn signature(&self, e: &mut Emitter, item: &Node) -> String {
        let parameters = item.nodes("parameters");
        let list = if parameters.is_empty() {
            "(_ : Unit)".to_owned()
        } else {
            parameters
                .iter()
                .map(|parameter| {
                    let kind = e.type_name(parameter.str("type").unwrap_or_default());
                    format!("({} : {kind})", parameter.str("name").unwrap_or_default())
                })
                .collect::<Vec<_>>()
                .join(" ")
        };
        let function_name = item.str("name").unwrap_or_default();
        if is_procedure(item) {
            format!("partial def {function_name} {list} : IO Unit := do")
        } else {
            let returns = e.type_name(item.str("returnType").unwrap_or_default());
            if e.state::<Writing>().io_functions.contains(function_name) {
                let returns = if returns.contains(' ') {
                    format!("({returns})")
                } else {
                    returns
                };
                format!("partial def {function_name} {list} : IO {returns} := do")
            } else {
                format!("partial def {function_name} {list} : {returns} := Id.run do")
            }
        }
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        let signature = e.signature(item);
        e.line(&signature);
        let body = field(item, "body")?;
        indented(e, body)?;
        if !is_procedure(item) && !always_returns(body) {
            e.depth += 1;
            e.line("return default");
            e.depth -= 1;
        }
        Ok(())
    }

    /// Functions that call a function defined after them are one mutual
    /// group.
    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        e.unit = "  ";
        let state = e.state::<Writing>();
        state.mutual = !later_calls(&program.node_list("functions")).is_empty();
        state.io_functions = effectful_functions(program);
        walk(program, |node| {
            state.process_arguments |= node.is("ProcessArguments")
        });
        e.base_program(program)
    }

    fn main(&self, e: &mut Emitter, program: &Node) -> Result<()> {
        if e.state::<Writing>().mutual {
            // The group opens above the first function and its comments and
            // closes after the last function, before the blank line.
            e.lines.insert(0, "mutual".to_owned());
            let last = e.lines.len() - 1;
            e.lines.insert(last, "end".to_owned());
        }
        e.comments(program, "mainComments");
        let main = field(program, "main")?;
        if e.state::<Writing>().process_arguments {
            let used = crate::meta::for_each::used_names(main, &[]);
            let mut args = "utArguments".to_owned();
            while used.contains(&args) {
                args.push('_');
            }
            let result = if main.str("returnType") == Some("integer") {
                "UInt32"
            } else {
                "Unit"
            };
            e.line(&format!(
                "def main ({args} : List String) : IO {result} := do"
            ));
            e.depth += 1;
            e.line(&format!("CommonLibrary.setProcessArguments {args}"));
            e.depth -= 1;
        } else {
            e.line("def main : IO Unit := do");
        }
        indented(e, main)
    }
}
