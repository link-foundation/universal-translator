use std::collections::HashSet;

use super::language_id::split_version;
use super::names::{declared_names, neutral_name};
use super::ontology::library_spellings;
use super::runtime_operations::operation;
use super::{Node, name, text};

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
    if matches!(language, "c" | "objc") && kind == Some("real") {
        return calls
            .into_iter()
            .find(|word| *word == "fabs")
            .map(str::to_owned);
    }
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
    lua_bindings: HashSet<String>,
    imports: HashSet<String>,
}

pub(super) fn library_source(program: &Node, language: Option<&str>) -> LibrarySource {
    let imports = program.texts("imports");
    let language = language.map(|language| split_version(language).0);
    let ecma_bindings = if matches!(language, Some("javascript" | "typescript")) {
        ecma_source_bindings(program, &imports)
    } else {
        HashSet::new()
    };
    let lua_bindings = if language == Some("lua") {
        lua_source_bindings(program)
    } else {
        HashSet::new()
    };
    LibrarySource {
        ecma_bindings,
        lua_bindings,
        imports: imports.into_iter().collect(),
    }
}

fn lua_source_bindings(program: &Node) -> HashSet<String> {
    let mut bindings = declared_names(program);
    super::walk(program, |current| {
        if current.is("PropertyAssignment")
            && let Some(object) = current.node("object")
            && object.is("Name")
            && let Some(name) = object.str("name")
        {
            bindings.insert(name.to_owned());
        }
        if current.is("IndexAssignment")
            && let Some(name) = current.str("name")
        {
            bindings.insert(name.to_owned());
        }
    });
    bindings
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

const SURROGATE_PAIRS: &str = r"[\uD800-\uDBFF][\uDC00-\uDFFF]";
const UTF8_REPLACEMENT_WIDTHS: [(&str, usize); 3] = [
    (r"[\u0080-\u07FF]", 2),
    (r"[\u0800-\uFFFF]", 3),
    (SURROGATE_PAIRS, 4),
];

fn ecma_replaced_text(receiver: &Node, pattern: &str, width: usize) -> Option<Node> {
    let (text, args) = method_call(receiver, "replace")?;
    let [regex, replacement] = args.as_slice() else {
        return None;
    };
    let parameters = regex.nodes("arguments");
    let [body, flags] = parameters.as_slice() else {
        return None;
    };
    if !is_call(regex, "new RegExp")
        || !is_text(body, pattern)
        || !is_text(flags, "g")
        || !replacement.is("Text")
    {
        return None;
    }
    let bytes = replacement.str("value")?.as_bytes();
    (bytes.len() == width
        && bytes
            .iter()
            .all(|byte| (b' '..=b'~').contains(byte) && *byte != b'$'))
    .then_some(text)
}

fn ecma_replacement_length(
    receiver: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source_bindings: &HashSet<String>,
) -> Option<Node> {
    if !receiver.is("Call")
        || !receiver.str("callee")?.ends_with(".replace")
        || source_bindings.contains("reg-exp")
    {
        return None;
    }
    if let Some(text) = ecma_replaced_text(receiver, SURROGATE_PAIRS, 1)
        && type_of(&text).as_deref() == Some("text")
    {
        return text_length("TextLength", text, ".replace(surrogatePairs).length");
    }
    let mut text = receiver.clone();
    for (pattern, width) in UTF8_REPLACEMENT_WIDTHS {
        text = ecma_replaced_text(&text, pattern, width)?;
    }
    if type_of(&text).as_deref() == Some("text") {
        return text_length("TextUtf8Length", text, ".replace(utf8Widths).length");
    }
    None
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
    if let Some((encoder, args)) = method_call(receiver, "encode")
        && encoder.is("Call")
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
    ecma_replacement_length(receiver, type_of, source_bindings)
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
        let spelling = if matches!(language, "java" | "groovy") {
            ".codePointCount(0, text.length())"
        } else {
            ".codePointCount(0, text.length)"
        };
        return text_length("TextLength", text, spelling);
    }
    None
}

// Decoding UTF-8 bytes as Latin-1 gives one code unit per byte.
// Removing continuation bytes leaves exactly one code unit per scalar.
fn java_scalar_length(
    receiver: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let (decoded, args) = method_call(receiver, "replaceAll")?;
    let [pattern, replacement] = args.as_slice() else {
        return None;
    };
    if !source.imports.is_empty()
        || shadowed("java")
        || !is_text(pattern, r"[\x80-\xBF]")
        || !is_text(replacement, "")
        || !is_call(&decoded, "new java.lang.String")
    {
        return None;
    }
    let arguments = decoded.nodes("arguments");
    let [bytes, charset] = arguments.as_slice() else {
        return None;
    };
    let (sample, args) = method_call(bytes, "getBytes")?;
    let [encoding] = args.as_slice() else {
        return None;
    };
    if is_text(charset, "ISO-8859-1")
        && is_utf8_encoding(encoding)
        && type_of(&sample).as_deref() == Some("text")
    {
        return text_length(
            "TextLength",
            sample,
            ".replaceAll(continuation bytes).length()",
        );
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

fn cpp_header(source: &LibrarySource, header: &str) -> bool {
    source.imports.iter().any(|line| {
        line.strip_prefix('#')
            .and_then(|line| line.trim_start().strip_prefix("include"))
            .is_some_and(|line| line.trim_start().starts_with(header))
    })
}

fn cpp_decoded_length(
    receiver: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
) -> Option<Node> {
    let (converter, args) = method_call(receiver, "from_bytes")?;
    let [start, end] = args.as_slice() else {
        return None;
    };
    let (text, data_args) = method_call(start, "data")?;
    let (end_text, end_args) = method_call(end.node("left")?, "data")?;
    let count = end.node("right")?;
    if converter.is("CppTemplateCall")
        && converter.str("callee") == Some("std::wstring_convert")
        && converter.str("typeArguments") == Some("std :: codecvt_utf8 < char32_t > , char32_t")
        && converter.nodes("arguments").is_empty()
        && text.is("Name")
        && data_args.is_empty()
        && end_text.is("Name")
        && end_text.str("name") == text.str("name")
        && end_args.is_empty()
        && end.is("Binary")
        && end.str("operator") == Some("add")
        && count.is("TextUtf8Length")
        && count.nodes("arguments").first()?.str("name") == text.str("name")
        && type_of(&text).as_deref() == Some("text")
        && cpp_header(source, "<codecvt>")
        && cpp_header(source, "<locale>")
    {
        return text_length("TextLength", text, ".from_bytes().size()");
    }
    None
}

fn swift_string_view_length(
    receiver: &Node,
    legacy: bool,
    type_of: &impl Fn(&Node) -> Option<String>,
) -> Option<Node> {
    for (view, kind, spelling) in [
        (".unicodeScalars", "TextLength", ".unicodeScalars.count"),
        (".utf8", "TextUtf8Length", ".utf8.count"),
    ] {
        if let Some(text) = text_before_view(receiver, view, type_of) {
            if legacy {
                return text_length(kind, text, &format!("count(text{view})"));
            }
            return text_length(kind, text, spelling);
        }
    }
    None
}

fn is_call(value: &Node, callee: &str) -> bool {
    value.is("Call") && value.str("callee") == Some(callee)
}

fn exact_arguments<'a, const N: usize>(value: &'a Node, callee: &str) -> Option<[&'a Node; N]> {
    if !is_call(value, callee) {
        return None;
    }
    value.nodes("arguments").try_into().ok()
}

fn rocq_text_length(
    current: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    const OF_NAT: &str = "Stdlib.ZArith.BinInt.Z.of_nat";
    if shadowed("Stdlib") || shadowed("Corelib") {
        return None;
    }
    let [length] = exact_arguments(current, OF_NAT)?;
    if let Some([sample]) = exact_arguments(length, "Stdlib.Strings.String.length") {
        if type_of(sample).as_deref() != Some("text") {
            return None;
        }
        return text_length(
            "TextUtf8Length",
            sample.clone(),
            "Z.of_nat (String.length text)",
        );
    }
    let [filter] = exact_arguments(length, "Stdlib.Lists.List.length")?;
    let [predicate, characters] = exact_arguments(filter, "Stdlib.Lists.List.filter")?;
    let [sample] = exact_arguments(characters, "Stdlib.Strings.String.list_ascii_of_string")?;
    let parameters = predicate.texts("parameters");
    let [parameter] = parameters.as_slice() else {
        return None;
    };
    if !predicate.is("Lambda") || type_of(sample).as_deref() != Some("text") {
        return None;
    }
    let [lower, upper] = exact_arguments(predicate.node("body")?, "Corelib.Init.Datatypes.orb")?;
    let [lower_octet, lower_bound] = exact_arguments(lower, "Stdlib.ZArith.BinInt.Z.ltb")?;
    let [upper_bound, upper_octet] = exact_arguments(upper, "Stdlib.ZArith.BinInt.Z.leb")?;
    let matches_octet = |value: &Node| {
        let [code] = exact_arguments(value, OF_NAT)?;
        let [octet] = exact_arguments(code, "Stdlib.Strings.Ascii.nat_of_ascii")?;
        (octet.is("Name") && octet.str("name") == Some(parameter)).then_some(())
    };
    matches_octet(lower_octet)?;
    matches_octet(upper_octet)?;
    if lower_bound.is("Number")
        && lower_bound.number("value") == Some(128.0)
        && upper_bound.is("Number")
        && upper_bound.number("value") == Some(192.0)
    {
        return text_length(
            "TextLength",
            sample.clone(),
            "List.filter UTF-8 start bytes",
        );
    }
    None
}

fn is_text(node: &Node, value: &str) -> bool {
    node.is("Text") && node.str("value") == Some(value)
}

fn python2_encoded_length(
    current: &Node,
    encoding: impl Fn(&Node) -> bool,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    if !source.imports.is_empty() || shadowed("len") || !is_call(current, "len") {
        return None;
    }
    let args = current.nodes("arguments");
    let [encoded] = args.as_slice() else {
        return None;
    };
    let (decoded, args) = method_call(encoded, "encode")?;
    let [codec] = args.as_slice() else {
        return None;
    };
    if !encoding(codec) {
        return None;
    }
    let (text, args) = method_call(&decoded, "decode")?;
    let [codec] = args.as_slice() else {
        return None;
    };
    (is_utf8_encoding(codec) && type_of(&text).as_deref() == Some("text")).then_some(text)
}

const ADA_UTF8_PACKAGE: &str = "ada.strings.utf_encoding.wide_wide_strings";
const ADA_UTF8_IMPORT: &str = "with ada.strings.utf_encoding.wide_wide_strings";

fn ada_encoding_call(current: &Node, method: &str) -> bool {
    current.is("Call")
        && current.str("callee").is_some_and(|callee| {
            callee.eq_ignore_ascii_case(&format!("{ADA_UTF8_PACKAGE}.{method}"))
        })
}

fn ada_decoded_text(current: &Node, type_of: &impl Fn(&Node) -> Option<String>) -> Option<Node> {
    let arguments = current.nodes("arguments");
    let [input] = arguments.as_slice() else {
        return None;
    };
    if !ada_encoding_call(current, "decode") {
        return None;
    }
    if input.is("Text") {
        return Some(text(input.str("value")?.strip_prefix(' ')?));
    }
    if input.is("Interpolation")
        && let [prefix, operand] = input.nodes("parts").as_slice()
        && is_text(prefix, " ")
        && type_of(operand).as_deref() == Some("text")
    {
        return Some((*operand).clone());
    }
    None
}

fn ada_text_lengths(
    current: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let left = current.node("left")?;
    let right = current.node("right")?;
    if current.str("operator") != Some("subtract")
        || !left.is("AdaArrayLength")
        || !right.is("Number")
        || right.number("value") != Some(1.0)
        || type_of(right).as_deref() != Some("integer")
        || !source.imports.contains(ADA_UTF8_IMPORT)
        || shadowed("ada")
    {
        return None;
    }
    let value = left.node("value")?;
    if ada_encoding_call(value, "encode") {
        let arguments = value.nodes("arguments");
        let [decoded, scheme] = arguments.as_slice() else {
            return None;
        };
        if !scheme.is("Name")
            || !scheme
                .str("name")
                .is_some_and(|name| name.eq_ignore_ascii_case("ada.strings.utf_encoding.utf_8"))
        {
            return None;
        }
        return text_length(
            "TextUtf8Length",
            ada_decoded_text(decoded, type_of)?,
            "Encode (UTF_8)'Length - 1",
        );
    }
    text_length(
        "TextLength",
        ada_decoded_text(value, type_of)?,
        "Decode'Length - 1",
    )
}

fn pascal_system_argument<'a>(node: &'a Node, routine: &str) -> Option<&'a Node> {
    let (unit, name) = node
        .str("callee")
        .filter(|_| node.is("Call"))?
        .split_once('.')?;
    let args = node.nodes("arguments");
    let [argument] = args.as_slice() else {
        return None;
    };
    (unit.eq_ignore_ascii_case("system") && name.eq_ignore_ascii_case(routine)).then_some(*argument)
}

fn pascal_encoded_length<'a>(
    current: &'a Node,
    conversion: &str,
    type_of: &impl Fn(&Node) -> Option<String>,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<&'a Node> {
    if shadowed("system") {
        return None;
    }
    let counted = pascal_system_argument(current, "length")?;
    let decoded = pascal_system_argument(counted, conversion)?;
    let text = pascal_system_argument(decoded, "utf8decode")?;
    (type_of(text).as_deref() == Some("text")).then_some(text)
}

fn pascal_scalar_length(
    current: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let one = current.node("right")?;
    if current.str("operator") != Some("subtract")
        || !one.is("Number")
        || one.number("value") != Some(1.0)
        || type_of(one).as_deref() != Some("integer")
    {
        return None;
    }
    let text = pascal_encoded_length(
        current.node("left")?,
        "unicodestringtoucs4string",
        type_of,
        shadowed,
    )?;
    text_length("TextLength", text.clone(), "System.Length(UCS4) - 1")
}

fn integer_four(node: &Node, type_of: &impl Fn(&Node) -> Option<String>) -> bool {
    node.is("Number")
        && node.number("value") == Some(4.0)
        && type_of(node).as_deref() == Some("integer")
}

fn python2_scalar_length(
    current: &Node,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    if current.str("operator") != Some("floorDivide")
        || !integer_four(current.node("right")?, type_of)
    {
        return None;
    }
    let utf32_le = |node: &Node| {
        node.is("Text")
            && node.str("value").is_some_and(|codec| {
                codec.eq_ignore_ascii_case("utf-32le") || codec.eq_ignore_ascii_case("utf-32-le")
            })
    };
    let text = python2_encoded_length(current.node("left")?, utf32_le, type_of, source, shadowed)?;
    text_length("TextLength", text, "len(decoded.encode(UTF-32LE)) // 4")
}

fn dotnet_encoded_text<'a>(
    current: &'a Node,
    encoding: &str,
    language: &str,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<&'a Node> {
    let args = current.nodes("arguments");
    let [text] = args.as_slice() else { return None };
    if !current.is("Call") || type_of(text).as_deref() != Some("text") {
        return None;
    }
    let callee = current.str("callee")?;
    let method = format!("System.Text.Encoding.{encoding}.GetByteCount");
    let (global, import) = if language == "vb" {
        ("Global.", "Imports")
    } else {
        ("global::", "using")
    };
    let matches = |expected: &str| {
        if language == "vb" {
            callee.eq_ignore_ascii_case(expected)
        } else {
            callee == expected
        }
    };
    if matches(&format!("{global}{method}")) {
        return Some(text);
    }
    let aliases_system = source.imports.iter().any(|line| {
        let Some((head, _)) = line.split_once('=') else {
            return false;
        };
        let alias = head.split_whitespace().collect::<Vec<_>>().join(" ");
        let expected = format!("{import} System");
        if language == "vb" {
            alias.eq_ignore_ascii_case(&expected)
        } else {
            alias == expected
        }
    });
    (matches(&method) && !shadowed("system") && !aliases_system).then_some(*text)
}

fn dotnet_scalar_length(
    current: &Node,
    language: &str,
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    if current.str("operator") != Some("divide") || !integer_four(current.node("right")?, type_of) {
        return None;
    }
    let text = dotnet_encoded_text(
        current.node("left")?,
        "UTF32",
        language,
        type_of,
        source,
        shadowed,
    )?;
    text_length(
        "TextLength",
        text.clone(),
        "Encoding.UTF32.GetByteCount / 4",
    )
}

fn lua_leading_byte_pattern(pattern: &Node) -> bool {
    let parts = pattern.nodes("parts");
    let [start, range, end] = parts.as_slice() else {
        return false;
    };
    let bytes = range.nodes("arguments");
    let [first, dash, last] = bytes.as_slice() else {
        return false;
    };
    pattern.is("Interpolation")
        && is_text(start, "[^")
        && is_text(end, "]")
        && is_call(range, "string.char")
        && [*first, *dash, *last]
            .into_iter()
            .zip([128.0, 45.0, 191.0])
            .all(|(byte, expected)| byte.is("Number") && byte.number("value") == Some(expected))
}

fn lua_scalar_count(
    callee: &str,
    args: &[&Node],
    version: Option<&str>,
    type_of: &impl Fn(&Node) -> Option<String>,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    if callee == "utf8.len"
        && version != Some("5.1")
        && let [text] = args
        && type_of(text).as_deref() == Some("text")
    {
        return text_length("TextLength", (*text).clone(), callee);
    }
    if callee == "select"
        && !shadowed("string")
        && let [selected, substitution] = args
        && selected.is("Number")
        && selected.number("value") == Some(2.0)
        && is_call(substitution, "string.gsub")
        && let [text, pattern, replacement] = substitution.nodes("arguments").as_slice()
        && type_of(text).as_deref() == Some("text")
        && is_text(replacement, "")
        && lua_leading_byte_pattern(pattern)
    {
        return text_length("TextLength", (*text).clone(), "select(2, string.gsub)");
    }
    None
}

fn php_scalar_count(
    callee: &str,
    args: &[&Node],
    type_of: &impl Fn(&Node) -> Option<String>,
) -> Option<Node> {
    if callee == "preg_match_all"
        && let [pattern, text] = args
        && (is_text(pattern, "/./us") || is_text(pattern, "/./su"))
        && type_of(text).as_deref() == Some("text")
    {
        return text_length("TextLength", (*text).clone(), callee);
    }
    None
}

fn perl_text_length(
    callee: &str,
    args: &[&Node],
    type_of: &impl Fn(&Node) -> Option<String>,
    source: &LibrarySource,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let [value] = args else { return None };
    if callee != "length" || !source.imports.contains("use utf8") {
        return None;
    }
    if source.imports.contains("use Encode ( )")
        && !shadowed("encode")
        && is_call(value, "Encode::encode")
        && let [encoding, text] = value.nodes("arguments").as_slice()
        && is_utf8_encoding(encoding)
        && type_of(text).as_deref() == Some("text")
    {
        return text_length("TextUtf8Length", (*text).clone(), "length(Encode::encode)");
    }
    if !source.imports.contains("use bytes") && type_of(value).as_deref() == Some("text") {
        return text_length("TextLength", (*value).clone(), callee);
    }
    None
}

fn r_text_length(
    callee: &str,
    args: &[&Node],
    type_of: &impl Fn(&Node) -> Option<String>,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let [value, mode] = args else { return None };
    if callee != "nchar" || !mode.is("NamedArgument") || mode.str("name") != Some("type") {
        return None;
    }
    let mode = mode.node("value")?;
    if is_text(mode, "chars") && type_of(value).as_deref() == Some("text") {
        return text_length("TextLength", (*value).clone(), "nchar(type = chars)");
    }
    if is_text(mode, "bytes")
        && !shadowed("enc2utf8")
        && is_call(value, "enc2utf8")
        && let [text] = value.nodes("arguments").as_slice()
        && type_of(text).as_deref() == Some("text")
    {
        return text_length(
            "TextUtf8Length",
            (*text).clone(),
            "nchar(enc2utf8, type = bytes)",
        );
    }
    None
}

fn matlab_text_length(
    callee: &str,
    args: &[&Node],
    type_of: &impl Fn(&Node) -> Option<String>,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let [argument] = args else { return None };
    let (encoded, kind, spelling) = match callee {
        "sum" => {
            let mask = argument.node("left")?;
            let continuation = argument.node("right")?;
            if !argument.is("Binary")
                || argument.str("operator") != Some("notEqual")
                || !continuation.is("Number")
                || continuation.number("value") != Some(128.0)
                || shadowed("bitand")
                || !is_call(mask, "bitand")
            {
                return None;
            }
            let bytes = match mask.nodes("arguments").as_slice() {
                [bytes, bits] if bits.is("Number") && bits.number("value") == Some(192.0) => *bytes,
                _ => return None,
            };
            (bytes, "TextLength", "sum(non-continuation UTF-8 bytes)")
        }
        "numel" => (*argument, "TextUtf8Length", "numel(unicode2native)"),
        _ => return None,
    };
    if !is_call(encoded, "unicode2native") || shadowed("unicode2native") {
        return None;
    }
    let args = encoded.nodes("arguments");
    let [text, encoding] = args.as_slice() else {
        return None;
    };
    if !is_utf8_encoding(encoding) || type_of(text).as_deref() != Some("text") {
        return None;
    }
    text_length(kind, (*text).clone(), spelling)
}

fn scalar_text(value: &Node, kind: Option<&str>) -> Option<Node> {
    match kind {
        Some("text") => Some(value.clone()),
        Some("integer") => Some(
            Node::new("Interpolation").with("parts", vec![value.clone().with("type", "integer")]),
        ),
        _ => None,
    }
}

// Promotions are implicit only in mixed numeric expressions and true
// division. Preserve standalone calls and user-defined conversions.
fn promoted_integer(cast: &Node, language: &str, shadowed: &impl Fn(&str) -> bool) -> Option<Node> {
    if cast.is("ToReal")
        || (cast.is("RattleNumericCast")
            && cast.str("castType") == Some("f64")
            && cast.node("operand").is_some_and(|operand| {
                operand.flag("rattleIndex") != Some(true) && operand.str("rattleSuffix").is_none()
            }))
    {
        return cast.node("operand").cloned();
    }
    if cast.is("Name") {
        let suffix = match language {
            "ruby" => ".to_f",
            "scala" => ".toDouble",
            _ => return None,
        };
        return Some(name(cast.str("name")?.strip_suffix(suffix)?));
    }
    if !cast.is("Call") {
        return None;
    }
    if matches!(language, "blood" | "kotlin") {
        let method = if language == "blood" {
            "to_f64"
        } else {
            "toDouble"
        };
        let (receiver, args) = method_call(cast, method)?;
        return args.is_empty().then_some(receiver);
    }
    let callee = cast.str("callee")?;
    let recognized = match language {
        "ada" => callee.eq_ignore_ascii_case("long_float"),
        "fortran" => callee.eq_ignore_ascii_case("real"),
        "go" => callee == "float64",
        "kova" => callee == "f64",
        "lean" => callee == "Float.ofInt",
        "nim" | "python" => callee == "float",
        "swift" => callee == "Double",
        _ => false,
    };
    if !recognized || shadowed(callee) {
        return None;
    }
    match cast.nodes("arguments").as_slice() {
        [arg] if language != "fortran" => Some((*arg).clone()),
        [arg, kind]
            if language == "fortran" && kind.is("Number") && kind.number("value") == Some(8.0) =>
        {
            Some((*arg).clone())
        }
        _ => None,
    }
}

fn mixed_operands(
    current: &Node,
    language: &str,
    type_of: &impl Fn(&Node) -> Option<String>,
    shadowed: &impl Fn(&str) -> bool,
) -> Option<Node> {
    let division = matches!(current.str("operator")?, "divide" | "realDivide")
        || (current.str("operator") == Some("floorDivide")
            && current.flag("slashDivision") == Some(true));
    let integer = |value: &Node| {
        let operand = promoted_integer(value, language, shadowed)?;
        (type_of(&operand).as_deref() == Some("integer")).then(|| operand.with("type", "integer"))
    };
    let left = current.node("left")?;
    let right = current.node("right")?;
    let promoted = (integer(left), integer(right));
    // A runtime exponent may be negative. Drop conversions only when the
    // underlying power still infers a real result without those conversions.
    if current.str("operator") == Some("power") {
        if promoted.0.is_none() && promoted.1.is_none() {
            return None;
        }
        let candidate = Node::new("Binary")
            .with("operator", "power")
            .with("left", promoted.0.unwrap_or_else(|| left.clone()))
            .with("right", promoted.1.unwrap_or_else(|| right.clone()));
        return (type_of(&candidate).as_deref() == Some("real")).then_some(candidate);
    }
    let mut result = match promoted {
        (Some(a), Some(b)) if division => current.clone().with("left", a).with("right", b),
        (Some(a), _) if valid_partner(type_of(right).as_deref(), division) => {
            current.clone().with("left", a)
        }
        (None, Some(b)) if valid_partner(type_of(left).as_deref(), division) => {
            current.clone().with("right", b)
        }
        _ => return None,
    };
    if division {
        result.set("operator", "realDivide");
    }
    Some(result)
}

fn valid_partner(kind: Option<&str>, division: bool) -> bool {
    kind == Some("real") || (division && kind == Some("integer"))
}

pub(super) fn resolve_expression(
    current: &Node,
    language: &str,
    type_of: impl Fn(&Node) -> Option<String>,
    shadowed: impl Fn(&str) -> bool,
    source: &LibrarySource,
) -> Option<Node> {
    if language.is_empty()
        || current
            .str("library")
            .is_some_and(|library| !library.is_empty())
    {
        return None;
    }
    let (language, version) = split_version(language);
    if current.is("CUnsignedCharCast")
        && matches!(language, "c" | "objc")
        && let Some(operand) = current.node("operand").filter(|node| node.is("Index"))
        && let (Some(array), Some(index)) = (operand.node("array"), operand.node("index"))
        && type_of(array).as_deref() == Some("text")
        && type_of(index).as_deref() == Some("integer")
    {
        return operation("TextUtf8Byte")?.expression(vec![array.clone(), index.clone()]);
    }
    // A real product already rounds to binary64 in the meta language.
    if language == "go"
        && current.is("Call")
        && current.str("callee") == Some("float64")
        && let [operand] = current.nodes("arguments").as_slice()
        && operand.is("Binary")
        && operand.str("operator") == Some("multiply")
        && type_of(operand).as_deref() == Some("real")
        && !shadowed("float64")
    {
        return Some((*operand).clone());
    }
    if current.is("Binary")
        && let Some(promoted) = mixed_operands(current, language, &type_of, &shadowed)
    {
        return Some(promoted);
    }
    if current.is("Binary") && language == "ada" {
        return ada_text_lengths(current, &type_of, source, &shadowed);
    }
    if current.is("Binary") && language == "pascal" {
        return pascal_scalar_length(current, &type_of, &shadowed);
    }
    if current.is("Binary") && language == "python" && version == Some("2") {
        return python2_scalar_length(current, &type_of, source, &shadowed);
    }
    if current.is("Binary") && matches!(language, "csharp" | "vb") {
        return dotnet_scalar_length(current, language, &type_of, source, &shadowed);
    }
    if !matches!(current.kind.as_str(), "Name" | "Call" | "Method") {
        return None;
    }
    if language == "rocq"
        && let Some(length) = rocq_text_length(current, &type_of, &shadowed)
    {
        return Some(length);
    }
    let numeric = |value: &Node| matches!(type_of(value).as_deref(), Some("integer" | "real"));
    if (language == "java" && version != Some("1.4")
        || matches!(language, "groovy" | "kotlin" | "scala")
            && source.imports.is_empty()
            && !shadowed("code-point-count"))
        && let Some(count) = whole_code_point_count(current, &type_of, language)
    {
        return Some(count);
    }
    if let Some((form, member, mut receiver)) = member_access(current) {
        if language == "rust"
            && form == "method"
            && member == "to_string"
            && let Some(value) = scalar_text(&receiver, type_of(&receiver).as_deref())
        {
            return Some(value);
        }
        if language == "java"
            && form == "method"
            && member == "length"
            && let Some(length) = java_scalar_length(&receiver, &type_of, source, &shadowed)
        {
            return Some(length);
        }
        if language == "cpp"
            && form == "method"
            && member == "size"
            && let Some(length) = cpp_decoded_length(&receiver, &type_of, source)
        {
            return Some(length);
        }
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
        if matches!(language, "java" | "groovy" | "scala")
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
            && let Some(count) = swift_string_view_length(&receiver, false, &type_of)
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
        if kind.as_deref() == Some("text")
            && (language != "cpp" || (receiver.is("Name") && cpp_header(source, "<string>")))
        {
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
    if let [left, right] = current.nodes("arguments").as_slice()
        && has_spelling("library-power", "call", callee, language)
        && !shadowed(callee)
        && !shadowed(callee.split(['.', ':']).next()?)
    {
        let binary = Node::new("Binary")
            .with("operator", "power")
            .with("left", (*left).clone())
            .with("right", (*right).clone());
        return Some(mixed_operands(&binary, language, &type_of, &shadowed).unwrap_or(binary));
    }
    // Resolve a(i) against the array binding in the current lexical scope.
    if matches!(language, "scala" | "vb" | "ada")
        && let [index] = current.nodes("arguments").as_slice()
        && let receiver = name(callee)
        && let Some(kind) = type_of(&receiver).filter(|kind| kind.starts_with("array"))
    {
        return Some(
            Node::new("Index")
                .with("array", receiver.with("type", kind))
                .with("index", (*index).clone()),
        );
    }
    let root = callee.split(['.', ':']).next()?;
    let shadowed = |word: &str| shadowed(word) || source.lua_bindings.contains(word);
    let zig_count = language == "zig" && callee == "std.unicode.utf8CountCodepoints";
    let builtin_length = matches!((language, root), ("go", "len") | ("julia", "length"))
        && current.str("sourceMember") == Some(root);
    if !builtin_length && shadowed(root) {
        return zig_count.then(|| current.clone().with("unresolvedMember", callee));
    }
    let args = current.nodes("arguments");
    if language == "gml"
        && callee == "chr"
        && let [value] = args.as_slice()
        && value.is("Number")
        && value.number("value") == Some(0.0)
    {
        return Some(text("\0"));
    }
    let standard_scalar_count: &[&str] = match (language, callee) {
        ("d", "std.utf.count") => &["import std.utf"],
        ("go", "utf8.RuneCountInString") => &["import \"unicode/utf8\""],
        ("nim", "unicode.runeLen") => &["import unicode", "import std/unicode"],
        ("zig", "std.unicode.utf8CountCodepoints")
            if current.flag("catchUnreachable") == Some(true) =>
        {
            &["const std = @ import ( std ) ;"]
        }
        _ => &[],
    };
    if standard_scalar_count
        .iter()
        .any(|import| source.imports.contains(*import))
        && let [text] = args.as_slice()
        && type_of(text).as_deref() == Some("text")
    {
        return text_length("TextLength", (*text).clone(), callee);
    }
    if zig_count {
        return Some(current.clone().with("unresolvedMember", callee));
    }
    let configured = match language {
        "csharp" | "vb" => {
            dotnet_encoded_text(current, "UTF8", language, &type_of, source, &shadowed)
                .and_then(|text| text_length("TextUtf8Length", text.clone(), callee))
        }
        "lua" => lua_scalar_count(callee, &args, version, &type_of, &shadowed),
        "matlab" => matlab_text_length(callee, &args, &type_of, &shadowed),
        "pascal" => pascal_encoded_length(current, "utf8encode", &type_of, &shadowed)
            .and_then(|text| text_length("TextUtf8Length", text.clone(), callee)),
        "perl" => perl_text_length(callee, &args, &type_of, source, &shadowed),
        "php" => php_scalar_count(callee, &args, &type_of),
        "python" if version == Some("2") => {
            python2_encoded_length(current, is_utf8_encoding, &type_of, source, &shadowed)
                .and_then(|text| text_length("TextUtf8Length", text, "len(decoded.encode(UTF-8))"))
        }
        "r" => r_text_length(callee, &args, &type_of, &shadowed),
        "swift" if version == Some("1") && callee == "count" && args.len() == 1 => {
            swift_string_view_length(args[0], true, &type_of)
        }
        _ => None,
    };
    if configured.is_some() {
        return configured;
    }
    // Sprint inserts spaces between adjacent non-string operands.
    if has_spelling("library-format-text", "call", callee, language) {
        if source.imports.contains("import \"fmt\"")
            && let [value] = args.as_slice()
            && let Some(result) = scalar_text(value, type_of(value).as_deref())
        {
            return Some(result);
        }
        return Some(current.clone().with("unresolvedMember", callee));
    }
    if has_spelling(ABS, "call", callee, language) {
        if let [value] = args.as_slice()
            && (numeric(value) || (value.is("Name") && type_of(value).is_none()))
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
                Some("text")
                    if (scalar || utf8) && !(language == "python" && version == Some("2")) =>
                {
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
