//! Scala's Breaks throws a token caught by its own enclosing breakable.

use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Result, field};
use crate::formal::lexer::TokenType;
use crate::formal::parser::{Parsed, Parser};
use crate::meta::for_each::used_names;
use crate::meta::loop_control::current_loop_control;
use crate::meta::tree::walk;
use crate::meta::{GrammarError, Node, Value};
use std::collections::HashSet;

const LOCAL: &[&str] = &["_root_", ".", "scala", ".", "Predef", ".", "locally", "{"];
const ALLOCATE: &[&str] = &[
    "=", "new", "_root_", ".", "scala", ".", "util", ".", "control", ".", "Breaks",
];

pub(crate) struct Scala;

fn is_loop(statement: &Node) -> bool {
    matches!(
        statement.kind.as_str(),
        "While" | "CountingLoop" | "ForEach"
    )
}

fn is_break(statement: &Node) -> bool {
    statement.is("LoopControl") && statement.str("action") == Some("break")
}

fn branch_fields(statement: &Node) -> &'static [&'static str] {
    match statement.kind.as_str() {
        "Block" | "Statements" => &["statements"],
        "If" => &["then", "otherwise"],
        _ => &[],
    }
}

fn restore_breaks_in(value: &mut Value, callee: &str) -> usize {
    match value {
        Value::Node(node) => restore_breaks(node, callee),
        Value::List(items) => items
            .iter_mut()
            .map(|item| restore_breaks_in(item, callee))
            .sum(),
        _ => 0,
    }
}

fn restore_breaks(statement: &mut Node, callee: &str) -> usize {
    if statement.is("Evaluate")
        && let Some(expression) = statement.node("expression")
        && expression.is("Call")
        && expression.str("callee") == Some(callee)
        && expression.nodes("arguments").is_empty()
    {
        statement.kind = "LoopControl".into();
        statement.fields.remove("expression");
        statement.set("action", "break");
        return 1;
    }
    let mut count = 0;
    for key in branch_fields(statement) {
        if let Some(value) = statement.fields.get_mut(*key) {
            count += restore_breaks_in(value, callee);
        }
    }
    count
}

impl ParserDialect for Scala {
    fn statement(&self, p: &mut Parser) -> Parsed {
        if !LOCAL
            .iter()
            .enumerate()
            .all(|(offset, word)| p.is_at(word, offset))
        {
            return p.base_statement();
        }
        let start = p.position;
        p.position += LOCAL.len();
        p.skip_separators();
        if !p.is("val")
            || p.kind(1) != TokenType::Name
            || !ALLOCATE
                .iter()
                .enumerate()
                .all(|(offset, word)| p.is_at(word, offset + 2))
        {
            p.position = start;
            return p.base_statement();
        }
        p.expect("val")?;
        let binding = p.expect_name()?;
        for word in ALLOCATE {
            p.expect(word)?;
        }
        if p.accept("(") {
            p.expect(")")?;
        }
        p.skip_separators();
        for word in [binding.as_str(), ".", "breakable", "{"] {
            p.expect(word)?;
        }
        p.skip_separators();
        let start = p.position;
        if !p.is("while") && !p.is("for") {
            return Err(GrammarError::syntax(
                "Expected one loop in Scala breakable block",
                p.current().line,
            ));
        }
        let mut statement = p.statement()?;
        if !is_loop(&statement) {
            return Err(GrammarError::syntax(
                "Expected one loop in Scala breakable block",
                p.current().line,
            ));
        }
        let references = p.tokens[start..p.position]
            .iter()
            .filter(|token| token.kind == TokenType::Name && token.value == binding)
            .count();
        let restored = statement.fields.get_mut("body").map_or(0, |value| {
            restore_breaks_in(value, &format!("{binding}.break"))
        });
        if restored == 0 || references != restored {
            return Err(GrammarError::syntax(
                "Scala Breaks binding is used outside an owned loop exit",
                p.current().line,
            ));
        }
        p.skip_separators();
        p.expect("}")?;
        p.skip_separators();
        p.expect("}")?;
        Ok(statement)
    }
}

// Only ordinary branches preserve the transfer. A handler can catch the throwable.
fn has_protected_break_in(value: &Value) -> bool {
    match value {
        Value::Node(node) => has_protected_break(node),
        Value::List(items) => items.iter().any(has_protected_break_in),
        _ => false,
    }
}

fn has_protected_break(statement: &Node) -> bool {
    let branches = branch_fields(statement);
    if branches.is_empty() {
        return !is_break(statement) && current_loop_control(statement, "break").is_some();
    }
    branches
        .iter()
        .filter_map(|field| statement.get(field))
        .any(has_protected_break_in)
}

#[derive(Default)]
struct LoopExits {
    names: HashSet<String>,
    index: usize,
    active: Option<String>,
}

impl LoopExits {
    fn fresh_binding(&mut self) -> String {
        loop {
            self.index += 1;
            let binding = format!("utLoopExit{}", self.index);
            if !self.names.contains(&binding) {
                return binding;
            }
        }
    }
}

impl EmitterDialect for Scala {
    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let mut names = used_names(program, &[]);
        walk(program, |node| {
            if let Some(callee) = node.str("callee") {
                names.extend(callee.split('.').next().map(str::to_owned));
            }
        });
        *e.state::<LoopExits>() = LoopExits {
            names,
            ..Default::default()
        };
        e.base_program(program)
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        if is_break(statement)
            && let Some(binding) = &e.state::<LoopExits>().active
        {
            let transfer = format!("{binding}.break()");
            e.line(&transfer);
            return Ok(());
        }
        if !is_loop(statement) {
            return e.base_statement(statement);
        }
        let body = field(statement, "body")?;
        if current_loop_control(body, "break").is_none() {
            return e.base_statement(statement);
        }
        if has_protected_break(body) {
            return Err(GrammarError::new(
                "Cannot emit Scala loop exit inside a protected statement",
            ));
        }
        let binding = e.state::<LoopExits>().fresh_binding();
        e.open_block("_root_.scala.Predef.locally");
        e.line(&format!(
            "val {binding} = new _root_.scala.util.control.Breaks"
        ));
        e.open_block(&format!("{binding}.breakable"));
        let previous = e.state::<LoopExits>().active.replace(binding);
        let result = e.base_statement(statement);
        e.state::<LoopExits>().active = previous;
        result?;
        e.close_block();
        e.close_block();
        Ok(())
    }
}
