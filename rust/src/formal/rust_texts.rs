//! Rust spells a text in two ways: a borrowed `&str` for a literal or a
//! parameter, and an owned `String` for a text built at run time. The meta
//! language only knows `text`, so the writer infers which variables and
//! functions hold a built text, and the reader takes the spellings of
//! ownership (`String::new()`, `String::from`, `.clone()`, `push_str`,
//! `format!`) back to the same meta program.

use std::collections::{HashMap, HashSet};

use super::versions::split_version;
use crate::meta::{Node, Settings, block, name, number, rewrite, text, walk};

/// The scope of the statements outside every function.
pub(crate) const MAIN_SCOPE: &str = "";

/// The texts a program builds at run time: per scope the variables that hold
/// one, and the functions that return one.
#[derive(Default)]
pub(crate) struct BuiltTexts {
    variables: HashMap<String, HashSet<String>>,
    returning: HashSet<String>,
    /// Per function, whether each parameter is a text.
    parameters: HashMap<String, Vec<bool>>,
}

impl BuiltTexts {
    /// Whether the variable of a scope holds a built text.
    pub(crate) fn is_variable(&self, scope: &str, identifier: &str) -> bool {
        self.variables
            .get(scope)
            .is_some_and(|variables| variables.contains(identifier))
    }

    /// Whether the function returns a built text.
    pub(crate) fn returns(&self, function: &str) -> bool {
        self.returning.contains(function)
    }

    /// Whether the value, read in a scope, is a built text.
    pub(crate) fn is_built(&self, scope: &str, value: &Node) -> bool {
        match value.kind.as_str() {
            "Interpolation" | "ReadCharacter" | "ReadLine" | "ReadFile" | "RealPath"
            | "TcpReceive" | "TextItem" | "TextSlice" => true,
            "Index" => {
                value.node("array").and_then(|array| array.str("type")) == Some("array<text>")
            }
            "Name" => value
                .str("name")
                .is_some_and(|identifier| self.is_variable(scope, identifier)),
            "Call" if value.str("type") == Some("source:String") => true,
            "Call" => value.str("callee").is_some_and(|callee| {
                matches!(callee, "format!" | "std::format!" | "alloc::format!")
                    || self.returns(callee)
            }),
            _ => false,
        }
    }

    /// Whether each parameter of a function of the program is a text.
    pub(crate) fn text_parameters(&self, function: &str) -> Option<&[bool]> {
        self.parameters.get(function).map(Vec::as_slice)
    }
}

fn needs_owned_return(function: &Node) -> bool {
    // Rust can elide an output lifetime when one input carries a borrow.
    function.str("returnType") == Some("text")
        && function
            .nodes("parameters")
            .iter()
            .filter_map(|parameter| parameter.str("type"))
            .filter(|kind| *kind == "text" || kind.starts_with("source:&"))
            .count()
            != 1
}

/// A variable is built when a value it receives is built, or when it is
/// returned where a built text is.
pub(crate) fn built_texts(program: &Node) -> BuiltTexts {
    let items = program.nodes("functions");
    let functions: Vec<&Node> = items
        .iter()
        .copied()
        .filter(|item| item.is("Function"))
        .collect();
    let mut scopes: Vec<(&str, Vec<&Node>)> = functions
        .iter()
        .map(|item| {
            (
                item.str("name").unwrap_or_default(),
                item.node("body").into_iter().collect(),
            )
        })
        .collect();
    scopes.push((
        MAIN_SCOPE,
        program
            .node("main")
            .into_iter()
            .chain(items.iter().copied().filter(|item| !item.is("Function")))
            .collect(),
    ));
    let mut texts = BuiltTexts::default();
    texts.returning.extend(
        functions
            .iter()
            .filter(|item| needs_owned_return(item))
            .filter_map(|item| item.str("name").map(str::to_owned)),
    );
    let mut changed = true;
    while changed {
        changed = false;
        for (scope, trees) in &scopes {
            let mut declared: HashSet<String> = HashSet::new();
            let mut received: Vec<String> = Vec::new();
            let mut returned: Vec<Node> = Vec::new();
            for tree in trees {
                walk(tree, |current| {
                    let identifier = current.str("name").unwrap_or_default();
                    if current.is("Declaration") {
                        declared.insert(identifier.to_owned());
                    }
                    if (current.is("Declaration") || current.is("Assignment"))
                        && current
                            .node("value")
                            .is_some_and(|value| texts.is_built(scope, value))
                    {
                        received.push(identifier.to_owned());
                    }
                    if current.is("Return")
                        && *scope != MAIN_SCOPE
                        && let Some(value) = current.node("value")
                    {
                        returned.push(value.clone());
                    }
                });
            }
            if returned.iter().any(|value| texts.is_built(scope, value)) {
                changed |= texts.returning.insert((*scope).to_owned());
            }
            if texts.returns(scope) {
                received.extend(
                    returned
                        .iter()
                        .filter(|value| value.is("Name"))
                        .filter_map(|value| value.str("name"))
                        .filter(|identifier| declared.contains(*identifier))
                        .map(str::to_owned),
                );
            }
            let variables = texts.variables.entry((*scope).to_owned()).or_default();
            for identifier in received {
                changed |= variables.insert(identifier);
            }
        }
    }
    texts.parameters = functions
        .iter()
        .map(|item| {
            (
                item.str("name").unwrap_or_default().to_owned(),
                item.nodes("parameters")
                    .iter()
                    .map(|parameter| parameter.str("type") == Some("text"))
                    .collect(),
            )
        })
        .collect();
    texts
}

fn text_value(node: &Node) -> Option<&str> {
    if node.is("Text") {
        node.str("value")
    } else {
        None
    }
}

/// The parts as one text. Unlike a print, which writes a single value as it
/// is, a `format!` of a single value still makes a text of it.
fn built_text(parts: Vec<Node>) -> Node {
    let mut merged: Vec<Node> = Vec::new();
    let flat = parts.into_iter().flat_map(|part| {
        if part.is("Interpolation") {
            part.node_list("parts")
        } else {
            vec![part]
        }
    });
    for part in flat {
        match (text_value(&part), merged.last().and_then(text_value)) {
            (Some(value), Some(previous)) => {
                let joined = format!("{previous}{value}");
                merged.pop();
                merged.push(text(joined));
            }
            (Some(""), _) => {}
            _ => merged.push(part),
        }
    }
    match merged.as_slice() {
        [] => text(""),
        [single] if single.is("Text") => single.clone(),
        _ => Node::new("Interpolation").with("parts", merged),
    }
}

fn formatted_text(current: &Node) -> Option<Node> {
    let (named, values): (Vec<Node>, Vec<Node>) = current
        .node_list("arguments")
        .into_iter()
        .partition(|value| value.is("NamedArgument"));
    let (format, values) = values.split_first()?;
    let parts = super::rust_print::parts(text_value(format)?, values, &named)?;
    Some(built_text(parts))
}

fn owned_text(current: Node) -> Node {
    if current.str("type") == Some("source:String") {
        return current;
    }
    let callee = current.str("callee").unwrap_or_default();
    let values = current.nodes("arguments");
    match (callee, values.as_slice()) {
        ("format!", _) => formatted_text(&current).unwrap_or(current),
        ("String::new", []) => text(""),
        ("String::from" | ".clone", [value]) => (*value).clone(),
        (_, []) => match callee.strip_suffix(".clone") {
            Some(receiver) if !receiver.is_empty() => name(receiver),
            _ => current,
        },
        _ => current,
    }
}

/// `text.push_str(more)` as the assignment `text = text + more`.
fn appended_text(current: &Node) -> Option<Node> {
    let call = current
        .node("expression")
        .filter(|_| current.is("Evaluate"))
        .filter(|expression| expression.is("Call"))?;
    let receiver = call
        .str("callee")?
        .strip_suffix(".push_str")
        .filter(|receiver| !receiver.is_empty())?;
    let [appended] = call.nodes("arguments")[..] else {
        return None;
    };
    Some(
        Node::new("Assignment")
            .with("name", receiver)
            .with("operator", "=")
            .with("value", built_text(vec![name(receiver), appended.clone()])),
    )
}

// Only unwrap a named function in a typed callback position. A bare
// allocation such as let x = Rc::new(data) is still a call.
fn callback_value(value: &Node, functions: &HashMap<String, Vec<bool>>) -> Option<Node> {
    if value.is("Call")
        && value.str("callee") == Some("std::rc::Rc::new")
        && let [target] = value.nodes("arguments").as_slice()
        && target.is("Name")
        && target
            .str("name")
            .is_some_and(|id| functions.contains_key(id))
    {
        return Some((*target).clone());
    }
    None
}

/// Read the owned spellings of Rust as the texts they hold.
pub(super) fn recognize_owned_texts(program: Node, settings: &Settings) -> Node {
    // A native formatter's push_str can mutate a receiver of any type.
    if program.flag("nativeRattle") == Some(true)
        || !matches!(split_version(&settings.from).0, "rust" | "rattle")
    {
        return program;
    }
    let callbacks: HashMap<_, Vec<_>> = program
        .nodes("functions")
        .into_iter()
        .filter_map(|item| {
            let parameters = item
                .nodes("parameters")
                .into_iter()
                .map(|p| {
                    p.str("type")
                        .is_some_and(|kind| kind.starts_with("function<"))
                })
                .collect();
            Some((item.str("name")?.to_owned(), parameters))
        })
        .collect();
    // Retain direct clone bindings until we know the element type.
    // The Rust writer also uses clone on arguments to keep them available.
    let marked = rewrite(program, |current| {
        if current.is("Declaration")
            && let Some(value) = current.node("value")
            && value.is("Call")
            && value.str("callee").is_some_and(|c| c.ends_with(".clone"))
            && owned_text(value.clone()).is("Name")
        {
            return current.with("rustClone", true);
        }
        current
    });
    rewrite(marked, |current| {
        if current.is("Declaration")
            && current
                .str("type")
                .is_some_and(|kind| kind.starts_with("function<"))
            && let Some(value) = current
                .node("value")
                .and_then(|v| callback_value(v, &callbacks))
        {
            return current.with("value", value);
        }
        if current.is("Call") {
            if let Some(params) = current.str("callee").and_then(|id| callbacks.get(id))
                && params.contains(&true)
            {
                let mut args = current.node_list("arguments");
                for (value, &callback) in args.iter_mut().zip(params) {
                    if callback && let Some(target) = callback_value(value, &callbacks) {
                        *value = target;
                    }
                }
                return current.with("arguments", args);
            }
            return owned_text(current);
        }
        appended_text(&current).unwrap_or(current)
    })
}

/// Make the separate storage of a local vector clone explicit. A typed fill
/// also handles the empty case, where element zero cannot be accessed.
fn vector_copy(statement: &mut Node, variable: &str) -> Option<Node> {
    statement.remove("rustClone")?;
    let array = statement.node("value")?;
    if !array.is("Name") || array.str("name") == statement.str("name") {
        return None;
    }
    let kind = array.str("type")?;
    let (element, fill) = match kind {
        "array" => ("integer", number(0.0)),
        "array<real>" => ("real", number(0.0)),
        "array<text>" => ("text", text("")),
        _ => return None,
    };
    let length = Node::new("Length")
        .with("array", array.clone())
        .with("type", "integer");
    let storage = Node::new("NewArray")
        .with("length", length.clone())
        .with("fill", fill.with("type", element))
        .with("type", kind);
    let index = name(variable).with("type", "integer");
    let value = Node::new("Index")
        .with("array", array.clone())
        .with("index", index.clone())
        .with("type", element);
    let store = Node::new("IndexAssignment")
        .with("name", statement.str("name")?)
        .with("index", index)
        .with("value", value)
        .with_opt("type", (element != "integer").then_some(element));
    statement.set("value", storage);
    statement.set("elementsAssigned", true);
    let copy = Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", number(0.0).with("type", "integer"))
        .with("end", length)
        .with("body", block(vec![store]));
    Some(crate::source_origins::inherit(copy, statement))
}

pub(super) fn lower_vector_clones(program: Node, settings: &Settings) -> Node {
    if !matches!(split_version(&settings.from).0, "rust" | "rattle") {
        return program;
    }
    let mut marked = false;
    walk(&program, |item| {
        marked |= item.flag("rustClone") == Some(true)
    });
    if !marked {
        return program;
    }
    let used = crate::meta::for_each::used_names(&program, &[]);
    let mut counter = 0;
    while used.contains(&format!("copyindex{counter}")) {
        counter += 1;
    }
    let variable = format!("copyindex{counter}");
    rewrite(program, |current| {
        if !current.is("Block")
            || !current
                .nodes("statements")
                .iter()
                .any(|s| s.flag("rustClone") == Some(true))
        {
            return current;
        }
        let mut statements = Vec::new();
        for mut statement in current.node_list("statements") {
            let copy = vector_copy(&mut statement, &variable);
            statements.push(statement);
            statements.extend(copy);
        }
        current.with("statements", statements)
    })
}
