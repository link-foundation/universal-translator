//! Class labels retain their exact spelling. Method bodies use the same
//! controlled vocabulary and statement grammar as ordinary functions.
use super::reader::Slot;
use crate::meta::Node;
use crate::source_origins::attach_comments;
use std::collections::{HashMap, HashSet};

type Slots = HashMap<String, Slot>;
pub(super) fn member(slots: &Slots) -> Option<String> {
    let Slot::Expression(property) = slots.get("property")? else {
        return None;
    };
    let value = property.str("value")?;
    let mut chars = value.chars();
    (property.is("Text")
        && chars
            .next()
            .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
        && !value.starts_with("__")
        && value != "constructor")
        .then(|| value.to_owned())
}

pub(super) fn expression(key: &str, mut slots: Slots) -> Option<Node> {
    if key == "object-self" {
        return Some(Node::new("ObjectSelf"));
    }
    let property = member(&slots)?;
    let args = match slots.remove("arguments") {
        Some(Slot::Arguments(args)) => args,
        None => Vec::new(),
        _ => return None,
    };
    if key.starts_with("object-new") {
        return Some(
            Node::new("ObjectConstruction")
                .with("className", property)
                .with("arguments", args),
        );
    }
    let Slot::Expression(receiver) = slots.remove("object")? else {
        return None;
    };
    let kind = if key == "object-get" {
        "ObjectFieldRead"
    } else {
        "MethodCall"
    };
    Some(
        Node::new(kind)
            .with("property", property)
            .with("object", receiver)
            .with_opt("arguments", (kind == "MethodCall").then_some(args)),
    )
}

pub(super) fn parameters(mut slots: Slots) -> Vec<String> {
    match slots.remove("parameters") {
        Some(Slot::Names(names)) => names,
        _ => Vec::new(),
    }
}

pub(super) fn class(key: &str, slots: Slots, items: Vec<Node>) -> Result<Node, String> {
    let name = member(&slots).ok_or("Expected a portable class name")?;
    let mut fields = Vec::new();
    let mut methods = Vec::new();
    let mut names = HashSet::new();
    let mut notes = Vec::new();
    let mut constructor_notes = Vec::new();
    for item in items {
        match item.kind.as_str() {
            "Comment" => notes.push(item),
            "RecordField" if methods.is_empty() => {
                constructor_notes.append(&mut notes);
                fields.push(item);
            }
            "InstanceMethod" if names.insert(item.str("name").unwrap_or_default().to_owned()) => {
                methods.push(attach_comments(item, "comments", &notes));
                notes.clear();
            }
            _ => return Err("Expected fields followed by distinct instance methods".into()),
        }
    }
    let parameters = parameters(slots);
    let mut inputs: HashSet<_> = parameters.iter().map(String::as_str).collect();
    let mut labels = HashSet::new();
    if inputs.len() != parameters.len()
        || fields.len() != parameters.len()
        || fields.iter().any(|field| {
            !labels.insert(field.str("name"))
                || !inputs.remove(field.str("parameter").unwrap_or_default())
        })
    {
        return Err("A class constructor requires one field per distinct parameter".into());
    }
    let mut class = Node::new("ClassDefinition")
        .with("name", name)
        .with("parameters", parameters)
        .with("fields", fields);
    if key != "object-class" {
        constructor_notes.append(&mut notes);
        class = attach_comments(
            class.with("hasConstructor", true),
            "constructorComments",
            &constructor_notes,
        );
    }
    Ok(class.with("methods", methods))
}
