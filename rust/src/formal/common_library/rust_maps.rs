use crate::meta::{Node, Value, name, walk};
use std::collections::HashSet;

fn constructor(node: &Node) -> bool {
    node.is("Call")
        && matches!(
            node.str("callee"),
            Some(
                "HashMap::new"
                    | "BTreeMap::new"
                    | "std::collections::HashMap::new"
                    | "std::collections::BTreeMap::new"
            )
        )
        && node.nodes("arguments").is_empty()
}

pub(super) fn reader(program: &Node) -> impl Fn(&Node) -> Option<Node> + use<> {
    let mut bound = HashSet::new();
    let mut maps = HashSet::new();
    walk(program, |item| {
        if matches!(item.kind.as_str(), "Declaration" | "Parameter")
            && let Some(id) = item.str("name")
        {
            bound.insert(id.to_owned());
            if item.node("value").is_some_and(constructor) {
                maps.insert(id.to_owned());
            }
        }
    });
    move |call| {
        if constructor(call) {
            return Some(
                Node::new("CollectionCall")
                    .with("operation", "map-create")
                    .with("arguments", Vec::<Node>::new())
                    .with("native", true),
            );
        }
        if !call.is("Call") {
            return None;
        }
        let receiver = call.str("callee")?.strip_suffix(".insert")?;
        let mut args = call.node_list("arguments");
        if args.len() != 2
            || (!maps.contains(receiver) && (bound.contains(receiver) || !args[0].is("Text")))
        {
            return None;
        }
        args.insert(0, name(receiver));
        Some(
            Node::new("CollectionCall")
                .with("operation", "map-set")
                .with("arguments", args)
                .with("native", true),
        )
    }
}

pub(super) fn module_imports(program: &Node) -> Vec<String> {
    let identifier =
        |s: &str| !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
    program
        .texts("imports")
        .into_iter()
        .filter_map(|s| {
            if let Some(id) = s.strip_prefix("mod ").filter(|id| identifier(id)) {
                return Some(format!("import * as {id} from \"./{id}.js\";"));
            }
            let (path, id) = s.strip_prefix("use crate::")?.rsplit_once("::")?;
            (identifier(id) && path.split("::").all(identifier)).then(|| {
                format!(
                    "import {{ {id} }} from \"./{}.js\";",
                    path.replace("::", "/")
                )
            })
        })
        .collect()
}

pub(super) fn javascript_builtin(program: &Node) -> bool {
    let mut shadowed = program.texts("imports").iter().any(|line| {
        let binding = line
            .split_once(" from ")
            .map_or(line.as_str(), |(binding, _)| binding);
        binding
            .split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
            .any(|word| word == "Map")
    });
    let mut constructed = false;
    walk(program, |item| {
        if item.is("Call") && item.str("callee") == Some("new Map") {
            constructed = true;
        }
        if matches!(
            item.kind.as_str(),
            "Declaration" | "Parameter" | "Function" | "Assignment"
        ) && item.str("name") == Some("Map")
        {
            shadowed = true;
        }
    });
    constructed && !shadowed
}

// Only a standalone set has the same effect as Rust insert. The return
// values differ, and another block may declare a different receiver.
pub(super) fn javascript_map(item: &mut Node) {
    if item.is("Call")
        && item.str("callee") == Some("new Map")
        && item.nodes("arguments").is_empty()
    {
        *item = Node::new("CollectionCall")
            .with("operation", "map-create")
            .with("arguments", Vec::<Node>::new())
            .with("native", true);
        return;
    }
    if !item.is("Block") {
        return;
    }
    let Some(Value::List(statements)) = item.fields.get_mut("statements") else {
        return;
    };
    let mut maps = HashSet::new();
    for statement in statements {
        let Value::Node(statement) = statement else {
            continue;
        };
        if statement.is("Assignment")
            && let Some(id) = statement.str("name")
        {
            maps.remove(id);
        }
        if statement.is("Declaration")
            && let Some(value) = statement.node("value")
            && value.flag("native") == Some(true)
            && value.str("operation") == Some("map-create")
            && let Some(id) = statement.str("name")
        {
            maps.insert(id.to_owned());
        }
        if statement.is("Evaluate")
            && let Some(call) = statement.node("expression").filter(|call| call.is("Call"))
            && let Some(receiver) = call.str("callee").and_then(|id| id.strip_suffix(".set"))
            && maps.contains(receiver)
            && call.nodes("arguments").len() == 2
        {
            let mut args = call.node_list("arguments");
            args.insert(0, name(receiver));
            statement.set(
                "expression",
                Node::new("CollectionCall")
                    .with("operation", "map-set")
                    .with("arguments", args)
                    .with("native", true),
            );
        }
    }
}

// Invert only the local module spellings emitted by module_imports.
pub(super) fn rust_imports(program: &Node) -> Vec<String> {
    let identifier = |id: &str| {
        id.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
            && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    };
    program
        .texts("imports")
        .iter()
        .filter_map(|line| {
            let (binding, path) = line
                .strip_prefix("import ")?
                .strip_suffix(".js\"")?
                .split_once(" from \"./")?;
            if let Some(id) = binding.strip_prefix("* as ") {
                return (identifier(id) && id == path).then(|| format!("mod {id};"));
            }
            let id = binding.strip_prefix("{ ")?.strip_suffix(" }")?;
            (identifier(id) && path.split('/').all(identifier))
                .then(|| format!("use crate::{}::{id};", path.replace('/', "::")))
        })
        .collect()
}
