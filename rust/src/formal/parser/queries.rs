//! Comprehensions, LINQ clauses and expression lambdas retain their scopes.
use super::{Parsed, Parser};
use crate::formal::lexer::TokenType;
use crate::meta::queries::{query, rewrite_free, row_members};
use crate::meta::{Node, name, walk};

fn pure(expression: &Node) -> bool {
    let mut result = true;
    walk(expression, |current| {
        if ![
            "Number",
            "Text",
            "Boolean",
            "Name",
            "Index",
            "Binary",
            "Unary",
            "ArrayLiteral",
        ]
        .contains(&current.kind.as_str())
        {
            result = false;
        }
    });
    result
}

pub(super) fn query_call(expression: Node) -> Node {
    if !expression.is("Call") {
        return expression;
    }
    let Some((receiver, method)) = expression
        .str("callee")
        .and_then(|callee| callee.rsplit_once('.'))
    else {
        return expression;
    };
    let mut arguments = expression.node_list("arguments");
    let source = if receiver.is_empty() {
        if arguments.is_empty() {
            return expression;
        }
        arguments.remove(0)
    } else {
        name(receiver)
    };
    let source = query_call(source);
    if ["ToArray", "AsEnumerable"].contains(&method) && arguments.is_empty() && source.is("Query") {
        return source.with("eager", method == "ToArray");
    }
    if !["filter", "map"].contains(&method) || arguments.len() != 1 || !arguments[0].is("Lambda") {
        return expression;
    }
    let lambda = &arguments[0];
    let parameters = lambda.texts("parameters");
    if parameters.len() != 1 {
        return expression;
    }
    let variable = &parameters[0];
    let Some(body) = lambda.node("body") else {
        return expression;
    };
    let body = row_members(body.clone(), variable);
    if method == "filter" {
        return query(source, variable, name(variable), Some(body), true);
    }
    let range = source.str("variable").unwrap_or_default().to_owned();
    let identity = source
        .node("projection")
        .is_some_and(|p| p.is("Name") && p.str("name") == Some(&range));
    if !source.is("Query")
        || !identity
        || !source.node("condition").is_some_and(pure)
        || !pure(&body)
    {
        return query(source, variable, body, None, true);
    }
    let projection = rewrite_free(body, variable, &mut |current| {
        if current.is("Name") && current.str("name") == Some(variable) {
            name(&range)
        } else {
            current
        }
    });
    source.with("projection", projection)
}

impl Parser {
    fn linq_projection(&mut self) -> Parsed {
        let initializer = ["new", "object", "[", "]", "{"];
        if initializer
            .iter()
            .enumerate()
            .all(|(i, token)| self.is_at(token, i))
        {
            self.position += initializer.len();
            return Ok(Node::new("ArrayLiteral").with("elements", self.element_list("}")?));
        }
        self.expression()
    }

    pub(super) fn query_primary(&mut self) -> Parsed<Option<Node>> {
        if self.syntax.id == "csharp" && self.is("from") && self.is_at("in", 2) {
            self.position += 1;
            let variable = self.expect_name()?;
            self.expect("in")?;
            let source = self.expression()?;
            let condition = if self.accept("where") {
                Some(self.expression()?)
            } else {
                None
            };
            self.expect("select")?;
            let projection = self.linq_projection()?;
            return Ok(Some(query(
                source,
                &variable,
                row_members(projection, &variable),
                condition.map(|c| row_members(c, &variable)),
                false,
            )));
        }
        if self.syntax.id == "python" && (self.is("(") || self.is("[")) {
            let eager = self.is("[");
            let closing = if eager { "]" } else { ")" };
            if self.contains_for(closing) {
                self.position += 1;
                let projection = self.expression()?;
                self.expect("for")?;
                let variable = self.expect_name()?;
                self.expect("in")?;
                let source = self.expression()?;
                let condition = if self.accept("if") {
                    Some(self.expression()?)
                } else {
                    None
                };
                self.expect(closing)?;
                return Ok(Some(query(
                    source,
                    &variable,
                    row_members(projection, &variable),
                    condition.map(|c| row_members(c, &variable)),
                    eager,
                )));
            }
        }
        Ok(None)
    }

    fn contains_for(&self, closing: &str) -> bool {
        let mut depth = 0i64;
        for token in self.tokens.iter().skip(self.position + 1) {
            if token.kind == TokenType::End || (depth == 0 && token.value == closing) {
                return false;
            }
            if depth == 0 && token.value == "for" {
                return true;
            }
            if ["(", "[", "{"].contains(&token.value.as_str()) {
                depth += 1;
            } else if [")", "]", "}"].contains(&token.value.as_str()) {
                depth -= 1;
            }
        }
        false
    }

    pub(super) fn query_lambda(&mut self) -> Parsed<Option<Node>> {
        let language = self.syntax.id;
        if language == "python" && self.accept("lambda") {
            let mut parameters = Vec::new();
            while !self.is(":") {
                parameters.push(self.expect_name()?);
                if !self.accept(",") {
                    break;
                }
            }
            self.expect(":")?;
            return Ok(Some(
                Node::new("Lambda")
                    .with("parameters", parameters)
                    .with("body", self.expression()?),
            ));
        }
        let closing = self
            .closing_parenthesis(0)
            .filter(|closing| self.is_at("=>", closing + 1));
        let plain = self.kind(0) == TokenType::Name && self.is_at("=>", 1);
        let arrow = matches!(language, "javascript" | "typescript");
        if !(arrow && (closing.is_some() || plain) || language == "csharp" && closing == Some(1)) {
            return Ok(None);
        }
        let parameters = if closing.is_some() {
            self.parameter_list()?
        } else {
            vec![Node::new("Parameter").with("name", self.expect_name()?)]
        };
        self.expect("=>")?;
        let names = parameters
            .iter()
            .filter_map(|p| p.str("name").map(str::to_owned))
            .collect::<Vec<_>>();
        let hints = parameters
            .iter()
            .map(|p| p.str("type").unwrap_or_default().into())
            .collect::<Vec<String>>();
        let statements = arrow && self.is("{");
        let body = if statements {
            self.block()?
        } else {
            self.expression()?
        };
        Ok(Some(
            Node::new(if statements { "BlockLambda" } else { "Lambda" })
                .with("parameters", names)
                .with_opt(
                    "parameterTypes",
                    hints.iter().any(|hint| !hint.is_empty()).then_some(hints),
                )
                .with("body", body),
        ))
    }
}
