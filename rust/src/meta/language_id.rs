/// `python@2` -> (`python`, `Some("2")`).
pub fn split_version(identifier: &str) -> (&str, Option<&str>) {
    match identifier.split_once('@') {
        Some((id, version)) => (id, Some(version)),
        None => (identifier, None),
    }
}
