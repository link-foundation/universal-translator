//! Recognize a single isolated regex predicate over a text parameter.
use super::Node;
use super::regex_pattern::{RegexPattern, parse_regex_pattern};

pub(crate) struct Predicate<'a> {
    pub(crate) function: &'a str,
    pub(crate) parameter: &'a str,
    pub(crate) raw: &'a str,
    pub(crate) pattern: RegexPattern,
}

pub(crate) fn identifier(text: &str) -> bool {
    let mut bytes = text.bytes();
    bytes
        .next()
        .is_some_and(|b| b == b'_' || b.is_ascii_alphabetic())
        && bytes.all(|b| b == b'_' || b.is_ascii_alphanumeric())
}

fn declaration(item: &Node) -> Option<(&str, &str)> {
    if !item.is("Declaration") {
        return None;
    }
    let literal = item.node("value").filter(|v| v.is("RegexLiteral"))?;
    Some((item.str("name")?, literal.str("value")?))
}

pub(crate) fn plan(program: &Node) -> Option<Predicate<'_>> {
    if !program.is("Program")
        || ["imports", "definitions", "comments"].iter().any(|key| {
            program
                .get(key)
                .and_then(|v| v.as_list())
                .is_some_and(|list| !list.is_empty())
        })
    {
        return None;
    }
    let main = program.node("main")?.nodes("statements");
    let functions = program.nodes("functions");
    let (function, parameter, raw) = match functions.as_slice() {
        [] => {
            let [item] = main.as_slice() else { return None };
            let (id, literal) = declaration(item)?;
            (id, "subject", literal)
        }
        [function] => {
            let parameters = function.nodes("parameters");
            let [parameter] = parameters.as_slice() else {
                return None;
            };
            let parameter = parameter.str("name")?;
            let body = function.node("body")?.nodes("statements");
            let (binding, result) = match (main.as_slice(), body.as_slice()) {
                ([], [result]) => (None, result),
                ([], [item, result]) | ([item], [result]) => (Some(declaration(item)?), result),
                _ => return None,
            };
            if !result.is("Return") {
                return None;
            }
            let test = result.node("value").filter(|v| v.is("RegexTest"))?;
            let arguments = test.nodes("arguments");
            let [receiver, subject] = arguments.as_slice() else {
                return None;
            };
            if !subject.is_name(parameter) {
                return None;
            }
            let literal = match binding {
                Some((id, raw)) if receiver.is_name(id) => raw,
                Some((_, raw))
                    if receiver.is("RegexLiteral") && receiver.str("value") == Some(raw) =>
                {
                    raw
                }
                None if receiver.is("RegexLiteral") => receiver.str("value")?,
                _ => return None,
            };
            (function.str("name")?, parameter, literal)
        }
        _ => return None,
    };
    if !identifier(function) || !identifier(parameter) {
        return None;
    }
    Some(Predicate {
        function,
        parameter,
        raw,
        pattern: parse_regex_pattern(raw).ok()?,
    })
}
