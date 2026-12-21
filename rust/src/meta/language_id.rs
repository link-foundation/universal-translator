/// Split at the first @. A missing version differs from an empty version.
pub fn split_version(identifier: &str) -> (&str, Option<&str>) {
    match identifier.split_once('@') {
        Some((id, version)) => (id, Some(version)),
        None => (identifier, None),
    }
}
