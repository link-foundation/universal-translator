// Private signatures carry a stack-neutral text annotation through plain wat2wasm.
pub(super) const WASM_TEXT_SIGNATURE_MARKER: i64 = i64::MIN;
pub(super) const WASM_HANDLE_SIGNATURE_MARKER: i64 = i64::MIN + 1;

// Slot zero is the result. Array references have the same i64 wire type
// as integers, so preserve their element type through plain wat2wasm.
pub(super) fn signature_lines(
    parameter_count: usize,
    return_type: &str,
    slot_types: &[String],
) -> Vec<String> {
    let entries: Vec<_> = std::iter::once(return_type)
        .chain(slot_types.iter().take(parameter_count).map(String::as_str))
        .enumerate()
        .filter_map(|(slot, kind)| {
            let tag = match kind {
                "text" => 1,
                "array" => 2,
                "array<text>" => 3,
                "array<real>" => 4,
                "real" => 5,
                _ => return None,
            };
            Some([slot, tag])
        })
        .collect();
    if entries.iter().all(|[_, tag]| *tag == 1) {
        return text_signature_lines(parameter_count, return_type, slot_types);
    }
    let mut lines = vec![
        format!("i64.const {WASM_HANDLE_SIGNATURE_MARKER}"),
        "drop".into(),
    ];
    for value in std::iter::once(entries.len()).chain(entries.into_iter().flatten()) {
        lines.extend([format!("i32.const {value}"), "drop".into()]);
    }
    lines
}

pub(super) fn text_signature_lines(
    parameter_count: usize,
    return_type: &str,
    slot_types: &[String],
) -> Vec<String> {
    let entries: Vec<_> = (return_type == "text")
        .then_some(0)
        .into_iter()
        .chain(
            slot_types
                .iter()
                .take(parameter_count)
                .enumerate()
                .filter_map(|(slot, name)| (name == "text").then_some(slot + 1)),
        )
        .collect();
    if entries.is_empty() {
        return Vec::new();
    }
    let mut lines = vec![
        format!("i64.const {WASM_TEXT_SIGNATURE_MARKER}"),
        "drop".into(),
    ];
    for entry in std::iter::once(entries.len()).chain(entries) {
        lines.extend([format!("i32.const {entry}"), "drop".into()]);
    }
    lines
}
