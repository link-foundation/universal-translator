use super::Node;

// Named query inputs denote ordered collections of string-keyed records.
// A direct lookup passes null through without invoking SQL truth or arithmetic.
pub(crate) fn map_projection(projection: &Node, variable: &str, id: &str) -> bool {
    if projection.is("ArrayLiteral") {
        let fields = projection.nodes("elements");
        return !matches!(id, "gml" | "go" | "rust" | "kotlin" | "julia" | "r")
            && !fields.is_empty()
            && fields
                .iter()
                .all(|field| map_projection(field, variable, id));
    }
    projection.is_name(variable)
        || (projection.is("Index")
            && projection
                .node("array")
                .is_some_and(|row| row.is_name(variable))
            && projection.node("index").is_some_and(|index| {
                index.is("Text")
                    && index.str("value").is_some_and(|key| {
                        key.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
                            && key
                                .bytes()
                                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b' '))
                    })
            }))
}

fn map_input(expression: &Node, id: &str, reserved: &str, target: &str) -> bool {
    let Some(source) = expression.node("source") else {
        return false;
    };
    let input = source.str("name").unwrap_or_default();
    if target == "swift@1" && expression.flag("eager") == Some(false) && input == "lazy" {
        return false;
    }
    let variable = expression.str("variable").unwrap_or_default();
    let extra = match id {
        "javascript" | "typescript" => {
            "enum implements interface package private protected public static"
        }
        "scala" | "groovy" => "args",
        "gml" => "undefined method array_map struct_get",
        "go" => "make len bool",
        "julia" => "main",
        "php" => "this",
        _ => "",
    };
    let spelling = variable.replace('-', "_");
    source.is("Name")
        && source.get("type").is_none()
        && input.starts_with(|c: char| c.is_ascii_lowercase())
        && input
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'_')
        && variable.starts_with(|c: char| c.is_ascii_lowercase())
        && variable
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
        && !reserved
            .split_whitespace()
            .chain(extra.split_whitespace())
            .any(|word| word == input || word == variable || (id == "gml" && word == spelling))
}

// The host opens one cursor on the temporary view of a rowid table.
pub(crate) fn deferred_field(expression: &Node) -> bool {
    let simple = |name: &str| {
        name.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
            && name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_')
    };
    let variable = expression.str("variable").unwrap_or_default();
    expression.is("Query")
        && expression.flag("eager") == Some(false)
        && expression.node("source").is_some_and(|source| {
            source.is("Name")
                && source.get("type").is_none()
                && source
                    .str("name")
                    .is_some_and(|s| simple(s) && !s.eq_ignore_ascii_case("ut_deferred"))
        })
        && simple(variable)
        && expression
            .node("condition")
            .is_some_and(|c| c.is("Boolean") && c.flag("value") == Some(true))
        && expression.node("projection").is_some_and(|p| {
            p.is("Index")
                && map_projection(p, variable, "sql")
                && p.node("index")
                    .and_then(|i| i.str("value"))
                    .is_some_and(|key| !key.eq_ignore_ascii_case("_rowid_"))
        })
}

pub(crate) fn map_selections(meta: &Node, target: &str) -> bool {
    let (id, reserved) = match target {
        "sql" => ("sql", ""),
        "javascript" | "javascript@es6" | "javascript@es5" => {
            ("javascript", super::names::JAVASCRIPT_KEYWORDS)
        }
        "typescript" => ("typescript", super::names::TYPESCRIPT_KEYWORDS),
        "php" | "php@7" | "php@5" => ("php", super::names::PHP_KEYWORDS),
        "lua" | "lua@5.1" | "lua@5.3" => ("lua", super::names::LUA_KEYWORDS),
        "scala" | "scala@2.9" | "scala@2.10" => ("scala", super::names::SCALA_KEYWORDS),
        "dart" => ("dart", super::names::DART_KEYWORDS),
        "perl" => ("perl", super::names::PERL_KEYWORDS),
        "groovy" => ("groovy", super::names::GROOVY_KEYWORDS),
        "julia" => ("julia", super::names::JULIA_KEYWORDS),
        "r" => ("r", super::names::R_KEYWORDS),
        "gml" => ("gml", super::names::GML_KEYWORDS),
        "go" => ("go", super::names::GO_KEYWORDS),
        "rust" => ("rust", super::names::RUST_KEYWORDS),
        "ruby" => ("ruby", super::names::RUBY_KEYWORDS),
        "kotlin" => ("kotlin", super::names::KOTLIN_KEYWORDS),
        "swift" | "swift@1" | "swift@2" => ("swift", super::names::SWIFT_KEYWORDS),
        _ => return false,
    };
    meta.nodes("functions").is_empty()
        && meta.nodes("definitions").is_empty()
        && meta.nodes("imports").is_empty()
        && meta.texts("imports").is_empty()
        && meta.node("main").is_some_and(|main| {
            let statements = main.nodes("statements");
            if id == "sql" {
                let mut items = statements
                    .iter()
                    .filter(|n| !matches!(n.kind.as_str(), "Blank" | "Comment"));
                return items.next().is_some_and(|n| {
                    n.is("Evaluate") && n.node("expression").is_some_and(deferred_field)
                }) && items.next().is_none();
            }
            if id == "lua" && statements.iter().filter(|item| item.is("Evaluate")).count() != 1 {
                return false;
            }
            statements.iter().all(|statement| {
                statement.is("Blank")
                    || statement.is("Comment")
                    || (statement.is("Evaluate")
                        && statement.node("expression").is_some_and(|expression| {
                            expression.is("Query")
                                && map_input(expression, id, reserved, target)
                                && expression.node("condition").is_some_and(|c| {
                                    c.is("Boolean") && c.flag("value") == Some(true)
                                })
                                && expression.node("projection").is_some_and(|p| {
                                    map_projection(
                                        p,
                                        expression.str("variable").unwrap_or_default(),
                                        id,
                                    )
                                })
                        }))
            })
        })
}
