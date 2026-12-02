use std::collections::BTreeMap;
use std::sync::LazyLock;

use serde::Deserialize;

use super::Node;

#[derive(Deserialize)]
pub(crate) struct Operation {
    pub arity: usize,
    pub result: String,
    pub access: Option<String>,
    pub stores: Option<usize>,
    #[serde(default)]
    pub key: bool,
}

pub(crate) static OPERATIONS: LazyLock<BTreeMap<String, Operation>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/collection-operations.json"))
        .expect("valid collection operations")
});

pub(super) fn receiver_name(expression: &Node) -> Option<&str> {
    let receiver = *expression.nodes("arguments").first()?;
    receiver.is("Name").then(|| receiver.str("name"))?
}
