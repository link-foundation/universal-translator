use std::collections::BTreeMap;
use std::sync::LazyLock;

use serde::Deserialize;

#[derive(Deserialize)]
pub(crate) struct Operation {
    pub name: String,
    pub parameters: Vec<String>,
    pub result: String,
    pub borrows: Option<Vec<usize>>,
}

pub(crate) static OPERATIONS: LazyLock<BTreeMap<String, Operation>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/io-operations.json"))
        .expect("valid I/O operation contracts")
});

pub(crate) fn result(kind: &str) -> Option<&'static str> {
    OPERATIONS.get(kind).map(|op| op.result.as_str())
}
