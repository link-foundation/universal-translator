//! Copy the view for eager SQL, or defer nullable map lookups to List.get.
use regex::Regex;
use std::sync::LazyLock;

const PREFIX: &str = "import java.util.*;\n\nfinal class Selection {\n";
static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r" table_([a-z][a-zA-Z_0-9]*)\) \{").unwrap());
static LOOKUP: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"return record_([a-z][a-zA-Z_0-9]*)\.get\("([A-Za-z_][A-Za-z_0-9 ]*)"\);"#)
        .unwrap()
});

pub(super) fn supports(id: &str) -> bool {
    matches!(id, "java" | "java@5" | "java@1.4")
}

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, legacy: bool) -> String {
    let table = format!("table_{input}");
    let record = format!("record_{row}");
    let element = if legacy { "" } else { "<Object>" };
    let map = if legacy { "Map" } else { "Map<String, ?>" };
    let rows = if legacy {
        "List".to_owned()
    } else {
        format!("List<? extends {map}>")
    };
    let cast = if legacy { "(Map) " } else { "" };
    let lookup = format!("{cast}{table}.get(index)");
    let result = if eager {
        format!("new ArrayList{element}(view)")
    } else {
        "view".to_owned()
    };
    format!(
        "{PREFIX}    static List{element} select(final {rows} {table}) {{
        List{element} view = new AbstractList{element}() {{
            public int size() {{ return {table}.size(); }}
            public Object get(int index) {{
                {map} {record} = {lookup};
                return {record}.get(\"{key}\");
            }}
        }};
        return {result};
    }}
}}
"
    )
}

pub(super) fn read<'a>(
    source: &'a str,
    version: Option<&str>,
) -> Option<(&'a str, &'a str, &'a str, bool)> {
    let code = source.strip_prefix(PREFIX)?;
    let (_, [input]) = INPUT.captures(code)?.extract();
    let (_, [row, key]) = LOOKUP.captures(code)?.extract();
    let eager = code.contains("return new ArrayList");
    (render(input, row, key, eager, version == Some("1.4")) == source)
        .then_some((input, row, key, eager))
}
