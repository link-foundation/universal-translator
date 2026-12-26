use std::collections::{BTreeMap, HashSet};
use std::sync::LazyLock;

use super::emitter::{Emitter, Result, field};
use super::names::{avoid_reserved, declared_names};
use super::records::{field_line, portable_name, valid_record_with};
use super::versions::split_version;
use crate::meta::{GrammarError, Node, Settings, rewrite, walk};
use crate::source_origins::{attach_comments, inherit};

#[derive(serde::Deserialize, Default)]
#[serde(default)]
pub(crate) struct ObjectSyntax {
    pub handle: Option<String>,
    pub closures: bool,
    exclude: Option<String>,
    pub field: Option<String>,
    pub constructor: String,
    pub method: String,
    pub procedure: Option<String>,
    pub parameter: String,
    pub suffix: String,
    member: Option<String>,
    #[serde(rename = "type")]
    pub instance: Option<String>,
}

static TARGETS: LazyLock<BTreeMap<String, ObjectSyntax>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/object-targets.json"))
        .expect("valid object syntax")
});

pub(crate) fn syntax(id: &str) -> &'static ObjectSyntax {
    static EMPTY: LazyLock<ObjectSyntax> = LazyLock::new(ObjectSyntax::default);
    TARGETS
        .get(id)
        .or_else(|| TARGETS.get(split_version(id).0))
        .unwrap_or(&EMPTY)
}

pub(super) fn member_separator(id: &str) -> &'static str {
    syntax(id).member.as_deref().unwrap_or(".")
}

pub(crate) fn supports(target: &str) -> bool {
    let (id, version) = split_version(target);
    TARGETS
        .get(id)
        .is_some_and(|entry| version.is_none() || entry.exclude.as_deref() != version)
}

pub(crate) fn portable_member(name: &str) -> bool {
    (name == "self" || portable_name(name))
        && avoid_reserved(name.to_owned(), "python") == name
        && !name.starts_with("__")
        && name != "constructor"
}

pub(super) fn normalize_method(name: String, parameters: Vec<Node>, body: Node) -> Node {
    Node::new("Function")
        .with("name", name)
        .with("parameters", parameters)
        .with("body", body)
}

fn read_fields(item: &Node, receiver: &str, parameters: &[String]) -> Result<Vec<Node>> {
    field(item, "body")?
        .nodes("statements")
        .into_iter()
        .filter(|statement| {
            let pass = item.str("name") == Some("__init__")
                && statement.is("Evaluate")
                && statement
                    .node("expression")
                    .is_some_and(|expression| expression.is_name("pass"));
            !statement.is("Blank") && !pass
        })
        .map(|statement| {
            let pair = statement
                .str("property")
                .filter(|name| portable_member(name))
                .zip(
                    statement
                        .node("value")
                        .filter(|value| value.is("Name"))
                        .and_then(|value| value.str("name")),
                );
            let Some((name, parameter)) = pair.filter(|(_, parameter)| {
                statement.is("PropertyAssignment")
                    && statement
                        .node("object")
                        .is_some_and(|object| object.is_name(receiver))
                    && parameters.iter().any(|name| name == parameter)
            }) else {
                return Err(GrammarError::new(
                    "Expected a constructor assignment from a parameter to an instance field",
                ));
            };
            Ok(inherit(
                Node::new("RecordField")
                    .with("name", name)
                    .with("parameter", parameter),
                statement,
            ))
        })
        .collect()
}

fn read_receiver(body: Node, receiver: &str) -> Node {
    let prefix = format!("{receiver}.");
    rewrite(body, |current| {
        if current.is_name(receiver) {
            return Node::new("ObjectSelf");
        }
        if current.is("Name")
            && let Some(name) = current
                .str("name")
                .and_then(|name| name.strip_prefix(&prefix))
        {
            return Node::new("Method")
                .with("receiver", Node::new("ObjectSelf"))
                .with("name", name);
        }
        if current.is("Call")
            && let Some(callee) = current
                .str("callee")
                .and_then(|name| name.strip_prefix(&prefix))
        {
            let arguments = std::iter::once(Node::new("ObjectSelf"))
                .chain(current.node_list("arguments"))
                .collect::<Vec<_>>();
            return Node::new("Call")
                .with("callee", format!(".{callee}"))
                .with("arguments", arguments);
        }
        current
    })
}

pub(super) fn class_definition(name: String, items: Vec<Node>, python: bool) -> Result<Node> {
    if !portable_member(&name) {
        return Err(GrammarError::new(format!("Unsupported class name {name}")));
    }
    let initializer = if python { "__init__" } else { "constructor" };
    let mut definition = Node::new("ClassDefinition")
        .with("name", name.as_str())
        .with("parameters", Vec::<String>::new())
        .with("fields", Vec::<Node>::new());
    let mut methods = Vec::new();
    let mut names = HashSet::new();
    let mut comments = Vec::new();
    for item in items {
        if item.is("Comment") {
            comments.push(item);
            continue;
        }
        if item.is("Blank") {
            continue;
        }
        let method_name = item.str("name").unwrap_or_default();
        if !item.is("Function") || !names.insert(method_name.to_owned()) {
            return Err(GrammarError::new(
                "Expected distinct instance methods in a class",
            ));
        }
        let arguments = item.node_list("parameters");
        let (receiver, parameters) = if python {
            let Some((first, rest)) = arguments.split_first() else {
                return Err(GrammarError::new(
                    "An instance method requires a distinct receiver",
                ));
            };
            (first.str("name").unwrap_or_default(), rest)
        } else {
            ("this", arguments.as_slice())
        };
        if parameters
            .iter()
            .any(|parameter| parameter.str("name") == Some(receiver))
        {
            return Err(GrammarError::new(
                "An instance method requires a distinct receiver",
            ));
        }
        if method_name == initializer {
            let parameters = parameters
                .iter()
                .filter_map(|parameter| parameter.str("name").map(str::to_owned))
                .collect::<Vec<_>>();
            let fields = read_fields(&item, receiver, &parameters)?;
            let record = Node::new("RecordDefinition")
                .with("name", name.as_str())
                .with("parameters", parameters.clone())
                .with("fields", fields.clone());
            if !valid_record_with(&record, portable_member) {
                return Err(GrammarError::new(
                    "A class constructor requires one field per distinct parameter",
                ));
            }
            definition = definition
                .with("parameters", parameters)
                .with("fields", fields)
                .with("hasConstructor", true);
            comments.extend(item.node_list("comments"));
            definition = attach_comments(definition, "constructorComments", &comments);
        } else {
            if !portable_member(method_name) {
                return Err(GrammarError::new(format!(
                    "Unsupported instance method name {method_name}"
                )));
            }
            let body = read_receiver(field(&item, "body")?.clone(), receiver);
            let method = inherit(
                Node::new("InstanceMethod")
                    .with("name", method_name)
                    .with("parameters", parameters.to_vec())
                    .with("body", body),
                &item,
            );
            methods.push(attach_comments(method, "comments", &comments));
        }
        comments.clear();
    }
    Ok(definition.with("methods", methods))
}

fn member<'a>(node: &'a Node, declared: &HashSet<String>) -> Option<(Node, &'a str)> {
    if node.is("Method") {
        return node.node("receiver").cloned().zip(node.str("name"));
    }
    let (receiver, property) = node
        .str(if node.is("Call") { "callee" } else { "name" })?
        .split_once('.')?;
    if receiver.is_empty() && node.is("Call") {
        return Some(((*node.nodes("arguments").first()?).clone(), property));
    }
    declared
        .contains(receiver)
        .then(|| (Node::new("Name").with("name", receiver), property))
}

pub(super) fn recognize(program: Node, settings: &Settings) -> Node {
    let mut classes = HashSet::new();
    let mut fields = HashSet::new();
    let mut methods = HashSet::new();
    for definition in program
        .nodes("definitions")
        .into_iter()
        .filter(|item| item.is("ClassDefinition"))
    {
        classes.extend(definition.str("name").map(str::to_owned));
        fields.extend(
            definition
                .nodes("fields")
                .into_iter()
                .filter_map(|field| field.str("name").map(str::to_owned)),
        );
        methods.extend(
            definition
                .nodes("methods")
                .into_iter()
                .filter_map(|method| method.str("name").map(str::to_owned)),
        );
    }
    if classes.is_empty() {
        return program;
    }
    let declared = declared_names(&program);
    let uses_new = split_version(&settings.from).0 != "python";
    rewrite(program, |mut current| {
        if current.is("Call") {
            let callee = current.str("callee").unwrap_or_default();
            let class_name = if uses_new {
                callee.strip_prefix("new ")
            } else {
                Some(callee)
            };
            if let Some(class_name) = class_name.filter(|name| classes.contains(*name)) {
                return Node::new("ObjectConstruction")
                    .with("className", class_name)
                    .with("arguments", current.node_list("arguments"));
            }
            if let Some((object, property)) =
                member(&current, &declared).filter(|(_, key)| methods.contains(*key))
            {
                let arguments = current
                    .node_list("arguments")
                    .into_iter()
                    .skip(usize::from(callee.starts_with('.')))
                    .collect::<Vec<_>>();
                return Node::new("MethodCall")
                    .with("object", object)
                    .with("property", property)
                    .with("arguments", arguments);
            }
        }
        if (current.is("Name") || current.is("Method"))
            && let Some((object, property)) =
                member(&current, &declared).filter(|(_, key)| fields.contains(*key))
        {
            return Node::new("ObjectFieldRead")
                .with("object", object)
                .with("property", property);
        }
        if current.is("PropertyAssignment")
            && current
                .str("property")
                .is_some_and(|key| fields.contains(key))
        {
            current.kind = "ObjectFieldWrite".into();
        }
        current
    })
}

fn python_receiver(occupied: impl Fn(&str) -> bool) -> String {
    let mut receiver = String::from("self");
    while occupied(&receiver) {
        receiver.push('_');
    }
    receiver
}

pub(super) fn write_class(emitter: &mut Emitter, definition: &Node) -> Result<()> {
    let _origin = crate::emission_map::active(definition);
    let python = emitter.id() == "python";
    let syntax = syntax(emitter.id());
    let member = member_separator(emitter.id());
    let parameter = |emitter: &Emitter, name: &str| {
        format!(
            "{}{}{}",
            syntax.parameter,
            emitter.variable(name),
            syntax.suffix
        )
    };

    let name = definition.str("name").unwrap_or_default();
    let methods = definition.nodes("methods");
    let has_constructor = definition.flag("hasConstructor") == Some(true);
    emitter.comments(definition, "comments");
    emitter.open_block(&format!("class {name}"));
    if let Some(prefix) = &syntax.field {
        for field in definition.nodes("fields") {
            let field_name = emitter.variable(field.str("name").unwrap_or_default());
            emitter.line(&format!("{prefix}{field_name}{};", syntax.suffix));
        }
    }
    if has_constructor {
        emitter.comments(definition, "constructorComments");
        let mut parameters = definition.texts("parameters");
        let (init, receiver) = if python {
            let receiver = python_receiver(|name| parameters.iter().any(|entry| entry == name));
            parameters.insert(0, receiver.clone());
            ("def __init__".to_owned(), receiver)
        } else {
            parameters = parameters
                .iter()
                .map(|value| parameter(emitter, value))
                .collect();
            let init = if syntax.field.is_some() {
                syntax.constructor.replace("{name}", name)
            } else {
                "constructor".into()
            };
            (init, emitter.variable("this"))
        };
        emitter.open_block(&format!("{init}({})", parameters.join(", ")));
        let fields = definition.nodes("fields");
        let end = emitter.terminator();
        if python && fields.is_empty() {
            emitter.line("pass");
        }
        for field in fields {
            let name = field.str("name").unwrap_or_default();
            let parameter = emitter.variable(field.str("parameter").unwrap_or_default());
            field_line(
                emitter,
                field,
                &format!("{receiver}{member}{name} = {parameter}{end}"),
            );
        }
        emitter.close_block();
    }
    if python && methods.is_empty() && !has_constructor {
        emitter.line("pass");
    }
    for method in methods {
        let _origin = crate::emission_map::active(method);
        let name = method.str("name").unwrap_or_default();
        let body = field(method, "body")?;
        let mut parameters = method
            .nodes("parameters")
            .into_iter()
            .filter_map(|parameter| parameter.str("name"))
            .map(|name| parameter(emitter, name))
            .collect::<Vec<_>>();
        let mut occupied: HashSet<_> = parameters.iter().cloned().collect();
        walk(body, |current| {
            if !current.is("Method")
                && let Some(name) = current.str("name")
            {
                occupied.insert(emitter.variable(name));
            }
        });
        let receiver = if python {
            let receiver = python_receiver(|name| occupied.contains(name));
            parameters.insert(0, receiver.clone());
            receiver
        } else {
            "this".into()
        };
        let mut prefix: &str = if python { "def " } else { &syntax.method };
        if let Some(procedure) = syntax.procedure.as_deref() {
            prefix = procedure;
            walk(body, |item| {
                if item.is("Return") && item.node("value").is_some() {
                    prefix = &syntax.method;
                }
            });
        }
        emitter.comments(method, "comments");
        emitter.open_block(&format!("{prefix}{name}({})", parameters.join(", ")));
        emitter.body(&rewrite(body.clone(), |current| {
            if current.is("ObjectSelf") {
                Node::new("Name").with("name", receiver.as_str())
            } else {
                current
            }
        }))?;
        emitter.close_block();
    }
    emitter.close_block();
    Ok(())
}

pub(super) fn write_expression(emitter: &mut Emitter, expression: &Node) -> Result<String> {
    let arguments = |emitter: &mut Emitter| {
        expression
            .nodes("arguments")
            .into_iter()
            .map(|argument| emitter.expression(argument))
            .collect::<Result<Vec<_>>>()
            .map(|written| written.join(", "))
    };
    if expression.is("ObjectConstruction") {
        let prefix = if emitter.id() == "python" { "" } else { "new " };
        let name = expression.str("className").unwrap_or_default();
        let arguments = arguments(emitter)?;
        return Ok(format!("{prefix}{name}({arguments})"));
    }
    let receiver = emitter.expression_in(field(expression, "object")?, 100.0)?;
    let property = expression.str("property").unwrap_or_default();
    let separator = member_separator(emitter.id());
    if expression.is("MethodCall") {
        let arguments = arguments(emitter)?;
        Ok(format!("{receiver}{separator}{property}({arguments})"))
    } else {
        Ok(format!("{receiver}{separator}{property}"))
    }
}
