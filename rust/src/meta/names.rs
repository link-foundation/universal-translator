//! Neutral identifiers and bindings in the shared tree.

use std::collections::HashSet;
use std::sync::OnceLock;

use regex::Regex;

use super::{Node, walk};

/// The words of an identifier: "greatestCommonDivisor",
/// "greatest_common_divisor" and "GreatestCommonDivisor" all become
/// `["greatest", "common", "divisor"]`. Letters of every script count:
/// "суммаКвадратов" is `["сумма", "квадратов"]`.
pub fn name_words(identifier: &str) -> Vec<String> {
    static BOUNDARIES: OnceLock<[Regex; 2]> = OnceLock::new();
    let [lower_then_capital, acronym_end] = BOUNDARIES.get_or_init(|| {
        [
            Regex::new(r"([\p{Ll}\p{N}])(\p{Lu})").expect("valid pattern"),
            Regex::new(r"(\p{Lu})(\p{Lu}\p{Ll})").expect("valid pattern"),
        ]
    });
    let spaced = lower_then_capital.replace_all(identifier, "${1} ${2}");
    let spaced = acronym_end.replace_all(&spaced, "${1} ${2}");
    spaced
        .split(|c: char| c.is_whitespace() || c == '_')
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect()
}

/// The neutral spelling of an identifier.
pub fn neutral_name(identifier: &str) -> String {
    name_words(identifier).join("-")
}

/// Every name the program itself introduces.
pub fn declared_names(program: &Node) -> HashSet<String> {
    let mut names: HashSet<String> = program
        .nodes("mainParameters")
        .into_iter()
        .filter_map(|parameter| parameter.str("name").map(str::to_owned))
        .collect();
    for item in program.nodes("functions") {
        names.extend(item.str("name").map(str::to_owned));
        for parameter in item.nodes("parameters") {
            names.extend(parameter.str("name").map(str::to_owned));
        }
    }
    walk(program, |current| {
        if current.is("InstanceMethod") {
            names.extend(
                current
                    .nodes("parameters")
                    .into_iter()
                    .filter_map(|parameter| parameter.str("name").map(str::to_owned)),
            );
        }
        if current.is("Lambda") || current.is("BlockLambda") {
            names.extend(current.texts("parameters"));
        }
        let field = match current.kind.as_str() {
            "Declaration" | "Catch" => "name",
            "CountingLoop" | "ForEach" | "Query" => "variable",
            _ => return,
        };
        names.extend(current.str(field).map(str::to_owned));
    });
    names
}
