//! Function-local lowering for C++ integer exceptions.
use super::cpp_constants::literal;
use super::emitter::{Emitter, Result, field};
use crate::meta::{GrammarError, Node, walk};
use crate::source_origins::inherit;
use std::collections::HashMap;

#[derive(Clone)]
pub(super) struct CExceptionTarget {
    payload: String,
    raised: String,
    dispatch: String,
}

fn int_handler(statement: &Node) -> Result<Option<&Node>> {
    let mut selected = None;
    for handler in statement.nodes("handlers") {
        match handler.str("cppType") {
            Some("int" | "...") => {
                selected.get_or_insert(handler);
            }
            Some("bool" | "char" | "double" | "float" | "long" | "short") => {}
            _ => {
                return Err(GrammarError::new(
                    "C exception lowering requires a known C++ catch type",
                ));
            }
        }
    }
    Ok(selected)
}

// Handler parameters are copies. A bare rethrow uses the original
// payload, even after an assignment to the catch parameter.
#[derive(Clone, Default)]
struct Scope<'a> {
    parameters: &'a [&'a Node],
    locals: HashMap<String, Node>,
    target: Option<(&'a Node, &'a Scope<'a>)>,
    caught: Option<&'a str>,
    active: Option<&'a Node>,
    depth: usize,
}

impl Scope<'_> {
    fn constant(&self, item: &Node, depth: usize) -> Option<Node> {
        if literal(item).is_some() {
            return Some(item.clone());
        }
        if item.is("Name") {
            return self.locals.get(item.str("name")?).cloned();
        }
        if !item.is("Binary") || item.str("type")? != "integer" || depth >= 32 {
            return None;
        }
        let a = literal(&self.constant(item.node("left")?, depth + 1)?)?;
        let b = literal(&self.constant(item.node("right")?, depth + 1)?)?;
        let value = match item.str("operator")? {
            "add" => a + b,
            "subtract" => a - b,
            "multiply" => a * b,
            _ => return None,
        };
        let result = crate::meta::number(value).with("type", "integer");
        literal(&result)?;
        Some(inherit(result, item))
    }

    fn local(&mut self, item: &Node) -> Option<()> {
        let name = item.str("name")?;
        if item.is("Assignment") {
            if item.str("operator")? != "=" || Some(name) != self.caught {
                return None;
            }
        } else if item.str("type")? != "integer" || self.locals.contains_key(name) {
            return None;
        }
        let value = self.constant(item.node("value")?, 0)?;
        self.locals.insert(name.to_owned(), value);
        Some(())
    }

    fn operand(&self, item: &Node) -> Option<Node> {
        self.constant(item, 0).or_else(|| {
            (item.is("Name")
                && self.parameters.iter().any(|p| {
                    p.str("name") == item.str("name")
                        && p.str("type") == Some("integer")
                        && p.get("cppType").is_none()
                }))
            .then(|| item.clone())
        })
    }

    fn comparison(&self, test: &Node) -> Option<Node> {
        if !test.is("Binary") {
            return None;
        }
        let left = self.operand(test.node("left")?)?;
        let right = self.operand(test.node("right")?)?;
        let operator = test.str("operator")?;
        if !matches!(
            operator,
            "equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual"
        ) {
            return None;
        }
        if left.is("Name") || right.is("Name") {
            return Some(test.clone().with("left", left).with("right", right));
        }
        let a = literal(&left)?;
        let b = literal(&right)?;
        let value = match operator {
            "equal" => a == b,
            "notEqual" => a != b,
            "less" => a < b,
            "lessOrEqual" => a <= b,
            "greater" => a > b,
            "greaterOrEqual" => a >= b,
            _ => return None,
        };
        Some(Node::new("Boolean").with("value", value))
    }

    fn attempt(&self, item: &Node, budget: &mut usize) -> Option<Vec<Node>> {
        if item.node("success").is_some() || item.node("finalizer").is_some() {
            return None;
        }
        let handler = int_handler(item).ok()?;
        let protected = Scope {
            target: handler.map(|h| (h, self)).or(self.target),
            caught: None,
            ..self.clone()
        };
        protected.transfer(item.node("body")?, budget)
    }

    fn dispatch(&self, item: &Node, budget: &mut usize) -> Option<Vec<Node>> {
        let payload = match item.node("value") {
            Some(value) if item.str("cppType") == Some("int") && literal(value).is_some() => value,
            Some(_) => return None,
            None => self.active?,
        };
        let (handler, outer) = self.target?;
        let mut scope = Scope {
            depth: self.depth,
            active: Some(payload),
            caught: handler.str("name"),
            ..outer.clone()
        };
        if let Some(name) = scope.caught {
            scope.locals.insert(name.to_owned(), payload.clone());
        }
        scope.transfer(handler.node("body")?, budget)
    }

    // Both arms of a retained guard must finish with a transfer. Without
    // an else the rest of the block is the false path.
    fn branch(&self, item: &Node, budget: &mut usize, output: &mut Vec<Node>) -> Option<Vec<Node>> {
        let condition = self.comparison(item.node("condition")?)?;
        let then = item.node("then")?;
        let otherwise = item.node("otherwise");
        if let Some(value) = condition.flag("value") {
            return match (value, otherwise) {
                (true, _) => self.transfer(then, budget),
                (false, Some(other)) => self.transfer(other, budget),
                (false, None) => Some(vec![]),
            };
        }
        let guard = item.clone().with("condition", condition).with(
            "then",
            then.clone()
                .with("statements", self.transfer(then, budget)?),
        );
        if let Some(other) = otherwise {
            let statements = self.transfer(other, budget)?;
            return Some(vec![
                guard.with("otherwise", other.clone().with("statements", statements)),
            ]);
        }
        output.push(guard);
        Some(vec![])
    }

    // The same handler may occur on multiple paths. Limit total expansion
    // and nesting and leave unsupported regions to the target diagnostic.
    fn transfer(&self, body: &Node, budget: &mut usize) -> Option<Vec<Node>> {
        if self.depth >= 32 || !body.is("Block") {
            return None;
        }
        let mut scope = Scope {
            depth: self.depth + 1,
            ..self.clone()
        };
        let mut output = Vec::new();
        for item in body.nodes("statements") {
            *budget = budget.checked_sub(1)?;
            let end = match item.kind.as_str() {
                "Declaration" | "Assignment" => {
                    scope.local(item)?;
                    continue;
                }
                "Blank" => continue,
                "Return" => vec![
                    item.clone()
                        .with("value", scope.constant(item.node("value")?, 0)?),
                ],
                "Try" => scope.attempt(item, budget)?,
                "Throw" => scope.dispatch(item, budget)?,
                "If" => scope.branch(item, budget, &mut output)?,
                _ => return None,
            };
            if !end.is_empty() {
                output.extend(end);
                return Some(output);
            }
        }
        None
    }
}

pub(super) fn caught_integer(body: &Node, parameters: &[&Node]) -> Option<Node> {
    if !body.nodes("statements").iter().any(|item| {
        item.is("Try")
            && item
                .nodes("handlers")
                .iter()
                .any(|handler| handler.str("cppType").is_some())
    }) {
        return None;
    }
    let scope = Scope {
        parameters,
        ..Scope::default()
    };
    let mut budget = 512;
    let statements = scope.transfer(body, &mut budget)?;
    Some(body.clone().with("statements", statements))
}

// A branch to the dispatch label leaves only scopes that hold scalar locals.
// C++ calls and objects would need separate exception and cleanup handling.
fn validate_protected_block(block: &Node) -> Result<()> {
    let mut forbidden = None;
    walk(block, |item| {
        let allowed = match item.kind.as_str() {
            "Declaration" => matches!(item.str("type"), Some("integer" | "boolean" | "real")),
            "Assignment" | "Binary" | "Blank" | "Block" | "Boolean" | "Catch" | "Comment"
            | "CountingLoop" | "Evaluate" | "If" | "Name" | "Number" | "Return" | "Throw"
            | "Try" | "Unary" | "While" => true,
            _ => false,
        };
        if !allowed && forbidden.is_none() {
            forbidden = Some(format!("C exception lowering cannot unwind {}", item.kind));
        }
    });
    forbidden.map_or(Ok(()), |message| Err(GrammarError::new(message)))
}

impl Emitter {
    pub(super) fn c_exception_statement(&mut self, statement: &Node) -> Result<()> {
        if statement.is("Try") {
            return self.c_try_statement(statement);
        }
        let target = self.exceptions.c_target.clone().ok_or_else(|| {
            GrammarError::new("C exception lowering requires a local matching handler")
        })?;
        let value = if let Some(value) = statement.node("value") {
            if statement.str("cppType") != Some("int") {
                return Err(GrammarError::new(
                    "C exception lowering requires a portable C++ int literal",
                ));
            }
            self.expression(value)?
        } else {
            self.exceptions
                .c_active
                .clone()
                .ok_or_else(|| GrammarError::new("C rethrow requires an active local exception"))?
        };
        self.line(&format!("{} = {value};", target.payload));
        self.line(&format!("{} = 1;", target.raised));
        self.line(&format!("goto {};", target.dispatch));
        Ok(())
    }

    fn c_try_statement(&mut self, statement: &Node) -> Result<()> {
        if statement.node("success").is_some() || statement.node("finalizer").is_some() {
            return Err(GrammarError::new(
                "C exception lowering requires explicit cleanup control flow",
            ));
        }
        let handler = int_handler(statement)?;
        let body = field(statement, "body")?;
        if self.exceptions.c_target.is_none() {
            validate_protected_block(body)?;
        }
        self.open_block("");
        if let Some(handler) = handler {
            let payload = self.fresh_exception_name("payload");
            let raised = self.fresh_exception_name("raised");
            let dispatch = self.fresh_exception_name("dispatch");
            self.line(&format!("int {payload} = 0;"));
            self.line(&format!("int {raised} = 0;"));
            self.open_block("");
            let outer_target = self.exceptions.c_target.replace(CExceptionTarget {
                payload: payload.clone(),
                raised: raised.clone(),
                dispatch: dispatch.clone(),
            });
            let result = self.body(body);
            self.exceptions.c_target = outer_target;
            result?;
            self.close_block();
            self.line(&format!("goto {dispatch};"));
            self.line(&format!("{dispatch}:"));
            self.open_block(&format!("if ({raised})"));
            if let Some(name) = handler.str("name") {
                self.line(&format!("int {name} = {payload};"));
            }
            let handler_body = field(handler, "body")?;
            let outer_active = self.exceptions.c_active.replace(payload);
            let result = self.body(handler_body);
            self.exceptions.c_active = outer_active;
            result?;
            self.close_block();
        } else {
            self.body(body)?;
        }
        self.close_block();
        Ok(())
    }
}
