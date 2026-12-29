use super::{Parsed, Parser};
use crate::meta::ontology::library_spellings;
use crate::meta::{GrammarError, Node, name};

impl Parser {
    pub(super) fn question_suffix(&mut self, expression: Node) -> Parsed {
        if self.syntax.id == "python" && self.accept("?") {
            self.expect("?")?;
            if !expression.is("Name") {
                return Err(GrammarError::syntax(
                    "Detailed inspection requires an entity name",
                    self.current().line,
                ));
            }
            return Ok(Node::new("Question")
                .with("aspect", "details")
                .with("subject", expression));
        }
        Ok(expression)
    }

    // Assignment is a unit-valued expression. The statement reader owns the semicolon.
    pub(super) fn native_update(&mut self, target: Node) -> Parsed {
        if self.kind(0) != super::TokenType::Symbol
            || !crate::formal::rattle_contracts::closure_write(self.value(0))
            || !matches!(
                target.kind.as_str(),
                "RattleDeref" | "RattleProjection" | "Index" | "Method" | "Name" | "RattleTuple"
            )
        {
            return Ok(target);
        }
        let operator = self.next_value()?;
        self.skip_newlines();
        Ok(Node::new("RattleUpdate")
            .with("target", target)
            .with("operator", operator)
            .with("value", self.expression()?))
    }

    pub(super) fn property_assignment(&mut self, expression: Node) -> Parsed {
        let (object, property) = if expression.is("Name") {
            let Some((object, property)) = expression
                .str("name")
                .and_then(|value| value.rsplit_once('.'))
            else {
                return Err(GrammarError::syntax(
                    "Expected an assignable property",
                    self.current().line,
                ));
            };
            (name(object), property.to_owned())
        } else if expression.is("Method") {
            (
                expression
                    .node("receiver")
                    .cloned()
                    .ok_or_else(|| GrammarError::new("A property needs an object"))?,
                expression.str("name").unwrap_or_default().to_owned(),
            )
        } else {
            return Err(GrammarError::syntax(
                "Expected an assignable property",
                self.current().line,
            ));
        };
        let value = self.expression()?;
        self.end_statement()?;
        let member = "library-documentation-write";
        let language = self.syntax.family.unwrap_or(self.syntax.id);
        let mut statement = Node::new("PropertyAssignment");
        if library_spellings(member, "property", Some(language)).contains(&property.as_str()) {
            statement.set("library", member);
            statement.set(
                "sourceMember",
                format!("{}.{property}", object.str("name").unwrap_or_default()),
            );
        }
        Ok(statement
            .with("object", object)
            .with("property", property)
            .with("value", value))
    }
}
