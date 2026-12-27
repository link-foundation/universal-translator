//! Evaluate immutable, literal-backed string_view constructors in a closed main.
use super::cpp_characters::character_code;
use crate::meta::{Node, text};
use crate::source_origins::inherit;
use std::collections::HashMap;

struct Binding {
    value: Node,
    printed: bool,
}
type Bindings = HashMap<String, Binding>;

// C++ hex escapes consume all following hex digits, octal at most three.
// Only decode escapes whose byte is independently an ASCII character.
fn literal(mut raw: &str) -> Option<String> {
    let mut result = String::new();
    while let Some((prefix, rest)) = raw.split_once('\\') {
        result.push_str(prefix);
        let escape = match rest.as_bytes().first()? {
            b'x' => 1 + rest[1..].bytes().take_while(u8::is_ascii_hexdigit).count(),
            b'0'..=b'7' => rest
                .bytes()
                .take(3)
                .take_while(|c| matches!(*c, b'0'..=b'7'))
                .count(),
            _ => 1,
        };
        let token = raw.get(prefix.len()..prefix.len() + escape + 1)?;
        result.push(char::from(character_code(token)?));
        raw = rest.get(escape..)?;
    }
    result.push_str(raw);
    Some(result)
}

fn integer(item: &Node, bindings: &Bindings) -> Option<i32> {
    let arg = if item.is("Name") {
        &bindings.get(item.str("name")?)?.value
    } else {
        item
    };
    if !arg.is("Number") || arg.str("type")? != "integer" {
        return None;
    }
    arg.number("value")
        .filter(|n| n.fract() == 0.0 && n.abs() <= 32767.0)
        .map(|n| n as i32)
}

fn bound(arg: &Node, bindings: &Bindings) -> Option<usize> {
    usize::try_from(integer(arg, bindings)?).ok()
}

fn literal_view(raw: &str, args: &[&Node], bindings: &Bindings) -> Option<String> {
    let value = literal(raw)?;
    match args {
        // The pointer-only overload stops at the first NUL.
        [] => Some(value.split('\0').next()?.to_owned()),
        [count] => {
            let prefix = value.get(..bound(count, bindings)?)?;
            (!prefix.contains('\0')).then(|| prefix.to_owned())
        }
        _ => None,
    }
}

// substr clips the byte count but throws for an invalid position.
// str::get also rejects ranges that cut through a UTF-8 scalar.
fn substring(call: &Node, bindings: &Bindings) -> Option<String> {
    let id = call.str("callee")?.strip_suffix(".substr")?;
    let previous = bindings.get(id)?.value.str("value")?;
    let (start, count) = match call.nodes("arguments").as_slice() {
        [] => (0, previous.len()),
        [pos] => (bound(pos, bindings)?, previous.len()),
        [pos, len] => (bound(pos, bindings)?, bound(len, bindings)?),
        _ => return None,
    };
    previous
        .get(start..(start + count).min(previous.len()))
        .map(str::to_owned)
}

fn view(args: &[&Node], bindings: &Bindings) -> Option<String> {
    match args {
        [first, rest @ ..] if first.is("CppStringLiteral") => {
            literal_view(first.str("raw")?, rest, bindings)
        }
        [arg] if arg.is("Name") => Some(
            bindings
                .get(arg.str("name")?)?
                .value
                .str("value")?
                .to_owned(),
        ),
        [arg] if arg.is("Call") => substring(arg, bindings),
        _ => None,
    }
}

fn declaration(item: &Node, bindings: &Bindings, imported: bool) -> Option<Node> {
    let init = item.node("value")?;
    if item.flag("mutable") == Some(true)
        || bindings.contains_key(item.str("name")?)
        || !init.is("CppDirectInitializer")
    {
        return None;
    }
    let args = init.nodes("arguments");
    match item.str("cppType")? {
        "source:int" | "source:const int" => {
            let [arg] = args.as_slice() else { return None };
            integer(arg, bindings)?;
            arg.is("Number").then(|| (*arg).clone())
        }
        "source:std :: string_view" | "source:const std :: string_view" => Some(inherit(
            text(view(&args, bindings)?).with("type", "text"),
            init,
        )),
        "source:string_view" | "source:const string_view" if imported => Some(inherit(
            text(view(&args, bindings)?).with("type", "text"),
            init,
        )),
        _ => None,
    }
}

fn printed(item: &Node, bindings: &mut Bindings) -> Option<Node> {
    match item.kind.as_str() {
        "Interpolation" => {
            let parts = item
                .nodes("parts")
                .into_iter()
                .map(|part| printed(part, bindings))
                .collect::<Option<Vec<_>>>()?;
            Some(item.clone().with("parts", parts))
        }
        "Text" => Some(item.clone()),
        "Number" if integer(item, bindings).is_some() => Some(item.clone()),
        "Name" => {
            let binding = bindings.get_mut(item.str("name")?)?;
            binding.printed = true;
            Some(item.clone().with("type", binding.value.str("type")?))
        }
        _ => None,
    }
}

// Validate all uses before removing imports and folding intermediate views.
fn lower_main(main: &Node, mut imported: bool) -> Option<Node> {
    let mut bindings = Bindings::new();
    let mut statements = Vec::new();
    for item in main.nodes("statements") {
        match item.kind.as_str() {
            "Import" if item.str("text")? == "using std::string_view" => imported = true,
            "Declaration" => {
                let value = declaration(item, &bindings, imported)?;
                let mut local = item
                    .clone()
                    .with("type", value.str("type")?)
                    .with("value", value.clone());
                local.remove("cppType");
                local.remove("cppFileOrder");
                bindings.insert(
                    item.str("name")?.to_owned(),
                    Binding {
                        value,
                        printed: false,
                    },
                );
                statements.push(local);
            }
            "Print" => statements.push(
                item.clone()
                    .with("value", printed(item.node("value")?, &mut bindings)?),
            ),
            "Blank" | "Comment" => statements.push(item.clone()),
            _ => return None,
        }
    }
    if !bindings.values().any(|b| b.printed && b.value.is("Text")) {
        return None;
    }
    statements.retain(|s| {
        !s.is("Declaration")
            || s.str("name")
                .and_then(|id| bindings.get(id))
                .is_some_and(|b| b.printed)
    });
    Some(main.clone().with("statements", statements))
}

pub(super) fn lower(program: Node, to: &str) -> Node {
    let imports = program.texts("imports");
    if to != "cpp"
        && imports.iter().any(|s| s == "#include <string_view>")
        && program.nodes("functions").is_empty()
        && program.nodes("mainParameters").is_empty()
        && let Some(main) = program.node("main").and_then(|block| {
            lower_main(block, imports.iter().any(|s| s == "using std::string_view"))
        })
    {
        return program.with("main", main);
    }
    program
}
