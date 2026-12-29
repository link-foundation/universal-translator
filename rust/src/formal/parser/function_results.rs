//! Destructure one homogeneous result array after the original call.
//! Reject uses that could observe or mutate the tuple representation.
use super::{Parsed, Parser};
use crate::formal::lexer::{InterpolationStyle, TokenType};
use crate::meta::{GrammarError, Node, walk};
use std::collections::HashMap;

#[derive(Default)]
pub(super) struct Scope {
    expected: Option<usize>,
    packed: bool,
}

struct Signature {
    arity: usize,
    size: usize,
    restricted: bool,
    uses: usize,
}

#[derive(Default)]
struct Results {
    scope: Option<Scope>,
    functions: HashMap<String, Signature>,
    index: usize,
}

impl Parser {
    fn invalid_result(&self) -> GrammarError {
        GrammarError::syntax(
            "Unsupported multiple result binding or arity",
            self.current().line,
        )
    }

    pub(super) fn begin_results(&mut self) -> Option<Scope> {
        self.state::<Results>().scope.replace(Scope::default())
    }

    pub(super) fn rattle_entry_type(&mut self) -> Parsed<Option<String>> {
        let line = self.current().line;
        let ty = self.type_expression()?;
        let compact = ty.as_deref().unwrap_or_default().replace(' ', "");
        if matches!(
            compact.as_str(),
            "source:ExitCode" | "source:std::process::ExitCode"
        ) {
            return Ok(Some(compact));
        }
        if let Some(path) = compact.strip_prefix("source:") {
            let name = path.strip_prefix("std::").unwrap_or(path);
            if ["io::Result<", "result::Result<", "Result<"]
                .iter()
                .any(|prefix| {
                    name.strip_prefix(*prefix)
                        .is_some_and(|rest| rest.len() > 1 && rest.ends_with('>'))
                })
            {
                return Ok(ty);
            }
        }
        Err(GrammarError::syntax(
            "Rattle main must return u8, ExitCode or Result",
            line,
        ))
    }

    pub(super) fn result_type(&mut self) -> Parsed<Option<String>> {
        let integer = if self.syntax.id == "go" { "int" } else { "i64" };
        if !matches!(self.syntax.id, "go" | "rust")
            || !self.is("(")
            || !self.is_at(integer, 1)
            || !self.is_at(",", 2)
        {
            return self.type_expression();
        }
        self.expect("(")?;
        let mut count = 0;
        loop {
            self.expect(integer)?;
            count += 1;
            if !self.accept(",") {
                break;
            }
        }
        self.expect(")")?;
        self.state::<Results>().scope.as_mut().unwrap().expected = Some(count);
        Ok(Some("array".into()))
    }

    pub(super) fn result_value(&mut self) -> Parsed {
        let Some(scope) = self.state.get::<Results>().and_then(|r| r.scope.as_ref()) else {
            return self.expression();
        };
        let expected = scope.expected;
        let wrapped = self.syntax.id == "rust" && expected.is_some();
        if wrapped {
            self.expect("(")?;
        }
        let first = self.expression()?;
        if !(wrapped || matches!(self.syntax.id, "python" | "go") && self.is(",")) {
            return Ok(first);
        }
        let mut elements = vec![first];
        while self.accept(",") {
            elements.push(self.expression()?);
        }
        if wrapped {
            self.expect(")")?;
        }
        let python = self.syntax.id == "python";
        let scope = self.state::<Results>().scope.as_mut().unwrap();
        if scope.packed || elements.len() < 2 || (!python && expected != Some(elements.len())) {
            return Err(self.invalid_result());
        }
        scope.packed = true;
        Ok(Node::new("ArrayLiteral").with("elements", elements))
    }

    pub(super) fn finish_results(
        &mut self,
        enclosing: Option<Scope>,
        id: &str,
        arity: usize,
        body: &Node,
    ) -> Parsed<()> {
        let scope = std::mem::replace(&mut self.state::<Results>().scope, enclosing).unwrap();
        if scope.expected.is_some() && !scope.packed {
            return Err(self.invalid_result());
        }
        if !scope.packed && !matches!(self.syntax.id, "javascript" | "typescript" | "python") {
            return Ok(());
        }
        let literal = body
            .nodes("statements")
            .last()
            .copied()
            .filter(|s| s.is("Return"))
            .and_then(|s| s.node("value"))
            .filter(|v| v.is("ArrayLiteral"));
        let Some(literal) = literal else {
            return if scope.packed {
                Err(self.invalid_result())
            } else {
                Ok(())
            };
        };
        let mut returns = 0;
        walk(body, |item| {
            if item.is("Return") {
                returns += 1;
            }
        });
        if returns != 1 {
            return if scope.packed {
                Err(self.invalid_result())
            } else {
                Ok(())
            };
        }
        let results = self.state::<Results>();
        if results.functions.get(id).is_some_and(|s| s.restricted) {
            return Err(self.invalid_result());
        }
        results.functions.insert(
            id.to_owned(),
            Signature {
                arity,
                size: literal.nodes("elements").len(),
                restricted: scope.packed,
                uses: 1,
            },
        );
        Ok(())
    }

    pub(super) fn unpack_call(&mut self, size: usize) -> Parsed<Option<(Node, String)>> {
        if self.kind(0) != TokenType::Name
            || self
                .closing_parenthesis(1)
                .is_none_or(|end| !self.return_boundary(end + 1))
        {
            return Ok(None);
        }
        let id = self.value(0).to_owned();
        let value = self.expression()?;
        let results = self.state::<Results>();
        let Some(spec) = results.functions.get_mut(&id) else {
            return Err(self.invalid_result());
        };
        if spec.size != size || !value.is("Call") || value.nodes("arguments").len() != spec.arity {
            return Err(self.invalid_result());
        }
        spec.restricted = true;
        spec.uses += 1;
        results.index += 1;
        let index = results.index;
        let local = self.private_binding_name("utpair", index);
        let statement = Node::new("Declaration")
            .with("name", local.clone())
            .with("value", value)
            .with("mutable", false);
        Ok(Some((statement, local)))
    }

    pub(super) fn validate_results(&self) -> Parsed<()> {
        let Some(results) = self.state.get::<Results>() else {
            return Ok(());
        };
        let counts = results
            .functions
            .iter()
            .filter(|(_, s)| s.restricted)
            .map(|(id, s)| (id.as_str(), s.uses))
            .collect::<HashMap<_, _>>();
        self.validate_direct_calls(counts, Self::invalid_result)
    }

    // Rest arguments and tuple results both require a closed set of calls.
    pub(super) fn validate_direct_calls(
        &self,
        mut counts: HashMap<&str, usize>,
        invalid: fn(&Self) -> GrammarError,
    ) -> Parsed<()> {
        if counts.is_empty() {
            return Ok(());
        }
        for token in &self.tokens {
            if token.kind == TokenType::Text
                && token.style != InterpolationStyle::Plain
                && counts.keys().any(|&id| token.value.contains(id))
            {
                return Err(invalid(self));
            }
            if token.kind == TokenType::Name
                && let Some(count) = counts.get_mut(token.value.as_str())
            {
                *count = count.checked_sub(1).ok_or_else(|| invalid(self))?;
            }
        }
        Ok(())
    }
}
