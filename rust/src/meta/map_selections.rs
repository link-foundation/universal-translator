use super::Node;

// Named query inputs denote ordered collections of string-keyed records.
// A direct lookup passes null through without invoking SQL truth or arithmetic.
pub(crate) fn map_projection(projection: &Node, variable: &str, id: &str) -> bool {
    if projection.is("ArrayLiteral") {
        let fields = projection.nodes("elements");
        return !matches!(id, "go" | "rust" | "kotlin" | "julia" | "r")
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

fn map_input(expression: &Node, id: &str, reserved: &str) -> bool {
    let Some(source) = expression.node("source") else {
        return false;
    };
    let input = source.str("name").unwrap_or_default();
    let variable = expression.str("variable").unwrap_or_default();
    let extra = match id {
        "javascript" | "typescript" => {
            "enum implements interface package private protected public static"
        }
        "scala" | "groovy" => "args",
        "go" => "make len bool",
        "julia" => "main",
        "php" => "this",
        _ => "",
    };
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
            .any(|word| word == input || word == variable)
}

pub(crate) fn map_selections(meta: &Node, target: &str) -> bool {
    let (id, reserved) = match target {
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
        "go" => ("go", super::names::GO_KEYWORDS),
        "rust" => ("rust", super::names::RUST_KEYWORDS),
        "ruby" => ("ruby", super::names::RUBY_KEYWORDS),
        "kotlin" => ("kotlin", super::names::KOTLIN_KEYWORDS),
        "swift" | "swift@2" => ("swift", super::names::SWIFT_KEYWORDS),
        _ => return false,
    };
    meta.nodes("functions").is_empty()
        && meta.nodes("definitions").is_empty()
        && meta.nodes("imports").is_empty()
        && meta.texts("imports").is_empty()
        && meta.node("main").is_some_and(|main| {
            let statements = main.nodes("statements");
            if id == "lua" && statements.iter().filter(|item| item.is("Evaluate")).count() != 1 {
                return false;
            }
            statements.iter().all(|statement| {
                statement.is("Blank")
                    || statement.is("Comment")
                    || (statement.is("Evaluate")
                        && statement.node("expression").is_some_and(|expression| {
                            expression.is("Query")
                                && map_input(expression, id, reserved)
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
