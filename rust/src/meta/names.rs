//! Neutral identifiers and bindings in the shared tree.

use std::collections::HashSet;
use std::sync::OnceLock;

use regex::Regex;

use super::{Node, walk};

/// How a language spells the neutral words of a declared name.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Convention {
    Camel,
    Pascal,
    Snake,
    /// Capitalized words joined by underscores, as Ada writes `Is_Prime`.
    Ada,
    ScreamingSnake,
}

impl std::str::FromStr for Convention {
    type Err = String;

    fn from_str(value: &str) -> Result<Self, Self::Err> {
        Ok(match value {
            "camel" => Self::Camel,
            "pascal" => Self::Pascal,
            "snake" => Self::Snake,
            "ada" => Self::Ada,
            "screaming-snake" => Self::ScreamingSnake,
            _ => return Err(format!(r#"Unknown naming convention "{value}""#)),
        })
    }
}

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
pub(crate) const JULIA_KEYWORDS: &str = "baremodule begin break catch const continue do else elseif end export false finally for function global if import let local macro module quote return struct true try using while length";
pub(crate) const R_KEYWORDS: &str =
    "if else repeat while function for next break true false null inf nan na in";
pub(crate) const GO_KEYWORDS: &str = "break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil main";
pub(crate) const RUST_KEYWORDS: &str = "abstract as async await become box break const continue crate do dyn else enum extern false final fn for gen if impl in let loop macro match mod move mut override priv pub ref return self static struct super trait true try type typeof unsafe unsized use virtual where while yield main";
pub(crate) const GML_KEYWORDS: &str = "all and array_create array_length begin break case catch choose constructor continue default delete depth direction div do else end enum exit false finally for friction function global globalvar gravity health hspeed id if image_index lives local mean mod new noone not or other persistent power repeat return score self show_debug_message solid speed sprite_index static string switch then throw true try until var visible vspeed while with x xor y";
pub(crate) const SWIFT_KEYWORDS: &str = "associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch false is nil super self throw throws true try";
pub(crate) const JAVASCRIPT_KEYWORDS: &str = "arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await";
pub(crate) const TYPESCRIPT_KEYWORDS: &str = "arguments break case catch class const continue debugger default delete do else eval export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await enum";
pub(crate) const PHP_KEYWORDS: &str = "abstract and array as break callable case catch class clone const continue declare default do echo else elseif empty enddeclare endfor endforeach endif endswitch endwhile eval exit extends final finally fn for foreach function global goto if implements include instanceof insteadof interface isset list match namespace new or print private protected public readonly require return static switch throw trait try unset use var while xor yield";
pub(crate) const LUA_KEYWORDS: &str = "and break do else elseif end false for function goto if in local nil not or repeat return then true until while";
pub(crate) const PERL_KEYWORDS: &str = "if elsif else unless while until for foreach last next redo return my our local sub package use no require and or not xor eq ne lt gt le ge cmp print";
pub(crate) const DART_KEYWORDS: &str = "abstract as assert async await break case catch class const continue covariant default deferred do dynamic else enum export extends extension external factory false final finally for function get hide if implements import in interface is late library mixin new null on operator part required rethrow return set show static super switch sync this throw true try typedef var void while with yield main print";
pub(crate) const SCALA_KEYWORDS: &str = "abstract case catch class def do else extends false final finally for forsome if implicit import lazy match new null object override package private protected return sealed super this throw trait try true type val var while with yield";
pub(crate) const GROOVY_KEYWORDS: &str = "abstract as assert boolean break byte case catch char class const continue def default do double else enum extends false final finally float for goto if implements import in instanceof int interface long native new null package private protected public return short static super switch synchronized this threadsafe throw throws transient true try var void volatile while print println";
