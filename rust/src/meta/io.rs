use std::collections::BTreeMap;
use std::sync::LazyLock;

use serde::Deserialize;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Operation {
    pub name: String,
    pub parameters: Vec<String>,
    pub result: String,
    pub borrows: Option<Vec<usize>>,
    pub rust_type: Option<String>,
    #[serde(default)]
    pub go_linked: bool,
    #[serde(default)]
    pub filesystem: bool,
}

pub(crate) static OPERATIONS: LazyLock<BTreeMap<String, Operation>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/io-operations.json"))
        .expect("valid I/O operation contracts")
});

pub(crate) fn result(kind: &str) -> Option<&'static str> {
    OPERATIONS.get(kind).map(|op| op.result.as_str())
}

pub(crate) fn rust_type(meta: &str) -> Option<&'static str> {
    OPERATIONS
        .values()
        .find_map(|op| op.rust_type.as_deref().filter(|_| op.result == meta))
}

pub(crate) fn meta_type(spelling: &str) -> Option<&'static str> {
    let path = spelling.trim_start_matches('&').trim_start();
    if !path.starts_with("common_library") {
        return None;
    }
    let path = path.replace(' ', "");
    OPERATIONS.values().find_map(|op| {
        (op.rust_type.as_deref() == Some(path.as_str())).then_some(op.result.as_str())
    })
}
