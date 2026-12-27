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

// Shared by name spelling and the validation of external collection names.
pub(crate) const RUBY_KEYWORDS: &str = "alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield";
pub(crate) const KOTLIN_KEYWORDS: &str = "as break class continue do else false for fun if in interface is null object package return super this throw true try typealias typeof val var when while";
pub(crate) const SWIFT_KEYWORDS: &str = "associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil super self throw throws true try";
pub(crate) const JAVASCRIPT_KEYWORDS: &str = "arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await";
pub(crate) const TYPESCRIPT_KEYWORDS: &str = "arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await enum";
pub(crate) const PHP_KEYWORDS: &str = "abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while xor yield";
pub(crate) const LUA_KEYWORDS: &str = "and break do else elseif end false for function goto if in local nil not or repeat return then true until while";
