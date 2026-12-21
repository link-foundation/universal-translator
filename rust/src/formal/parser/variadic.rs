//! Pack a read-only rest argument at direct calls. A single spread already
//! supplies the sequence, including when its length is only known at runtime.
use super::{Parsed, Parser};
use crate::formal::lexer::{InterpolationStyle, TokenType};
use crate::meta::{GrammarError, Node, name, walk};
use std::collections::HashMap;

struct Signature {
    uses: usize,
    element: Option<&'static str>,
}

#[derive(Default)]
struct Rest(HashMap<String, Signature>);

fn literal_type(item: &Node) -> Option<&'static str> {
    match item.kind.as_str() {
        "Text" => Some("text"),
        "Number"
            if item.str("type") == Some("real")
                || item.number("value").is_some_and(|x| x.fract() != 0.0) =>
        {
            Some("real")
        }
        "Number" => Some("integer"),
        _ => None,
    }
}

fn invalid_element(item: &Node) -> bool {
    matches!(
        item.kind.as_str(),
        "ArrayLiteral" | "NamedArgument" | "Lambda" | "BlockLambda" | "Boolean"
    ) || (item.is("Name")
        && matches!(
            item.str("name"),
            Some("True" | "False" | "true" | "false" | "None" | "null")
        ))
}

impl Parser {
    fn invalid_rest(&self) -> GrammarError {
        GrammarError::syntax(
            "Unsupported variadic binding or escape",
            self.current().line,
        )
    }

    fn rest_marker(&self) -> bool {
        let marker = if self.syntax.id == "python" {
            "*"
        } else {
            "..."
        };
        self.is_at(marker, if self.syntax.id == "go" { 2 } else { 1 })
    }

    pub(super) fn rest_parameter(&mut self, id: &str) -> Parsed<Option<String>> {
        if !matches!(self.syntax.id, "javascript" | "python" | "go")
            || !self.is("(")
            || !self.rest_marker()
        {
            return Ok(None);
        }
        let go = self.syntax.id == "go";
        self.position += if go { 1 } else { 2 };
        let param = self.expect_name()?;
        if go {
            self.expect("...")?;
            self.expect("int")?;
        }
        self.expect(")")?;
        let spec = Signature {
            uses: 1,
            element: go.then_some("integer"),
        };
        if param == id || self.state::<Rest>().0.insert(id.to_owned(), spec).is_some() {
            return Err(self.invalid_rest());
        }
        Ok(Some(param))
    }

    pub(super) fn direct_arguments(&mut self, expression: &Node) -> Parsed<Vec<Node>> {
        let Some(id) = expression.str("name").filter(|_| expression.is("Name")) else {
            return self.call_arguments();
        };
        if !self
            .state
            .get::<Rest>()
            .is_some_and(|rest| rest.0.contains_key(id))
        {
            return self.call_arguments();
        }
        self.state::<Rest>().0.get_mut(id).unwrap().uses += 1;
        if self.rest_marker() {
            let go = self.syntax.id == "go";
            self.position += if go { 1 } else { 2 };
            let source = self.expect_name()?;
            if go {
                self.expect("...")?;
            }
            self.expect(")")?;
            return Ok(vec![name(source)]);
        }
        let elements = self.call_arguments()?;
        let spec = self.state::<Rest>().0.get_mut(id).unwrap();
        for element in &elements {
            if invalid_element(element) {
                return Err(self.invalid_rest());
            }
            if let Some(kind) = literal_type(element)
                && *spec.element.get_or_insert(kind) != kind
            {
                return Err(self.invalid_rest());
            }
        }
        Ok(vec![Node::new("ArrayLiteral").with("elements", elements)])
    }

    // Only indexed reads and lengths are independent of whether the
    // spread retains the original array or supplies a fresh sequence.
    pub(super) fn check_rest_body(
        &self,
        param: Option<&str>,
        start: usize,
        body: &Node,
    ) -> Parsed<()> {
        let Some(param) = param else { return Ok(()) };
        let js = self.syntax.id == "javascript";
        let length = format!("{param}.length");
        let mut reads = 0;
        walk(body, |item| {
            if (item.is("Index") && item.node("array").is_some_and(|a| a.is_name(param)))
                || (js && item.is_name(&length))
                || (!js
                    && item.is("Call")
                    && item.str("callee") == Some("len")
                    && matches!(item.nodes("arguments").as_slice(), [value] if value.is_name(param)))
            {
                reads += 1;
            }
        });
        for token in &self.tokens[start..self.position] {
            if token.kind == TokenType::Name && token.value == param {
                reads -= 1;
            }
            if token.kind == TokenType::Text
                && token.style != InterpolationStyle::Plain
                && token.value.contains(param)
            {
                return Err(self.invalid_rest());
            }
        }
        if reads != 0 {
            return Err(self.invalid_rest());
        }
        Ok(())
    }

    pub(super) fn validate_rest_calls(&self) -> Parsed<()> {
        if let Some(rest) = self.state.get::<Rest>() {
            let counts = rest
                .0
                .iter()
                .map(|(id, spec)| (id.as_str(), spec.uses))
                .collect();
            self.validate_direct_calls(counts, Self::invalid_rest)?;
        }
        Ok(())
    }
}
