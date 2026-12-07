use std::collections::HashSet;

use super::ontology::library_spellings;
use super::{Node, name};
use crate::formal::names::{declared_names, neutral_name};
use crate::formal::versions::split_version;

const ABS: &str = "library-absolute-value";
const SCALAR_LENGTH: &str = "library-scalar-length";
const UTF16_LENGTH: &str = "library-utf16-length";
const UTF8_LENGTH: &str = "library-utf8-length";
const ARRAY_LENGTH: &str = "library-array-length";

fn has_spelling(term: &str, form: &str, word: &str, language: &str) -> bool {
    library_spellings(term, form, Some(language)).contains(&word)
}

pub(crate) fn overloaded_length(form: &str, word: &str, language: &str) -> bool {
    has_spelling(UTF16_LENGTH, form, word, language)
        || has_spelling(UTF8_LENGTH, form, word, language)
        || has_spelling(SCALAR_LENGTH, form, word, language)
}

pub(crate) fn absolute_value(callee: &str, args: Vec<Node>) -> Option<Node> {
    (callee == "absolute-value" && args.len() == 1)
        .then(|| Node::new("AbsoluteValue").with("arguments", args))
}

pub(crate) fn absolute_value_spelling(
    language: &str,
    kind: Option<&str>,
    shadowed: bool,
) -> Option<String> {
    let calls = library_spellings(ABS, "call", Some(language));
    if language == "rust" {
        let path = if kind == Some("real") {
            "f64::"
        } else {
            "i64::"
        };
        return calls
            .into_iter()
            .find(|word| word.starts_with(path))
            .map(str::to_owned);
    }
    if !shadowed && let Some(word) = calls.first() {
        return Some((*word).to_owned());
    }
    library_spellings(ABS, "method", Some(language))
        .first()
        .map(|word| format!(".{word}"))
}

fn method_call<'a>(current: &'a Node, method: &str) -> Option<(Node, Vec<&'a Node>)> {
    if !current.is("Call") {
        return None;
    }
    let (receiver, member) = current.str("callee")?.rsplit_once('.')?;
    if member != method {
        return None;
    }
    let mut args = current.nodes("arguments");
    let receiver = if receiver.is_empty() {
        if args.is_empty() {
            return None;
        }
        args.remove(0).clone()
    } else {
        name(receiver)
    };
    Some((receiver, args))
}

fn member_access(current: &Node) -> Option<(&'static str, &str, Node)> {
    if current.is("Method") {
        return Some((
            "property",
            current.str("name")?,
            current.node("receiver")?.clone(),
        ));
    }
    let call = current.is("Call");
    let word = current.str(if call { "callee" } else { "name" })?;
    let args = current.nodes("arguments");
    if call && let Some(method) = word.strip_prefix('.') {
        return match args.as_slice() {
            [receiver] => Some(("method", method, (*receiver).clone())),
            _ => None,
        };
    }
    let (receiver, member) = word.rsplit_once('.')?;
    (!call || args.is_empty()).then(|| {
        (
            if call { "method" } else { "property" },
            member,
            name(receiver),
        )
    })
}

fn text_length(kind: &str, text: Node, spelling: &str) -> Option<Node> {
    super::runtime_operations::operation(kind)?
        .expression(vec![text.with("type", "text")])
        .map(|value| value.with("sourceMember", spelling))
}

fn is_utf8_encoding(value: &Node) -> bool {
    value.is("Text")
        && value.str("value").is_some_and(|codec| {
            codec.eq_ignore_ascii_case("utf8") || codec.eq_ignore_ascii_case("utf-8")
        })
}

#[derive(Default)]
pub(super) struct LibrarySource {
    ecma_bindings: HashSet<String>,
    imports: HashSet<String>,
}

pub(super) fn library_source(program: &Node, language: Option<&str>) -> LibrarySource {
    let imports = program.texts("imports");
    let ecma_bindings = if language
        .is_some_and(|language| matches!(split_version(language).0, "javascript" | "typescript"))
    {
        ecma_source_bindings(program, &imports)
    } else {
        HashSet::new()
    };
    LibrarySource {
        ecma_bindings,
        imports: imports.into_iter().collect(),
    }
}

fn ecma_source_bindings(program: &Node, imports: &[String]) -> HashSet<String> {
    let mut bindings = declared_names(program);
    for line in imports {
        if let Some((clause, _)) = line
            .strip_prefix("import ")
            .and_then(|line| line.split_once(" from "))
        {
            for binding in clause.split(['{', '}', ',']) {
                let binding = binding.trim();
                let local = binding
                    .rsplit_once(" as ")
                    .map_or(binding, |(_, local)| local);
                if !local.is_empty() {
                    bindings.insert(neutral_name(local));
                }
            }
        }
    }
    bindings
}

fn ecma_encoded_length(
    receiver: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source_bindings: &HashSet<String>,
) -> Option<Node> {
    if receiver.is("Call")
        && receiver.str("callee") == Some("Array.from")
        && !source_bindings.contains("array")
        && let [text] = receiver.nodes("arguments").as_slice()
        && type_of(text).as_deref() == Some("text")
    {
        return text_length("TextLength", (*text).clone(), "Array.from().length");
    }
    let (encoder, args) = method_call(receiver, "encode")?;
    if encoder.is("Call")
        && encoder.str("callee") == Some("new TextEncoder")
        && encoder.nodes("arguments").is_empty()
        && !source_bindings.contains("text-encoder")
        && let [text] = args.as_slice()
        && type_of(text).as_deref() == Some("text")
    {
        return text_length(
            "TextUtf8Length",
            (*text).clone(),
            "new TextEncoder().encode().length",
        );
    }
    None
}

fn whole_code_point_count(
    current: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    language: &str,
) -> Option<Node> {
    let (text, args) = method_call(current, "codePointCount")?;
    let [start, end] = args.as_slice() else {
        return None;
    };
    if text.is("Name")
        && type_of(&text).as_deref() == Some("text")
        && start.is("Number")
        && start.number("value") == Some(0.0)
        && type_of(start).as_deref() == Some("integer")
        && end.is("TextUtf16Length")
        && let [operand] = end.nodes("arguments").as_slice()
        && operand.is("Name")
        && operand.str("name") == text.str("name")
    {
        let spelling = if language == "java" {
            ".codePointCount(0, text.length())"
        } else {
            ".codePointCount(0, text.length)"
        };
        return text_length("TextLength", text, spelling);
    }
    None
}

fn text_before_view(
    receiver: &Node,
    suffix: &str,
    type_of: &impl Fn(&Node) -> Option<String>,
) -> Option<Node> {
    let receiver = receiver.str("name").filter(|_| receiver.is("Name"))?;
    let text = name(receiver.strip_suffix(suffix)?);
    (type_of(&text).as_deref() == Some("text")).then_some(text)
}

fn dart_text_length(
    receiver: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    if let Some(text) = text_before_view(receiver, ".runes", type_of) {
        return text_length("TextLength", text, ".runes.length");
    }
    if receiver.is("Call")
        && receiver.str("callee") == Some("utf8.encode")
        && source.imports.contains("import \"dart:convert\"")
        && !shadowed("utf8")
        && let [text] = receiver.nodes("arguments").as_slice()
        && type_of(text).as_deref() == Some("text")
    {
        return text_length(
            "TextUtf8Length",
            (*text).clone(),
            "utf8.encode(text).length",
        );
    }
    None
}

fn kotlin_encoded_length(
    receiver: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let (text, args) = method_call(receiver, "toByteArray")?;
    if source.imports.is_empty()
        && !shadowed("to-byte-array")
        && !shadowed("charsets")
        && type_of(&text).as_deref() == Some("text")
        && let [encoding] = args.as_slice()
        && encoding.is("Name")
        && encoding.str("name") == Some("Charsets.UTF_8")
    {
        return text_length("TextUtf8Length", text, ".toByteArray(Charsets.UTF_8).size");
    }
    None
}

fn swift_string_view_length(
    receiver: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
) -> Option<Node> {
    for (view, kind, spelling) in [
        (".unicodeScalars", "TextLength", ".unicodeScalars.count"),
        (".utf8", "TextUtf8Length", ".utf8.count"),
    ] {
        if let Some(text) = text_before_view(receiver, view, type_of) {
            return text_length(kind, text, spelling);
        }
    }
    None
}

pub(super) fn resolve_expression(
    current: &Node,
    language: &str,
    type_of: impl Fn(&Node) -> Option<String>,
    shadowed: impl Fn(&str) -> bool,
    source: &LibrarySource,
) -> Option<Node> {
    if language.is_empty()
        || !matches!(current.kind.as_str(), "Name" | "Call" | "Method")
        || current
            .str("library")
            .is_some_and(|library| !library.is_empty())
    {
        return None;
    }
    let (language, version) = split_version(language);
    let numeric = |value: &Node| matches!(type_of(value).as_deref(), Some("integer" | "real"));
    if (language == "java" && version != Some("1.4")
        || language == "kotlin" && source.imports.is_empty() && !shadowed("code-point-count"))
        && let Some(count) = whole_code_point_count(current, &type_of, language)
    {
        return Some(count);
    }
    if let Some((form, member, mut receiver)) = member_access(current) {
        if language == "rust"
            && form == "method"
            && member == "count"
            && let Some((text, args)) = method_call(&receiver, "chars")
            && args.is_empty()
            && type_of(&text).as_deref() == Some("text")
        {
            return text_length("TextLength", text, ".chars().count()");
        }
        if matches!(language, "javascript" | "typescript")
            && form == "property"
            && member == "length"
            && let Some(length) = ecma_encoded_length(&receiver, &type_of, &source.ecma_bindings)
        {
            return Some(length);
        }
        if language == "dart"
            && form == "property"
            && member == "length"
            && let Some(length) = dart_text_length(&receiver, &type_of, source, &shadowed)
        {
            return Some(length);
        }
        if language == "kotlin"
            && form == "property"
            && member == "size"
            && let Some(length) = kotlin_encoded_length(&receiver, &type_of, source, &shadowed)
        {
            return Some(length);
        }
        if language == "ruby"
            && member == "bytesize"
            && let Some((text, args)) = method_call(&receiver, "encode")
            && let [encoding] = args.as_slice()
            && is_utf8_encoding(encoding)
            && type_of(&text).as_deref() == Some("text")
        {
            return text_length("TextUtf8Length", text, ".encode(UTF-8).bytesize");
        }
        if language == "java"
            && form == "property"
            && member == "length"
            && let Some((text, args)) = method_call(&receiver, "getBytes")
            && let [encoding] = args.as_slice()
            && is_utf8_encoding(encoding)
            && type_of(&text).as_deref() == Some("text")
        {
            return text_length("TextUtf8Length", text, ".getBytes(UTF-8).length");
        }
        if language == "swift"
            && form == "property"
            && member == "count"
            && let Some(count) = swift_string_view_length(&receiver, &type_of)
        {
            return Some(count);
        }
        let kind = type_of(&receiver);
        let spelling = || {
            current
                .str("sourceMember")
                .or_else(|| current.str("callee").filter(|word| !word.starts_with('.')))
                .or_else(|| current.str("name").filter(|_| current.is("Name")))
                .map(str::to_owned)
                .unwrap_or_else(|| format!("{}.{member}", receiver.str("name").unwrap_or_default()))
        };
        let spelling = spelling();
        if kind.as_deref() == Some("text") {
            for (term, operation) in [
                (UTF16_LENGTH, "TextUtf16Length"),
                (SCALAR_LENGTH, "TextLength"),
                (UTF8_LENGTH, "TextUtf8Length"),
            ] {
                if has_spelling(term, form, member, language) {
                    return text_length(operation, receiver, &spelling);
                }
            }
        }
        if receiver.is("Name")
            && let Some(kind) = kind.as_deref().filter(|kind| kind.starts_with("array"))
            && has_spelling(ARRAY_LENGTH, form, member, language)
        {
            receiver.set("type", kind);
            return Some(Node::new("Length").with("array", receiver));
        }
        if form == "method" && has_spelling(ABS, form, member, language) && numeric(&receiver) {
            if let Some(kind) = kind {
                receiver.set("type", kind);
            }
            return absolute_value("absolute-value", vec![receiver])
                .map(|value| value.with("sourceMember", spelling));
        }
    }
    let callee = current.str("callee").filter(|_| current.is("Call"))?;
    let root = callee.split(['.', ':']).next()?;
    if shadowed(root) {
        return None;
    }
    let args = current.nodes("arguments");
    if language == "go"
        && callee == "utf8.RuneCountInString"
        && source.imports.contains("import \"unicode/utf8\"")
        && let [text] = args.as_slice()
        && type_of(text).as_deref() == Some("text")
    {
        return text_length("TextLength", (*text).clone(), callee);
    }
    if has_spelling(ABS, "call", callee, language) {
        if let [value] = args.as_slice()
            && numeric(value)
        {
            return absolute_value("absolute-value", vec![(*value).clone()])
                .map(|value| value.with("sourceMember", callee));
        }
        return Some(current.clone().with("unresolvedMember", callee));
    }
    let scalar = has_spelling(SCALAR_LENGTH, "call", callee, language);
    let utf8 = has_spelling(UTF8_LENGTH, "call", callee, language);
    let array = has_spelling(ARRAY_LENGTH, "call", callee, language);
    if scalar || utf8 || array {
        if let [value] = args.as_slice() {
            if language == "python"
                && version != Some("2")
                && callee == "len"
                && let Some((text, args)) = method_call(value, "encode")
                && let [encoding] = args.as_slice()
                && is_utf8_encoding(encoding)
                && type_of(&text).as_deref() == Some("text")
            {
                return text_length("TextUtf8Length", text, "len(text.encode(UTF-8))");
            }
            match type_of(value).as_deref() {
                Some("text") if scalar || utf8 => {
                    return text_length(
                        if utf8 { "TextUtf8Length" } else { "TextLength" },
                        (*value).clone(),
                        callee,
                    );
                }
                Some(kind) if array && value.is("Name") && kind.starts_with("array") => {
                    return Some(Node::new("Length").with("array", (*value).clone()));
                }
                _ => {}
            }
        }
        return Some(current.clone().with("unresolvedMember", callee));
    }
    if ["library-print", "library-format-text"]
        .iter()
        .any(|term| has_spelling(term, "format", callee, language))
    {
        return Some(current.clone().with("unresolvedMember", callee));
    }
    None
}
