use crate::meta::{Node, name, walk};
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
