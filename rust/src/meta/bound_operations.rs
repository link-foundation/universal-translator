//! Bind names in shared Meta operations. References can only point to an
//! earlier definition, so expanding an operation cannot create a cycle.
use super::definitions::document;
use super::links::{Link, fields, label_of, reference, values_of};
use super::{Node, rewrite};
use std::collections::BTreeMap;
use std::sync::OnceLock;

type Definitions = BTreeMap<String, Node>;

fn expand(link: &Link, definitions: &Definitions) -> Result<Node, String> {
    let kind = label_of(link);
    let children = values_of(link);
    if children.is_empty() {
        return definitions
            .get(kind)
            .cloned()
            .ok_or_else(|| format!("Unknown operation {kind}"));
    }
    let mut node = Node::new(kind);
    for (field, links) in fields(children)? {
        match field {
            "statements" | "arguments" => node.set(
                field,
                links
                    .iter()
                    .map(|link| expand(link, definitions))
                    .collect::<Result<Vec<_>, _>>()?,
            ),
            "name" | "variable" | "operator" | "type" => node.set(field, reference(links)?),
            "mutable" => node.set(
                field,
                reference(links)?
                    .parse::<bool>()
                    .map_err(|e| e.to_string())?,
            ),
            "value" if kind == "Number" => node.set(
                field,
                reference(links)?
                    .parse::<f64>()
                    .map_err(|e| e.to_string())?,
            ),
            _ => {
                let [child] = links else {
                    return Err(format!("Expected one node in {kind}.{field}"));
                };
                node.set(field, expand(child, definitions)?);
            }
        }
    }
    Ok(node)
}

fn operations(source: &str, name: &str) -> Result<Definitions, String> {
    let root = document(source, name)?;
    let mut definitions = Definitions::new();
    for link in values_of(&root) {
        let key = label_of(link);
        let [body] = values_of(link) else {
            return Err(format!("Expected one definition of {key}"));
        };
        let node = expand(body, &definitions)?;
        if definitions.insert(key.into(), node).is_some() {
            return Err(format!("Duplicate operation {key}"));
        }
    }
    Ok(definitions)
}

pub(crate) fn stream_operation(key: &str, bindings: &[(&str, &str)]) -> Node {
    static DEFINITIONS: OnceLock<Definitions> = OnceLock::new();
    let definitions = DEFINITIONS.get_or_init(|| {
        operations(
            include_str!("../../../data/ontology/stream-operations.lino"),
            "stream-operations",
        )
        .expect("valid stream operations")
    });
    bind(definitions, key, bindings)
}

pub(crate) fn array_operation(key: &str, bindings: &[(&str, &str)]) -> Node {
    static DEFINITIONS: OnceLock<Definitions> = OnceLock::new();
    let definitions = DEFINITIONS.get_or_init(|| {
        operations(
            include_str!("../../../data/ontology/array-operations.lino"),
            "array-operations",
        )
        .expect("valid array operations")
    });
    bind(definitions, key, bindings)
}

fn bind(definitions: &Definitions, key: &str, bindings: &[(&str, &str)]) -> Node {
    rewrite(definitions[key].clone(), |mut item| {
        for field in ["name", "variable"] {
            let Some(name) = item.str(field) else {
                continue;
            };
            let (_, binding) = bindings
                .iter()
                .find(|(param, _)| *param == name)
                .unwrap_or_else(|| panic!("Unbound {name} in {key}"));
            item.set(field, *binding);
        }
        item
    })
}
