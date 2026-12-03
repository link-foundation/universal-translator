use super::ontology::library_spellings;
use super::{Node, name};

const ABS: &str = "library-absolute-value";
const SCALAR_LENGTH: &str = "library-scalar-length";
const UTF16_LENGTH: &str = "library-utf16-length";
const ARRAY_LENGTH: &str = "library-array-length";

fn has_spelling(term: &str, form: &str, word: &str, language: &str) -> bool {
    library_spellings(term, form, Some(language)).contains(&word)
}

pub(crate) fn overloaded_length(form: &str, word: &str, language: &str) -> bool {
    has_spelling(UTF16_LENGTH, form, word, language)
        || has_spelling(
            SCALAR_LENGTH,
            if form == "call" { form } else { "member" },
            word,
            language,
        )
}

pub(crate) fn absolute_value(callee: &str, args: Vec<Node>) -> Option<Node> {
    (callee == "absolute-value" && args.len() == 1)
        .then(|| Node::new("AbsoluteValue").with("arguments", args))
}

pub(crate) fn absolute_value_spelling(language: &str, kind: Option<&str>) -> Option<String> {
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
    calls.first().map(|word| (*word).to_owned()).or_else(|| {
        library_spellings(ABS, "method", Some(language))
            .first()
            .map(|word| format!(".{word}"))
    })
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

fn text_length(kind: &str, args: Vec<Node>) -> Option<Node> {
    super::text_operations::operation(kind)?.expression(args)
}

pub(super) fn resolve_expression(
    current: &Node,
    language: &str,
    type_of: impl Fn(&Node) -> Option<String>,
    shadowed: impl Fn(&str) -> bool,
) -> Option<Node> {
    if language.is_empty()
        || !matches!(current.kind.as_str(), "Name" | "Call" | "Method")
        || current
            .str("library")
            .is_some_and(|library| !library.is_empty())
    {
        return None;
    }
    let numeric = |value: &Node| matches!(type_of(value).as_deref(), Some("integer" | "real"));
    if let Some((form, member, mut receiver)) = member_access(current) {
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
            receiver.set("type", "text");
            if has_spelling(UTF16_LENGTH, form, member, language) {
                return text_length("TextUtf16Length", vec![receiver])
                    .map(|value| value.with("sourceMember", spelling));
            }
            if has_spelling(SCALAR_LENGTH, "member", member, language) {
                return text_length("TextLength", vec![receiver])
                    .map(|value| value.with("sourceMember", spelling));
            }
        }
        if receiver.is("Name")
            && kind
                .as_deref()
                .is_some_and(|kind| kind.starts_with("array"))
            && overloaded_length(form, member, language)
        {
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
    if has_spelling(ABS, "call", callee, language) {
        if let [value] = args.as_slice()
            && numeric(value)
        {
            return absolute_value("absolute-value", vec![(*value).clone()])
                .map(|value| value.with("sourceMember", callee));
        }
        return Some(current.clone().with("unresolvedMember", callee));
    }
    if has_spelling(SCALAR_LENGTH, "call", callee, language) {
        if let [value] = args.as_slice() {
            match type_of(value).as_deref() {
                Some("text") => {
                    return text_length("TextLength", vec![(*value).clone()])
                        .map(|value| value.with("sourceMember", callee));
                }
                Some(kind)
                    if value.is("Name")
                        && kind.starts_with("array")
                        && has_spelling(ARRAY_LENGTH, "call", callee, language) =>
                {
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
