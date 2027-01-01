//! A meta tree as indented Links Notation, for people to read. Every node
//! is one line: its kind, its main value as a plain word and its other
//! plain fields as `(name value)` links. Every child field is named, so
//! conditions, actions, operands and arguments remain distinguishable.
//!
//! ```text
//!   program (comments hi)
//!     main
//!       declaration x (mutable false) (type text)
//!         value
//!           text 'a b' (type text)
//!       evaluate
//!         expression
//!           call print-line (library standard)
//!             arguments
//!               name x (type text)
//! ```
//!
//! A block is written under its field name (`main`, `body`, `then`,
//! `otherwise`). Evaluate remains a statement containing an expression.
//! Links Notation keeps `name:` for links that define a unique
//! name, and no field name is unique here. The JavaScript `formatMeta`
//! writes the same text.
//!
//! The program is written in its general form (see [`super::library`]):
//! writing a line or taking a length is a call to a procedure of the
//! standard library, like any other call.

use super::library::generalize;
use super::tree::{Node, Value};

fn kebab(text: &str) -> String {
    let mut out = String::new();
    let mut previous: Option<char> = None;
    for letter in text.chars() {
        if letter.is_uppercase()
            && previous.is_some_and(|it| it.is_lowercase() || it.is_ascii_digit())
        {
            out.push('-');
        }
        out.extend(letter.to_lowercase());
        previous = Some(letter);
    }
    out
}

fn plain(text: &str) -> bool {
    !text.is_empty()
        && text
            .chars()
            .all(|it| it.is_alphanumeric() || "_.+*/<>=!-".contains(it))
}

fn atom(value: &Value) -> String {
    match value {
        Value::Bool(flag) => flag.to_string(),
        Value::Number(number) => number.to_string(),
        Value::Text(text) if plain(text) => text.clone(),
        Value::Text(text) => format!("'{}'", text.replace('\'', "''")),
        _ => String::new(),
    }
}

/// The field written as a plain word right after the kind.
fn main_field(kind: &str) -> Option<&'static str> {
    Some(match kind {
        "Empty" | "FinalNewline" | "Import" | "Braces" | "Indent" | "Item" | "LineEnding"
        | "OperatorSpacing" | "Part" | "Statement" | "Whitespace" => "value",
        "Binary" | "Unary" | "SqlBinary" | "SqlUnary" => "operator",
        "Blank" => "lines",
        "Boolean" | "Number" | "Text" => "value",
        "Call" | "CppTemplateCall" => "callee",
        "Question" => "aspect",
        "Comment" => "text",
        "Code" | "Prose" => "language",
        "CountingLoop" | "ForEach" | "Query" => "variable",
        "Paragraph" => "id",
        "Word" => "text",
        "Assignment"
        | "AssignmentExpression"
        | "Declaration"
        | "Function"
        | "IndexAssignment"
        | "Name"
        | "Parameter"
        | "" => "name",
        _ => return None,
    })
}

/// The order in which child nodes are read; other fields follow by name.
const CHILD_ORDER: [&str; 38] = [
    "style",
    "comments",
    "source",
    "condition",
    "array",
    "collection",
    "receiver",
    "object",
    "index",
    "left",
    "operand",
    "right",
    "start",
    "end",
    "step",
    "length",
    "fill",
    "expression",
    "subject",
    "steps",
    "value",
    "arguments",
    "elements",
    "parts",
    "parameters",
    "documentation",
    "texts",
    "functions",
    "statements",
    "then",
    "body",
    "handlers",
    "success",
    "finalizer",
    "mainComments",
    "mainParameters",
    "main",
    "otherwise",
];

fn rank(field: &str) -> usize {
    CHILD_ORDER
        .iter()
        .position(|it| *it == field)
        .unwrap_or(CHILD_ORDER.len())
}

fn scalar(value: &Value) -> bool {
    !matches!(value, Value::List(_) | Value::Node(_))
}

fn empty(value: &Value) -> bool {
    match value {
        Value::List(items) => items.is_empty(),
        Value::Node(node) => node.kind.is_empty() && node.fields.is_empty(),
        _ => false,
    }
}

/// Fields holding nodes, in reading order.
fn child_fields(node: &Node) -> Vec<(&String, &Value)> {
    let mut fields: Vec<(&String, &Value)> = node
        .fields
        .iter()
        .filter(|(_, value)| match value {
            _ if empty(value) => false,
            Value::Node(_) => true,
            Value::List(items) => !items.iter().all(scalar),
            _ => false,
        })
        .collect();
    // A stable sort keeps the fields of the same rank in name order.
    fields.sort_by_key(|(field, _)| rank(field));
    fields
}

/// A node without a kind is named after its list: "parameter".
fn kind_of(node: &Node, list: &str) -> String {
    if !node.kind.is_empty() {
        kebab(&node.kind)
    } else {
        let name = kebab(list);
        name.strip_suffix('s').unwrap_or(&name).to_string()
    }
}

fn head(node: &Node, list: &str, nested: bool, indent: &str) -> String {
    let main = main_field(&node.kind);
    let mut parts = vec![kind_of(node, list)];
    let main_value = main
        .and_then(|field| node.fields.get(field))
        .filter(|it| scalar(it));
    if let Some(value) = main_value {
        parts.push(format!(" {}", atom(value)));
    }
    let attribute = |value: String| {
        if nested {
            format!("\n{indent}  {value}")
        } else {
            format!(" ({value})")
        }
    };
    for (field, value) in &node.fields {
        if empty(value) || (main == Some(field.as_str()) && main_value.is_some()) {
            continue;
        }
        match value {
            Value::List(items) if items.iter().all(scalar) => {
                let mut words = vec![kebab(field)];
                words.extend(items.iter().map(atom));
                parts.push(attribute(words.join(" ")));
            }
            _ if scalar(value) => {
                parts.push(attribute(format!("{} {}", kebab(field), atom(value))))
            }
            _ => {}
        }
    }
    parts.concat().trim_start().to_owned()
}

fn children(value: &Value, field: &str, indent: &str, out: &mut Vec<String>, nested: bool) {
    let items: Vec<&Value> = match value {
        Value::Node(node) if plain_block(node) => node
            .fields
            .get("statements")
            .and_then(Value::as_list)
            .map(|items| items.iter().collect())
            .unwrap_or_default(),
        Value::List(items) => items.iter().collect(),
        _ => vec![value],
    };
    for item in items {
        match item {
            Value::Node(child) => lines(child, indent, field, out, nested),
            _ => out.push(format!("{indent}{}", atom(item))),
        }
    }
}

fn plain_block(node: &Node) -> bool {
    node.is("Block")
        && node
            .fields
            .iter()
            .all(|(field, value)| field == "statements" || empty(value))
}

fn lines(node: &Node, indent: &str, list: &str, out: &mut Vec<String>, nested: bool) {
    out.push(format!("{indent}{}", head(node, list, nested, indent)));
    let inner = format!("{indent}  ");
    for (field, value) in child_fields(node) {
        out.push(format!("{inner}{}", kebab(field)));
        children(value, field, &format!("{inner}  "), out, nested);
    }
}

/// Meta tree (a program or a fragment) -> Links Notation text.
pub fn format_meta(node: &Node) -> String {
    format_program(node, false)
}

/// Format attributes on their own indented lines, as in the live editor.
pub fn format_nested_meta(node: &Node) -> String {
    format_program(node, true)
}

fn format_program(node: &Node, nested: bool) -> String {
    format_form(&generalize(node.clone()), nested)
}

/// Print an already selected form, preserving its source-specific operations.
pub fn format_form(node: &Node, nested: bool) -> String {
    let relative = super::relative_layout::relative_layout(node);
    let node = relative.as_ref().unwrap_or(node);
    let mut out = Vec::new();
    lines(node, "", "", &mut out, nested);
    format!("{}\n", out.join("\n"))
}
