use super::{Parsed, Parser, ParserDialect};
use crate::meta::Value;

pub(super) struct Ruby;

impl ParserDialect for Ruby {
    fn function_definition(&self, p: &mut Parser) -> Parsed {
        let mut method = p.base_function_definition()?;
        if let Some(Value::Node(body)) = method.fields.get_mut("body")
            && let Some(Value::List(statements)) = body.fields.get_mut("statements")
            && let Some(Value::Node(tail)) = statements.last_mut()
            && tail.is("Evaluate")
            && let Some(value) = tail.remove("expression")
        {
            tail.kind = "Return".into();
            tail.set("value", value);
        }
        Ok(method)
    }
}
