use super::{Emitter, EmitterDialect, Parsed, Parser, ParserDialect, Result};
use crate::meta::{Node, Value};

pub(super) struct Ruby;

fn is_statement(value: &Value) -> bool {
    value
        .as_node()
        .is_some_and(|node| !matches!(node.kind.as_str(), "Comment" | "Blank"))
}

impl EmitterDialect for Ruby {
    fn function_definition(&self, e: &mut Emitter, method: &Node) -> Result<()> {
        if let Some(body) = method.node("body")
            && let Some(Value::List(statements)) = body.get("statements")
            && statements
                .iter()
                .rfind(|value| is_statement(value))
                .and_then(Value::as_node)
                .is_some_and(|tail| tail.is("Evaluate"))
        {
            let mut method = method.clone();
            let mut body = body.clone();
            let mut statements = statements.clone();
            statements.push(Value::Node(
                Node::new("Evaluate").with("expression", Node::new("Name").with("name", "nil")),
            ));
            body.set("statements", Value::List(statements));
            method.set("body", body);
            return e.base_function_definition(&method);
        }
        e.base_function_definition(method)
    }
}

impl ParserDialect for Ruby {
    fn function_definition(&self, p: &mut Parser) -> Parsed {
        let mut method = p.base_function_definition()?;
        if let Some(Value::Node(body)) = method.fields.get_mut("body")
            && let Some(Value::List(statements)) = body.fields.get_mut("statements")
            && let Some(index) = statements.iter().rposition(is_statement)
            && let Value::Node(tail) = &mut statements[index]
            && tail.is("Evaluate")
            && !tail.node("expression").is_some_and(|expression| {
                // Kernel's output calls already print and return nil.
                expression.is("Call") && matches!(expression.str("callee"), Some("puts" | "print"))
            })
            && let Some(value) = tail.remove("expression")
        {
            if value.as_node().is_some_and(|node| {
                node.is("Name") && node.str("name").is_some_and(|name| name == "nil")
            }) {
                // A final nil leaves a method without a result.
                statements.remove(index);
            } else {
                tail.kind = "Return".into();
                tail.set("value", value);
            }
        }
        Ok(method)
    }
}
