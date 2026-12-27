//! Recognize regex calls only for known literal receivers. A module constant
//! lives in main/0 on Elixir output, so functions need their own literal.
use super::emitter::{Emitter, Result};
use crate::meta::regex_pattern::parse_regex_pattern;
use crate::meta::{GrammarError, Node, Value, name};
use std::collections::HashMap;

#[derive(Clone)]
struct Binding {
    literal: Node,
    local: bool,
    constant: bool,
}

type Bindings = HashMap<String, Binding>;

pub(super) fn resolve(program: &mut Node, id: &str) {
    if let Some(Value::List(items)) = program.fields.get_mut("items") {
        statements(items, Bindings::new(), id);
    }
}

fn statements(items: &mut [Value], mut scope: Bindings, language: &str) {
    // Later constants are visible in closures, but not in earlier initializers.
    let mut captures = scope.clone();
    for item in items.iter() {
        if let Value::Node(item) = item
            && item.is("Declaration")
            && let Some(id) = item.str("name")
        {
            captures.remove(id);
            if item.flag("mutable") == Some(false)
                && let Some(literal) = item.node("value").filter(|v| v.is("RegexLiteral"))
            {
                captures.insert(
                    id.to_owned(),
                    Binding {
                        literal: literal.clone(),
                        local: false,
                        constant: true,
                    },
                );
            }
        }
    }
    for item in items {
        let Value::Node(item) = item else { continue };
        let visible = if item.is("Function") {
            &captures
        } else {
            &scope
        };
        visit(item, visible, language);
        if matches!(item.kind.as_str(), "Declaration" | "Assignment")
            && let Some(id) = item.str("name")
        {
            if let Some(literal) = item.node("value").filter(|v| v.is("RegexLiteral")) {
                scope.insert(
                    id.to_owned(),
                    Binding {
                        literal: literal.clone(),
                        local: true,
                        constant: item.flag("mutable") == Some(false),
                    },
                );
            } else {
                scope.remove(id);
            }
        }
    }
}

fn visit(node: &mut Node, scope: &Bindings, language: &str) {
    if node.is("Block")
        && let Some(Value::List(items)) = node.fields.get_mut("statements")
    {
        statements(items, scope.clone(), language);
        return;
    }
    if matches!(node.kind.as_str(), "Function" | "Lambda" | "BlockLambda") {
        let mut outer = scope.clone();
        outer.retain(|_, binding| {
            binding.local = false;
            binding.constant
        });
        for parameter in node.nodes("parameters") {
            if let Some(id) = parameter.str("name") {
                outer.remove(id);
            }
        }
        for id in node.texts("parameters") {
            outer.remove(&id);
        }
        if let Some(Value::Node(body)) = node.fields.get_mut("body") {
            visit(body, &outer, language);
        }
        return;
    }
    for value in node.fields.values_mut() {
        match value {
            Value::Node(child) => visit(child, scope, language),
            Value::List(values) => {
                for value in values {
                    if let Value::Node(child) = value {
                        visit(child, scope, language);
                    }
                }
            }
            _ => {}
        }
    }
    if node.is("Call") {
        let args = node.nodes("arguments");
        let callee = node.str("callee").unwrap_or_default();
        match (language, callee, args.as_slice()) {
            ("elixir", "Regex.match?", [_, _]) => {}
            ("elixir", _, _) => return,
            (_, ".test", [literal, _]) if literal.is("RegexLiteral") => {}
            (_, method, [value]) => {
                let Some(id) = method.strip_suffix(".test") else {
                    return;
                };
                let Some(receiver) = scope.get(id) else {
                    return;
                };
                let pattern = if receiver.local {
                    name(id)
                } else {
                    receiver.literal.clone()
                };
                node.set("arguments", vec![pattern, (*value).clone()]);
            }
            _ => return,
        }
        node.remove("callee");
        node.kind = "RegexTest".into();
    }
}

pub(super) fn write(e: &mut Emitter, expression: &Node) -> Result<String> {
    let id = e.id();
    if !matches!(id, "javascript" | "typescript" | "elixir") {
        return Err(GrammarError::new(format!("Unsupported regex in {id}")));
    }
    if expression.is("RegexLiteral") {
        let pattern = parse_regex_pattern(expression.str("value").unwrap_or_default())
            .map_err(GrammarError::new)?;
        return Ok(if id == "elixir" {
            pattern.elixir
        } else if id == "javascript" && e.syntax.version == Some("es5") {
            // The supported ASCII atoms are independent of the Unicode flag.
            pattern.javascript.trim_end_matches('u').to_owned()
        } else {
            pattern.javascript
        });
    }
    let arguments = expression.nodes("arguments");
    let [pattern, value] = arguments.as_slice() else {
        return Err(GrammarError::new("RegexTest expects a pattern and a value"));
    };
    let pattern = e.expression_in(pattern, 100.0)?;
    let value = e.expression(value)?;
    Ok(if id == "elixir" {
        format!("Regex.match?({pattern}, {value})")
    } else {
        format!("{pattern}.test({value})")
    })
}

// Supported calls are already RegexTest nodes. Reject leftover members on
// regex receivers before their bindings disappear during specialization.
type Receivers<'a> = HashMap<&'a str, &'a Node>;

pub(super) fn check_regex_calls(program: &Node, target: &str) -> Result<()> {
    let native_values = target == "elixir";
    let mut globals = Receivers::new();
    if let Some(main) = program.node("main") {
        check_statements(main, &mut globals, native_values)?;
    }
    for function in program.nodes("functions") {
        check_uses(function, &globals, native_values)?;
    }
    Ok(())
}

fn check_statements<'a>(
    block: &'a Node,
    scope: &mut Receivers<'a>,
    native_values: bool,
) -> Result<()> {
    for item in block.nodes("statements") {
        let binds = matches!(item.kind.as_str(), "Declaration" | "Assignment");
        if !binds || !item.node("value").is_some_and(|v| v.is("RegexLiteral")) {
            check_uses(item, scope, native_values)?;
        }
        if binds && let Some(id) = item.str("name") {
            let bound = item.node("value").and_then(|value| {
                if value.is("Name") {
                    scope.get(value.str("name")?).copied()
                } else {
                    Some(value)
                }
            });
            if let Some(literal) = bound.filter(|v| v.is("RegexLiteral")) {
                scope.insert(id, literal);
            } else {
                scope.remove(id);
            }
        }
    }
    Ok(())
}

fn check_uses<'a>(item: &'a Node, scope: &Receivers<'a>, native_values: bool) -> Result<()> {
    if !native_values {
        let literal = if item.is("Name") {
            item.str("name").and_then(|id| scope.get(id).copied())
        } else {
            Some(item)
        };
        if let Some(pattern) = literal.filter(|node| node.is("RegexLiteral")) {
            return Err(unsupported_regex(item, pattern, "value"));
        }
    }
    if item.is("Block") {
        return check_statements(item, &mut scope.clone(), native_values);
    }
    if matches!(item.kind.as_str(), "Function" | "Lambda" | "BlockLambda") {
        let mut local = scope.clone();
        for parameter in item.nodes("parameters") {
            if let Some(id) = parameter.str("name") {
                local.remove(id);
            }
        }
        for id in item.texts("parameters") {
            local.remove(id.as_str());
        }
        if let Some(body) = item.node("body") {
            check_uses(body, &local, native_values)?;
        }
        return Ok(());
    }
    if matches!(item.kind.as_str(), "Call" | "Name" | "Method") {
        check_member(item, scope)?;
    }
    if item.is("RegexTest") {
        for subject in item.nodes("arguments").into_iter().skip(1) {
            check_uses(subject, scope, native_values)?;
        }
        return Ok(());
    }
    for value in item.fields.values() {
        match value {
            Value::Node(child) => check_uses(child, scope, native_values)?,
            Value::List(items) => {
                for child in items.iter().filter_map(Value::as_node) {
                    check_uses(child, scope, native_values)?;
                }
            }
            _ => {}
        }
    }
    Ok(())
}

fn check_member(item: &Node, scope: &Receivers<'_>) -> Result<()> {
    if item.is("Method") {
        if let Some(literal) = item.node("receiver").filter(|v| v.is("RegexLiteral")) {
            let member = item.str("name").unwrap_or_default();
            return Err(unsupported_regex(
                item,
                literal,
                &format!("property .{member} on"),
            ));
        }
        return Ok(());
    }
    let (field, operation) = if item.is("Call") {
        ("callee", "call")
    } else {
        ("name", "property")
    };
    let member = item.str(field).unwrap_or_default();
    let Some((id, _)) = member.split_once('.') else {
        return Ok(());
    };
    let receiver = if id.is_empty() && item.is("Call") {
        item.nodes("arguments").first().copied()
    } else {
        scope.get(id).copied()
    };
    if let Some(literal) = receiver.filter(|v| v.is("RegexLiteral")) {
        return Err(unsupported_regex(
            item,
            literal,
            &format!("{operation} {member} on"),
        ));
    }
    Ok(())
}

fn unsupported_regex(item: &Node, literal: &Node, context: &str) -> GrammarError {
    let pattern = literal.str("value").unwrap_or_default();
    let mut error = GrammarError::new(format!("Unsupported regex {context} {pattern}"));
    error.line = [item, literal]
        .iter()
        .find_map(|n| n.origin.as_ref()?.lines.first().map(|line| line + 1));
    error
}
