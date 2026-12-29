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
    pub stream: bool,
    #[serde(default)]
    pub filesystem: bool,
}

pub(crate) static OPERATIONS: LazyLock<BTreeMap<String, Operation>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/io-operations.json"))
        .expect("valid I/O operation contracts")
});

pub(crate) static SYSTEM_TARGETS: LazyLock<BTreeMap<String, BTreeMap<String, String>>> =
    LazyLock::new(|| {
        serde_json::from_str(include_str!("../../../data/system-targets.json"))
            .expect("valid native thread and TCP handle types")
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
    // Only a qualified common_library handle can be recognized through a
    // borrow. Names like &Socket in Rattle are references to source types.
    let path = spelling.strip_prefix('&').unwrap_or(spelling).trim_start();
    if !path.starts_with("common_library") {
        return SYSTEM_TARGETS.values().find_map(|types| {
            types
                .iter()
                .find_map(|(kind, native)| (native == spelling).then_some(kind.as_str()))
        });
    }
    let path = path.replace(' ', "");
    OPERATIONS.values().find_map(|op| {
        (op.rust_type.as_deref() == Some(path.as_str())).then_some(op.result.as_str())
    })
}
