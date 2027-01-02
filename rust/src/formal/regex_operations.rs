//! Recognize regex calls only for known literal receivers. A module constant
//! lives in main/0 on Elixir output, so functions need their own literal.
use super::emitter::{Emitter, Result};
use crate::meta::regex_pattern::parse_regex_pattern;
use crate::meta::{GrammarError, Node, Value, name};
use std::collections::{HashMap, HashSet};

#[derive(Clone)]
struct Binding {
    literal: Node,
    local: bool,
    constant: bool,
    alias: bool,
}

type Bindings = HashMap<String, Binding>;

pub(super) fn resolve(program: &mut Node, id: &str) {
    if let Some(Value::List(items)) = program.fields.get_mut("items") {
        statements(items, Bindings::new(), id);
    }
}

fn bind_receiver(item: &Node, scope: &mut Bindings) {
    let Some(id) = item.str("name") else { return };
    let value = item.node("value");
    let bound = value
        .filter(|v| v.is("Name"))
        .and_then(|v| scope.get(v.str("name")?));
    let literal = bound.map(|binding| &binding.literal).or(value);
    if let Some(literal) = literal.filter(|v| v.is("RegexLiteral")) {
        let binding = Binding {
            literal: literal.clone(),
            local: true,
            constant: item.flag("mutable") == Some(false) && bound.is_none_or(|b| b.constant),
            alias: bound.is_some(),
        };
        scope.insert(id.to_owned(), binding);
    } else {
        scope.remove(id);
    }
}

fn statements(items: &mut [Value], mut scope: Bindings, language: &str) {
    // Later constants are visible in closures, but not in earlier initializers.
    let mut captures = scope.clone();
    for item in items.iter() {
        if let Value::Node(item) = item
            && item.is("Declaration")
        {
            bind_receiver(item, &mut captures);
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
        if matches!(item.kind.as_str(), "Declaration" | "Assignment") {
            bind_receiver(item, &mut scope);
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
struct Uses {
    native_values: bool,
    inlined: HashSet<String>,
}

pub(super) fn check_regex_calls(program: &mut Node, target: &str) -> Result<HashSet<String>> {
    let mut context = Uses {
        native_values: target == "elixir",
        inlined: HashSet::new(),
    };
    let mut globals = Bindings::new();
    if let Some(Value::Node(main)) = program.fields.get_mut("main") {
        check_statements(main, &mut globals, &mut context)?;
    }
    // Only Elixir places these native values inside main/0.
    if context.native_values {
        for binding in globals.values_mut() {
            binding.local = false;
        }
    }
    if let Some(Value::List(items)) = program.fields.get_mut("functions") {
        for item in items {
            if let Value::Node(function) = item {
                check_uses(function, &globals, &mut context)?;
            }
        }
    }
    Ok(context.inlined)
}

fn check_statements(block: &mut Node, scope: &mut Bindings, context: &mut Uses) -> Result<()> {
    let Some(Value::List(items)) = block.fields.get_mut("statements") else {
        return Ok(());
    };
    for mut value in std::mem::take(items) {
        if let Value::Node(item) = &mut value {
            // Only immutable aliases of stateless patterns can disappear.
            // All uses are still checked in their own lexical scope.
            if !context.native_values
                && item.is("Declaration")
                && item.flag("mutable") == Some(false)
                && let Some(name) = item.node("value").filter(|v| v.is("Name"))
                && name
                    .str("name")
                    .and_then(|id| scope.get(id))
                    .is_some_and(|b| b.constant)
            {
                bind_receiver(item, scope);
                continue;
            }
            let binds = matches!(item.kind.as_str(), "Declaration" | "Assignment");
            if !binds || !item.node("value").is_some_and(|v| v.is("RegexLiteral")) {
                check_uses(item, scope, context)?;
            }
            if binds {
                bind_receiver(item, scope);
            }
        }
        items.push(value);
    }
    Ok(())
}

fn check_uses(item: &mut Node, scope: &Bindings, context: &mut Uses) -> Result<()> {
    if item.is("Name")
        && let Some(id) = item.str("name")
        && let Some(binding) = scope.get(id)
    {
        if !context.native_values {
            return Err(unsupported_regex(item, &binding.literal, "value"));
        }
        if !binding.local {
            if !binding.constant {
                return Err(unsupported_regex(item, &binding.literal, "capture of"));
            }
            context.inlined.insert(id.to_owned());
            let origin = item.origin.take();
            *item = binding.literal.clone();
            item.origin = origin;
            return Ok(());
        }
    }
    if !context.native_values && item.is("RegexLiteral") {
        return Err(unsupported_regex(item, item, "value"));
    }
    if item.is("Block") {
        return check_statements(item, &mut scope.clone(), context);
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
        if let Some(Value::Node(body)) = item.fields.get_mut("body") {
            check_uses(body, &local, context)?;
        }
        return Ok(());
    }
    if matches!(
        item.kind.as_str(),
        "Call" | "Name" | "Method" | "Index" | "RegexTest"
    ) {
        check_member(item, scope)?;
    }
    if item.is("RegexTest")
        && !context.native_values
        && let Some(Value::List(args)) = item.fields.get_mut("arguments")
        && let Some(Value::Node(receiver)) = args.first_mut()
        && receiver.is("Name")
        && let Some(binding) = receiver.str("name").and_then(|id| scope.get(id))
        && binding.alias
        && binding.constant
    {
        let origin = receiver.origin.take();
        *receiver = binding.literal.clone();
        receiver.origin = origin;
    }
    let skip_receiver = usize::from(item.is("RegexTest"));
    for value in item.fields.values_mut() {
        match value {
            Value::Node(child) => check_uses(child, scope, context)?,
            Value::List(items) => {
                for child in items.iter_mut().skip(skip_receiver) {
                    if let Value::Node(child) = child {
                        check_uses(child, scope, context)?;
                    }
                }
            }
            _ => {}
        }
    }
    Ok(())
}

fn known_pattern<'a>(item: &'a Node, scope: &'a Bindings) -> Option<&'a Node> {
    match item.kind.as_str() {
        "RegexLiteral" => Some(item),
        "Name" => Some(&scope.get(item.str("name")?)?.literal),
        _ => None,
    }
}

fn check_member(item: &Node, scope: &Bindings) -> Result<()> {
    if item.is("RegexTest") {
        // JS test() stringifies operands. Native Elixir and portable
        // predicates both require text.
        if let [receiver, subject] = item.nodes("arguments").as_slice()
            && let Some(pattern) = known_pattern(receiver, scope)
            && (matches!(
                subject.str("type"),
                Some("integer" | "real" | "boolean" | "array" | "array<text>" | "array<real>")
            ) || known_pattern(subject, scope).is_some())
        {
            return Err(unsupported_regex(
                item,
                pattern,
                "test with non-text subject on",
            ));
        }
        return Ok(());
    }
    if item.is("Index") {
        if let Some(pattern) = item.node("array").and_then(|v| known_pattern(v, scope)) {
            return Err(unsupported_regex(item, pattern, "computed property on"));
        }
        return Ok(());
    }
    if item.is("Method") {
        if let Some(literal) = item.node("receiver").and_then(|v| known_pattern(v, scope)) {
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
    let id = match member.split_once('.') {
        Some((id, _)) => id,
        None if item.is("Call") => member,
        None => return Ok(()),
    };
    let receiver = if id.is_empty() && item.is("Call") {
        item.nodes("arguments").first().copied()
    } else {
        scope.get(id).map(|binding| &binding.literal)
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
