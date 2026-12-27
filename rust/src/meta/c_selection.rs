//! The C, C++ and Objective-C targets share a C-compatible table ABI.
use regex::Regex;
use std::sync::LazyLock;
const HEADER: &str = r#"#include <stddef.h>

/* Rows stay valid throughout iteration. Text cells borrow immutable strings
   that outlive the result. Missing and null fields use UT_NULL. */
enum UtKind { UT_NULL, UT_INTEGER, UT_REAL, UT_BOOLEAN, UT_TEXT };
typedef struct {
    enum UtKind kind;
    union { long long integer; double real; int boolean; const char *text; } value;
} UtCell;

typedef struct {
    const void *rows;
    size_t (*size)(const void *);
    UtCell (*field)(const void *, size_t, const char *);
} UtTable;

"#;

static LOOKUP: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"table_([a-z][a-zA-Z_0-9]*)\.field\(table_[a-zA-Z_0-9]+\.rows, record_([a-z][a-zA-Z_0-9]*), "([A-Za-z_][A-Za-z_0-9 ]*)"\);"#).unwrap()
});

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool) -> Option<String> {
    if input.contains("__") || row.contains("__") {
        return None;
    }
    let table = format!("table_{input}");
    let record = format!("record_{row}");
    let lookup = format!(r#"{table}.field({table}.rows, {record}, "{key}")"#);
    let projection = if eager {
        format!(
            "/* The output must not overlap the rows. Return the required element count
   without writing if the caller's buffer is too small. */
size_t ut_select(UtTable {table}, UtCell *out, size_t capacity) {{
    size_t count = {table}.size({table}.rows);
    if (capacity < count || out == NULL) return count;
    for (size_t {record} = 0; {record} < count; ++{record}) {{
        out[{record}] = {lookup};
    }}
    return count;
}}
"
        )
    } else {
        format!(
            "typedef struct {{ UtTable table; size_t index; int done; }} UtCursor;

UtCursor ut_select(UtTable {table}) {{
    UtCursor cursor = {{ {table}, 0, 0 }};
    return cursor;
}}

int ut_next(UtCursor *cursor, UtCell *out) {{
    UtTable {table} = cursor->table;
    if (cursor->done || cursor->index >= {table}.size({table}.rows)) {{
        cursor->done = 1;
        return 0;
    }}
    size_t {record} = cursor->index++;
    *out = {lookup};
    return 1;
}}
"
        )
    };
    Some(format!("{HEADER}{projection}"))
}

pub(super) fn read(source: &str) -> Option<(&str, &str, &str, bool)> {
    let code = source.strip_prefix(HEADER)?;
    let (_, [input, row, key]) = LOOKUP.captures(code)?.extract();
    let eager = code.contains("size_t ut_select(");
    (render(input, row, key, eager)? == source).then_some((input, row, key, eager))
}
