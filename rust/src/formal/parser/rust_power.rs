//! The unary reader already consumed width casts. Verify both original
//! token spans before reinterpreting a method as numeric exponentiation.
use super::{GrammarError, Node, Parsed, Parser, Token, TokenType, binary};

fn grouped(tokens: &[Token]) -> bool {
    if tokens.first().is_none_or(|t| t.value != "(") {
        return false;
    }
    let mut depth = 0;
    for (index, token) in tokens.iter().enumerate() {
        if token.kind != TokenType::Symbol {
            continue;
        }
        match token.value.as_str() {
            "(" => depth += 1,
            ")" => {
                depth -= 1;
                if depth == 0 {
                    return index + 1 == tokens.len();
                }
            }
            _ => {}
        }
    }
    false
}

fn power_operand<'a>(value: &'a Node, target: &str) -> &'a Node {
    if value.is("RattleNumericCast") && value.str("castType") == Some(target) {
        return value.node("operand").unwrap_or(value);
    }
    value
}

fn cast(tokens: &[Token], value: &Node, ty: &str) -> bool {
    let [open, inner @ .., keyword, target, close] = tokens else {
        return false;
    };
    if inner.is_empty()
        || open.value != "("
        || keyword.value != "as"
        || target.value != ty
        || close.value != ")"
        || matches!(
            value.kind.as_str(),
            "Text" | "Boolean" | "ArrayLiteral" | "NamedArgument"
        )
    {
        return false;
    }
    // In a + b as f64 only b is converted.
    !value.is("Binary") || value.str("operator") == Some("power") || grouped(inner)
}

fn unsigned_exponent(value: &Node) -> bool {
    value.is("Number")
        && value.str("type") != Some("real")
        && value
            .number("value")
            .is_some_and(|n| n.fract() == 0.0 && (0.0..=f64::from(u32::MAX)).contains(&n))
}

impl Parser {
    // (value.field)(arg) calls a stored function. Without the parentheses
    // Rust looks up a method instead. Simple dotted names are flattened.
    pub(super) fn callable_field(&self, callee: &Node) -> Option<Node> {
        if !matches!(self.syntax.id, "rust" | "rattle")
            || self.tokens.get(self.position.checked_sub(1)?)?.value != ")"
        {
            return None;
        }
        let (object, field) = if callee.is("Method") {
            (callee.node("receiver")?.clone(), callee.str("name")?)
        } else if callee.is("Name") {
            let (parent, field) = callee.str("name")?.rsplit_once('.')?;
            (super::name(parent), field)
        } else {
            return None;
        };
        Some(
            Node::new("RattleProjection")
                .with("object", object)
                .with("name", field),
        )
    }

    // pair.0.1 can end in a single decimal token after the dot.
    pub(super) fn tuple_projection(&mut self, mut object: Node) -> Parsed {
        self.position += 1;
        let token = self.next()?;
        for name in token.value.split('.') {
            if token
                .raw_span
                .is_none_or(|(start, end)| end - start != token.value.len())
                || !crate::formal::rattle_contracts::tuple_index(name)
            {
                return Err(GrammarError::syntax(
                    "Invalid Rattle tuple field",
                    token.line,
                ));
            }
            object = Node::new("RattleProjection")
                .with("object", object)
                .with("name", name);
        }
        Ok(object)
    }

    pub(super) fn rust_power(
        &mut self,
        start: usize,
        end: usize,
        left: &Node,
    ) -> Parsed<Option<Node>> {
        if self.syntax.family.unwrap_or(self.syntax.id) != "rust"
            || !self.is(".")
            || !self.is_at("(", 2)
            || !(self.is_at("pow", 1) || self.is_at("powf", 1))
        {
            return Ok(None);
        }
        if end - start < 5 || self.tokens[start].value != "(" || self.tokens[end - 3].value != "as"
        {
            return Ok(None);
        }
        let real = self.is_at("powf", 1);
        let line = self.next()?.line;
        self.next()?;
        let arg_start = self.position;
        let args = self.call_arguments()?;
        let invalid = || GrammarError::syntax("Invalid Rust power operands or casts", line);
        let [right]: [Node; 1] = args.try_into().map_err(|_| invalid())?;
        let left = power_operand(left, if real { "f64" } else { "i64" });
        let right = power_operand(&right, if real { "f64" } else { "u32" });
        if !cast(
            &self.tokens[start..end],
            left,
            if real { "f64" } else { "i64" },
        ) || !cast(
            &self.tokens[arg_start..self.position],
            right,
            if real { "f64" } else { "u32" },
        ) || (!real && (left.str("type") == Some("real") || !unsigned_exponent(right)))
        {
            return Err(invalid());
        }
        Ok(Some(binary("power", left.clone(), right.clone())))
    }
}

#[cfg(test)]
mod tests {
    use crate::{Options, Translator, check_equivalence};
    #[test]
    fn recover_only_typed_numeric_powers() {
        let translator = Translator::new();
        let source = "x = 3\ny = 2.5\nprint(x ** 2)\nprint(x ** 2.5)\nprint(y ** 2)\nprint(y ** 2.5)\nprint((2 + 3) ** (2 + 1))\nprint(2 ** -2)\nprint(2 ** 3 ** 2)\n";
        for id in ["rust", "rattle"] {
            let result = check_equivalence(
                &translator,
                (source, "python"),
                (None, id),
                Options::default(),
            )
            .unwrap();
            assert!(result.equivalent, "{id} {:?}", result.differences);
            assert!(
                result
                    .translation
                    .contains("((2 + 3) as f64).powf((2 + 1) as f64)")
            );
            for (before, after) in [
                ("pow(2 as u32)", "pow(-1 as u32)"),
                ("pow(2 as u32)", "pow(4294967296 as u32)"),
                ("powf(2.5 as f64)", "powf(2.5 as f32)"),
                ("((2 + 3) as f64)", "(2 + 3 as f64)"),
            ] {
                let changed = result.translation.replacen(before, after, 1);
                assert_ne!(changed, result.translation);
                assert!(translator.to_meta(&changed, id).is_err());
            }
        }
    }
}
