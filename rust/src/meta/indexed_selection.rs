//! Sparse Bash cells carry a presence flag. MATLAB keeps nullable cells in
//! a vector or provides an indexed view with a separate length.
use regex::Regex;
use std::sync::LazyLock;

static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"\btable_([a-z][a-zA-Z_0-9]*)").unwrap());
static BASH_LOOKUP: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\$\{record_([a-z][a-zA-Z_0-9]*)\}:([A-Za-z_][a-zA-Z_0-9 ]*)\]").unwrap()
});
static MATLAB_LOOKUP: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"record_([a-z][a-zA-Z_0-9]*)\('([A-Za-z_][a-zA-Z_0-9 ]*)'\)").unwrap()
});

pub(super) fn supports(id: &str) -> bool {
    matches!(id, "bash" | "matlab")
}

fn bash_selection(table: &str, record: &str, key: &str, eager: bool) -> String {
    let start = "ut_select() {
  [[ ${1-} =~ ^(0|[1-9][0-9]{0,17})$ ]] || return 2
  ut_count=$1";
    let cell = format!("{table}[${{{record}}}:{key}]");
    let present = format!("\"${{{cell}+1}}\"");
    let value = format!("\"${{{cell}-}}\"");
    if eager {
        format!(
            "{start}
  ut_present=()
  ut_value=()
  local {record}
  for (({record}=0; {record}<ut_count; {record}++)); do
    ut_present[{record}]={present}
    ut_value[{record}]={value}
  done
}}
"
        )
    } else {
        format!(
            "{start}
  ut_cursor=0
}}
ut_next() {{
  ((ut_cursor < ut_count)) || return 1
  local {record}=$ut_cursor
  ut_present={present}
  ut_value={value}
  ut_cursor=$((ut_cursor+1))
}}
"
        )
    }
}

fn matlab_selection(table: &str, record: &str, key: &str, eager: bool) -> String {
    let result = if eager {
        format!("cellfun(project, {table}, 'UniformOutput', false)")
    } else {
        format!("@(index) project({table}{{index}})")
    };
    format!(
        "function [values, count] = ut_select({table})
  count = numel({table});
  project = @({record}) {record}('{key}');
  values = {result};
end
"
    )
}

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, id: &str) -> Option<String> {
    let ident = |s: &str| {
        s.starts_with(|c: char| c.is_ascii_lowercase())
            && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
    };
    if !ident(input)
        || !ident(row)
        || !key.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        || !key
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b' '))
    {
        return None;
    }
    let table = format!("table_{input}");
    let record = format!("record_{row}");
    let render = match id {
        "bash" => bash_selection,
        "matlab" if table.len() <= 63 && record.len() <= 63 => matlab_selection,
        _ => return None,
    };
    Some(render(&table, &record, key, eager))
}

pub(super) fn read<'a>(source: &'a str, id: &str) -> Option<(&'a str, &'a str, &'a str, bool)> {
    let (prefix, lookup, snapshot) = match id {
        "bash" => ("ut_select() {\n", &BASH_LOOKUP, "ut_present=()"),
        "matlab" => (
            "function [values, count] = ut_select(",
            &MATLAB_LOOKUP,
            "cellfun(",
        ),
        _ => return None,
    };
    let code = source.strip_prefix(prefix)?;
    let (_, [input]) = INPUT.captures(code)?.extract();
    let (_, [row, key]) = lookup.captures(code)?.extract();
    let eager = code.contains(snapshot);
    (render(input, row, key, eager, id)? == source).then_some((input, row, key, eager))
}
