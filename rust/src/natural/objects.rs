//! Class labels retain their exact spelling. Method bodies use the same
//! controlled vocabulary and statement grammar as ordinary functions.
use super::reader::Slot;
use crate::formal::{objects::portable_member, records::valid_record_with};
use crate::meta::Node;
use crate::source_origins::attach_comments;
use std::collections::{HashMap, HashSet};

type Slots = HashMap<String, Slot>;
pub(super) fn member(slots: &Slots) -> Option<String> {
    let Slot::Expression(property) = slots.get("property")? else {
        return None;
    };
    let value = property.str("value")?;
    (property.is("Text") && portable_member(value)).then(|| value.to_owned())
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
    let mut class = Node::new("RecordDefinition")
        .with("name", name)
        .with("parameters", parameters(slots))
        .with("fields", fields);
    if !valid_record_with(&class, portable_member) {
        return Err("A class constructor requires one field per distinct parameter".into());
    }
    class.kind = "ClassDefinition".into();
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
