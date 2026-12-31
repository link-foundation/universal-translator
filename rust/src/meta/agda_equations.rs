//! Typed IO actions and continuation bindings. A statement yields an Outcome
//! so that control can leave nested loops without throwing exceptions.
use super::{Node, walk};
use regex::Regex;
use serde_json::Value as Json;
use std::sync::LazyLock;

pub(super) static DATA: LazyLock<Json> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/agda-equations.json"))
        .expect("Agda IO definitions")
});
pub(super) fn lines(key: &str) -> String {
    DATA[key]
        .as_array()
        .unwrap()
        .iter()
        .map(|s| format!("{}\n", s.as_str().unwrap()))
        .collect()
}
pub(super) static NUMERIC: LazyLock<String> = LazyLock::new(|| lines("numeric"));
pub(super) static LEGACY_PREFIX: LazyLock<String> = LazyLock::new(|| lines("library"));
pub(super) static PREVIOUS_PREFIX: LazyLock<String> =
    LazyLock::new(|| LEGACY_PREFIX.replace(&lines("legacyLineInput"), &lines("lineInput")));
pub(super) static PREFIX: LazyLock<String> = LazyLock::new(|| {
    SCALAR_PREFIX.replace(
        DATA["legacyDecimal"].as_str().unwrap(),
        lines("decimal").trim_end(),
    )
});
pub(super) static SCALAR_PREFIX: LazyLock<String> = LazyLock::new(|| {
    COLLECTION_PREFIX.replace(
        DATA["legacyScalarItem"].as_str().unwrap(),
        DATA["scalarItem"].as_str().unwrap(),
    )
});
pub(super) static COLLECTION_PREFIX: LazyLock<String> = LazyLock::new(|| {
    let mut library = PREVIOUS_PREFIX.clone();
    for (before, after) in DATA["collectionUpdates"].as_object().unwrap() {
        library = library.replace(before.as_str(), after.as_str().unwrap());
    }
    library
});
pub(super) static BOOLEAN_COMPARISON: LazyLock<String> =
    LazyLock::new(|| lines("booleanComparison"));
pub(super) static BYTE_STREAM: LazyLock<String> = LazyLock::new(|| lines("byteStream"));
pub(super) static FLOOR_DIVISION: LazyLock<String> = LazyLock::new(|| lines("floorDivision"));
pub(super) static PREDICATES: LazyLock<String> = LazyLock::new(|| lines("predicates"));
pub(super) static CHUNKS: LazyLock<String> = LazyLock::new(|| lines("chunks"));
pub(super) static ITEM_GROWTH: LazyLock<String> = LazyLock::new(|| lines("itemGrowth"));
pub(super) static GROWTH: LazyLock<String> = LazyLock::new(|| lines("growth"));
pub(super) static COMMAND_LINE: LazyLock<String> = LazyLock::new(|| lines("commandLine"));
pub(super) static FILESYSTEM: LazyLock<String> = LazyLock::new(|| lines("filesystem"));
pub(super) static CHARACTER_INPUT: LazyLock<String> = LazyLock::new(|| lines("characterInput"));
pub(super) static RANDOM: LazyLock<String> = LazyLock::new(|| lines("random"));
pub(super) static NETWORK: LazyLock<String> = LazyLock::new(|| lines("network"));
pub(super) static IDENT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("^[a-zA-Z][a-zA-Z0-9]*(?:-[a-zA-Z0-9]+)*$").unwrap());
fn id(prefix: &str, key: &str) -> Option<String> {
    let key = key.replace('_', "-");
    IDENT.is_match(&key).then(|| format!("{prefix}-{key}"))
}
fn ty(key: &str) -> Option<&'static str> {
    DATA["types"][key].as_str()
}
fn number(value: f64, real: bool) -> Option<String> {
    if !value.is_finite()
        || value.abs() > 9_007_199_254_740_991.0
        || value == 0.0 && value.is_sign_negative()
    {
        return None;
    }
    if real {
        let s = if value.fract() == 0.0 {
            format!("{:.1}", value.abs())
        } else {
            // Display emits plain decimal digits even for tiny reals.
            value.abs().to_string()
        };
        return Some(if value < 0.0 {
            format!("(decimal (primFloatNegate {s}))")
        } else {
            format!("(decimal {s})")
        });
    }
    if value.fract() != 0.0 {
        return None;
    }
    Some(if value < 0.0 {
        format!("(integer (negsuc {}))", -value - 1.0)
    } else {
        format!("(integer (pos {value}))")
    })
}
fn call(x: &Node) -> Option<String> {
    let args = x.nodes("arguments");
    let mut terms = if x.is("ObjectConstruction") {
        vec![id("c", x.str("className")?)?]
    } else if x.is("Call") {
        vec![id("f", x.str("callee")?)?]
    } else {
        let key = if x.is("CollectionCall") {
            x.str("operation")?
        } else {
            &x.kind
        };
        let spec = &DATA["calls"][key];
        if x.flag("includeProgram") == Some(true) || spec[1].as_u64()? != args.len() as u64 {
            return None;
        }
        vec![spec[0].as_str()?.to_owned()]
    };
    for arg in args {
        terms.push(expr(arg)?);
    }
    Some(format!("({})", terms.join(" ")))
}
fn shown(x: &Node) -> Option<String> {
    let f = match if x.is("Text") { "text" } else { x.str("type")? } {
        "integer" => "asInt",
        "real" => "asDecimal",
        "boolean" => "asBool",
        "text" => "asText",
        _ => return None,
    };
    Some(format!("({f} {})", expr(x)?))
}
fn boolean_inequality(x: &Node) -> bool {
    x.is("Binary")
        && x.str("operator") == Some("notEqual")
        && ["left", "right"]
            .iter()
            .all(|field| x.node(field).and_then(|v| v.str("type")) == Some("boolean"))
}
fn binary(x: &Node) -> Option<String> {
    let operator = x.str("operator")?;
    if matches!(operator, "equal" | "notEqual")
        && x.node("left")?.str("type") == Some("boolean")
        && x.node("right")?.str("type") == Some("boolean")
    {
        return Some(format!(
            "({operator}B {} {})",
            expr(x.node("left")?)?,
            expr(x.node("right")?)?
        ));
    }
    let mut key = operator.to_owned();
    let expected = if [x, x.node("left")?, x.node("right")?]
        .iter()
        .any(|v| v.str("type") == Some("real"))
    {
        if key != "realDivide" {
            key.push_str("-real");
        }
        "real"
    } else if matches!(key.as_str(), "and" | "or") {
        "boolean"
    } else {
        "integer"
    };
    let op = DATA["ops"][&key].as_str()?;
    let operand = |field: &str| {
        let v = x.node(field)?;
        if expected == "real" && v.str("type") == Some("integer") {
            if v.is("Number") {
                return number(v.number("value")?, true);
            }
            return Some(format!("(toFloat {})", expr(v)?));
        }
        if v.str("type")? != expected {
            return None;
        }
        expr(v)
    };
    Some(format!("({op} {} {})", operand("left")?, operand("right")?))
}
fn list(items: Vec<&Node>, emit: fn(&Node) -> Option<String>) -> Option<String> {
    items
        .into_iter()
        .rev()
        .try_fold("empty".to_owned(), |tail, x| {
            Some(format!("(cons {} {tail})", emit(x)?))
        })
}
// Keep the list spine short without increasing the application depth budget.
fn array_literal(mut items: Vec<&Node>) -> Option<String> {
    if items.len() <= 256 {
        return list(items, expr);
    }
    let right = items.split_off(items.len() / 2);
    Some(format!(
        "(joinChunks {} {})",
        array_literal(items)?,
        array_literal(right)?
    ))
}
fn expr(x: &Node) -> Option<String> {
    let get = |key: &str| expr(x.node(key)?);
    Some(match x.kind.as_str() {
        "ProcessArguments" if x.flag("includeProgram") == Some(true) => "(programArguments)".into(),
        "Number" => return number(x.number("value")?, x.str("type") == Some("real")),
        "Text" => {
            let s = x.str("value")?;
            if s.chars().any(|c| {
                (c.is_control() && !matches!(c, '\n' | '\r' | '\t'))
                    || matches!(c, '\u{2028}' | '\u{2029}')
            }) {
                return None;
            }
            format!("(string {})", serde_json::to_string(s).ok()?)
        }
        "Boolean" => format!("(boolean {})", x.flag("value")?),
        "Name" => format!("(fetch {})", id("v", x.str("name")?)?),
        "Unary" if x.str("operator") == Some("negate") => {
            let op = match x.node("operand")?.str("type")? {
                "real" => "negateF",
                "integer" => "negateI",
                _ => return None,
            };
            format!("({op} {})", get("operand")?)
        }
        "Unary"
            if x.str("operator") == Some("not")
                && x.node("operand")?.str("type") == Some("boolean") =>
        {
            format!("(notB {})", get("operand")?)
        }
        "Binary" => return binary(x),
        "ArrayLiteral" => return array_literal(x.nodes("elements")),
        "Length" => format!("(lengthOf {})", get("array")?),
        "Index" => format!("(indexOf {} {})", get("array")?, get("index")?),
        "NewArray" => format!("(fill {} {})", get("length")?, get("fill")?),
        "Interpolation" => format!("(interpolate {})", list(x.nodes("parts"), shown)?),
        "ObjectFieldRead" if x.node("object")?.is("ObjectSelf") => {
            format!("(getField self {})", member_name(x.str("property")?)?)
        }
        "MethodCall" => format!(
            "({} {} {} {})",
            if x.str("type") == Some("nothing") {
                "runMethod"
            } else {
                "readMethod"
            },
            get("object")?,
            member_name(x.str("property")?)?,
            list(x.nodes("arguments"), expr)?
        ),
        "FunctionReference" => format!(
            "({} {})",
            if x.str("type") == Some("function<;integer>") {
                "worker"
            } else {
                "callback"
            },
            id("f", x.str("name")?)?
        ),
        "Invoke" => {
            let [arg]: [&Node; 1] = x.nodes("arguments").try_into().ok()?;
            format!("(invoke {} {})", get("target")?, expr(arg)?)
        }
        "Lambda" if x.str("type") == Some("function<integer;integer>") => {
            let [name]: [String; 1] = x.texts("parameters").try_into().ok()?;
            format!("(closure (λ {} → {}))", id("v", &name)?, get("body")?)
        }
        _ => return call(x),
    })
}
fn statement(s: &Node) -> Option<String> {
    let get = |key: &str| expr(s.node(key)?);
    let body = |key: &str| block(s.node(key)?);
    let var = |field: &str| id("v", s.str(field)?);
    Some(match s.kind.as_str() {
        "ObjectFieldWrite" if s.node("object")?.is("ObjectSelf") => format!(
            "(setField self {} {})",
            member_name(s.str("property")?)?,
            get("value")?
        ),
        "PrintError" => format!(
            "({} {})",
            if s.flag("newline") == Some(true) {
                "errorLine"
            } else {
                "errorWrite"
            },
            shown(s.node("value")?)?
        ),
        "Print" => format!(
            "({} {})",
            if s.flag("newline") == Some(true) {
                "line"
            } else {
                "write"
            },
            shown(s.node("value")?)?
        ),
        "Evaluate" => format!("(effect {})", get("expression")?),
        "Return" => format!(
            "(yield {})",
            if s.node("value").is_some() {
                get("value")?
            } else {
                "unit".to_owned()
            }
        ),
        "Assignment" if s.str("operator") == Some("=") => {
            format!("(assign {} {})", var("name")?, get("value")?)
        }
        "ArrayAppend" => {
            let array = s.node("array")?;
            if !array.is("Name") {
                return None;
            }
            let append = match (array.str("type")?, s.node("value")?.str("type")?) {
                ("array", "integer") => "appendInt",
                ("array<text>", "text") | ("array<real>", "real") => "appendItem",
                _ => return None,
            };
            format!(
                "({append} {} {})",
                id("v", array.str("name")?)?,
                get("value")?
            )
        }
        "IndexAssignment" => format!(
            "(replace {} {} {})",
            var("name")?,
            get("index")?,
            get("value")?
        ),
        "LoopControl" => match s.str("action")? {
            "break" => "(stopLoop unit)".to_owned(),
            "continue" => "(skipRest unit)".to_owned(),
            _ => return None,
        },
        "While" => format!("(while {} {})", get("condition")?, body("body")?),
        "If" if s.node("otherwise").is_some() => format!(
            "(branch {} {} {})",
            get("condition")?,
            body("then")?,
            body("otherwise")?
        ),
        "If" => format!("(whenTrue {} {})", get("condition")?, body("then")?),
        "ForEach" => format!(
            "(each {} {} (λ {} → {}))",
            ty(s.str("type")?)?,
            get("array")?,
            var("variable")?,
            body("body")?
        ),
        "CountingLoop" if s.get("step").is_none() => format!(
            "(counting {} {} (λ {} → {}))",
            get("start")?,
            get("end")?,
            var("variable")?,
            body("body")?
        ),
        _ => return None,
    })
}
fn local(s: &Node, value: &str, tail: &str) -> Option<String> {
    Some(format!(
        "(local {} {value} (λ {} → {tail}))",
        ty(s.str("type")?)?,
        id("v", s.str("name")?)?
    ))
}
fn block(b: &Node) -> Option<String> {
    if b.is("If") {
        return Some(format!("(next {} done)", statement(b)?));
    }
    let mut tail = "done".to_owned();
    let statements = b.nodes("statements");
    // Group long output sequences without increasing the parser depth limit.
    const SIZE: usize = 64;
    if statements.len() > SIZE
        && statements
            .iter()
            .all(|s| s.is("Print") || s.is("PrintError"))
    {
        for group in statements.rchunks(SIZE) {
            let mut output = "done".to_owned();
            for s in group.iter().rev() {
                output = format!("(next {} {output})", statement(s)?);
            }
            tail = format!("(next {output} {tail})");
        }
        return Some(tail);
    }
    for s in statements.into_iter().rev() {
        tail = match s.kind.as_str() {
            "Blank" => continue,
            "Comment" => {
                // Parentheses locate the comment on the following action, even done.
                let text = comment_text(s.str("text")?);
                format!("(\n    -- {text}\n    {tail})")
            }
            "Declaration" => local(s, &expr(s.node("value")?)?, &tail)?,
            _ => format!("(next {} {tail})", statement(s)?),
        };
    }
    Some(tail)
}
// A four-space continuation belongs to the same equation or declaration.
// Adjacent action comments each have their own parentheses.
fn comment_text(text: &str) -> String {
    let mut result = String::new();
    let mut chars = text.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\n' || (c == '\r' && chars.peek() != Some(&'\n')) {
            result.push_str("\n    -- ");
        } else {
            result.push(c);
        }
    }
    result
}

fn comments(body: &mut String, owner: &Node, indent: &str) {
    for comment in owner.texts("comments") {
        body.push_str(indent);
        body.push_str("-- ");
        body.push_str(&comment_text(&comment));
        body.push('\n');
    }
}
fn equation(f: &Node) -> Option<String> {
    let name = id("f", f.str("name")?)?;
    let mut lhs = vec![name.clone()];
    let mut sig = Vec::new();
    let mut code = block(f.node("body")?)?;
    let params = f.nodes("parameters");
    for p in &params {
        lhs.push(id("a", p.str("name")?)?);
        sig.push(ty(p.str("type")?)?);
    }
    for (i, p) in params.iter().enumerate().rev() {
        code = local(p, &lhs[i + 1], &code)?;
    }
    let result = f.str("returnType")?;
    sig.push(ty(result)?);
    let run = if result == "nothing" {
        "execute"
    } else {
        "valueOf"
    };
    Some(format!(
        "  {name} : IO {}\n  {} = ({run} {code})\n",
        sig.join(" → IO "),
        lhs.join(" ")
    ))
}
#[derive(Default)]
pub(super) struct RuntimeFeatures {
    pub cli: bool,
    pub floor_division: bool,
    pub predicates: bool,
    pub byte_stream: bool,
    pub character_input: bool,
    pub filesystem: bool,
    pub boolean_comparison: bool,
    pub random: bool,
    pub network: bool,
}
// A read-back source tree has declarations and main actions in one list.
fn returns_status(program: &Node) -> bool {
    let items = match program.node("main") {
        Some(body) => body.nodes("statements"),
        None => program.nodes("items"),
    };
    items
        .iter()
        .any(|item| item.is("Return") && item.node("value").is_some())
}

pub(super) fn runtime_features(program: &Node) -> RuntimeFeatures {
    let mut flags = RuntimeFeatures {
        cli: returns_status(program),
        ..RuntimeFeatures::default()
    };
    walk(program, |x| {
        flags.cli |= x.is("ProcessArguments") && x.flag("includeProgram") == Some(true);
        flags.floor_division |= x.str("operator") == Some("floorDivide");
        flags.predicates |= x.is("Unary") || x.str("operation") == Some("map-has");
        flags.boolean_comparison |= boolean_inequality(x);
        flags.byte_stream |= x.is("ReadByte") || x.is("WriteByte");
        flags.filesystem |= DATA["calls"]
            .get(&x.kind)
            .is_some_and(|spec| spec[2] == "filesystem");
        flags.character_input |= x.is("ReadCharacter");
        flags.random |= x.is("RandomBelow");
        flags.network |= x.kind.starts_with("Tcp")
            || [x.str("type"), x.str("returnType")]
                .into_iter()
                .any(|t| matches!(t, Some("tcp-stream" | "tcp-listener")));
    });
    flags
}
fn needs_io(program: &Node) -> bool {
    let mut needed = false;
    walk(program, |x| {
        needed |= DATA["calls"].get(&x.kind).is_some()
            || matches!(
                x.kind.as_str(),
                "PrintError"
                    | "While"
                    | "ForEach"
                    | "ArrayLiteral"
                    | "CollectionCall"
                    | "NewArray"
                    | "Lambda"
                    | "Invoke"
                    | "Interpolation"
                    | "ArrayAppend"
                    | "Assignment"
                    | "IndexAssignment"
            )
            || matches!(x.str("operator"), Some("divide" | "remainder"))
                && x.node("right").is_some_and(|v| !v.is("Number"))
            || x.str("operator") == Some("equal")
                && x.node("left").and_then(|v| v.str("type")) == Some("boolean")
            || x.str("type") == Some("real")
            || x.is("Function")
                && x.nodes("parameters")
                    .iter()
                    .any(|p| p.str("type") == Some("array"))
            || x.is("Number") && x.number("value").is_some_and(|n| n < 0.0)
            || matches!(
                x.str("operator"),
                Some(
                    "not"
                        | "notEqual"
                        | "greater"
                        | "greaterOrEqual"
                        | "subtract"
                        | "floorDivide"
                        | "power"
                        | "negate"
                )
            )
            || x.is("Evaluate") && x.node("expression").is_some_and(|e| e.is("Call"))
            || x.is("CountingLoop")
                && x.node("body")
                    .is_some_and(|b| b.nodes("statements").len() != 1)
            || x.is("If") && x.node("otherwise").is_none()
            || x.is("Function")
                && x.node("body").is_some_and(|b| {
                    let body = b.nodes("statements");
                    body.len() > 1 || body.first().is_some_and(|s| s.is("If"))
                });
    });
    needed
}
fn definitions(program: &Node) -> Option<String> {
    let mut body = String::new();
    comments(&mut body, program, "");
    if !body.is_empty() {
        body.push('\n');
    }
    let functions = program.nodes("functions");
    let classes = program.nodes("definitions");
    if !functions.is_empty() || !classes.is_empty() {
        body.push_str("{-# NON_TERMINATING #-}\nmutual\n");
        for c in classes {
            comments(&mut body, c, "  ");
            body.push_str(&class_definition(c)?);
        }
        for f in functions {
            comments(&mut body, f, "  ");
            body.push_str(&equation(f)?);
        }
        body.push('\n');
    }
    Some(body)
}

// Cutting between comments would split a nested continuation. The fragment
// uses the same IO terms as a module, which supplies the runtime and free
// variables. Unknown numeric and display operands default to Int.
pub(crate) fn fragment(program: &Node) -> Option<String> {
    if !program.texts("imports").is_empty()
        || !program.nodes("imports").is_empty()
        || !program.nodes("definitions").is_empty()
    {
        return None;
    }
    let mut free = false;
    let typed = super::rewrite(program.clone(), |mut item| {
        if item.str("type").is_none()
            && (matches!(item.kind.as_str(), "Name" | "Call" | "AbsoluteValue")
                || item
                    .str("operation")
                    .and_then(|name| super::collections::OPERATIONS.get(name))
                    .is_some_and(|spec| spec.result == "element"))
        {
            free = true;
            item.set("type", "integer");
        }
        item
    });
    if !free && !returns_status(&typed) && !needs_io(&typed) {
        return None;
    }
    if !typed.nodes("functions").is_empty() {
        let mut text = definitions(&typed)?;
        text.pop();
        return (text.encode_utf16().count() <= 64000 && super::agda_reader::within_limits(&text))
            .then_some(text);
    }
    let mut items: Vec<_> = typed
        .texts("comments")
        .into_iter()
        .map(|text| Node::new("Comment").with("text", text))
        .collect();
    items.extend(typed.node("main")?.node_list("statements"));
    let value = if let [item] = items.as_slice()
        && item.is("Evaluate")
    {
        Some(expr(item.node("expression")?)?)
    } else {
        None
    };
    let text = match value {
        Some(text) if text != "empty" => text,
        _ => block(&super::block(items))?,
    };
    (text.encode_utf16().count() <= 64000 && super::agda_reader::valid_application(&text))
        .then(|| format!("{text}\n"))
}
pub(crate) fn plan(program: &Node) -> Option<String> {
    if let Some(selection) = super::agda_selection::plan(program) {
        return Some(selection);
    }
    let imports = program.texts("imports");
    if !program.is("Program")
        || !program.nodes("imports").is_empty()
        || (program.nodes("definitions").is_empty()
            && !imports.iter().any(|s| s == "#include <iostream>")
            && !returns_status(program)
            && !needs_io(program))
    {
        return None;
    }
    let mut body = definitions(program)?;
    let flags = runtime_features(program);
    let standard = DATA["standardImports"].as_array()?;
    if !((flags.cli || flags.byte_stream) && imports == ["#include <stdio.h>"])
        && imports
            .iter()
            .any(|item| !standard.iter().any(|v| v == item.as_str()))
    {
        return None;
    }
    let (cli, execute) = if flags.cli {
        (COMMAND_LINE.as_str(), "executeStatus")
    } else {
        ("", "execute")
    };
    body.push_str(&format!(
        "main : IO ⊤\nmain = ({execute} {})\n",
        block(program.node("main")?)?
    ));
    if body.encode_utf16().count() > 64000 || !super::agda_reader::within_limits(&body) {
        return None;
    }
    let helpers = super::agda_reader::expression_helpers(&body)?;
    let chunks = if helpers.joined { CHUNKS.as_str() } else { "" };
    let numeric = if helpers.numbers {
        NUMERIC.as_str()
    } else {
        ""
    };
    let net = if flags.network { NETWORK.as_str() } else { "" };
    let growth = if helpers.integers {
        GROWTH.as_str()
    } else {
        ""
    };
    let items = if helpers.items {
        ITEM_GROWTH.as_str()
    } else {
        ""
    };
    let floor = if flags.floor_division {
        FLOOR_DIVISION.as_str()
    } else {
        ""
    };
    let predicates = if flags.predicates {
        PREDICATES.as_str()
    } else {
        ""
    };
    let comparison = if flags.boolean_comparison {
        BOOLEAN_COMPARISON.as_str()
    } else {
        ""
    };
    let stream = if flags.byte_stream {
        BYTE_STREAM.as_str()
    } else {
        ""
    };
    let character = if flags.character_input {
        CHARACTER_INPUT.as_str()
    } else {
        ""
    };
    let filesystem = if flags.filesystem {
        FILESYSTEM.as_str()
    } else {
        ""
    };
    let random = if flags.random { RANDOM.as_str() } else { "" };
    Some(format!(
        "{}{cli}{growth}{items}{floor}{predicates}{comparison}{stream}{character}{filesystem}{random}{numeric}{chunks}{net}\n{body}",
        PREFIX.as_str()
    ))
}
pub(super) fn supports(term: &str) -> bool {
    DATA["capabilities"]
        .as_array()
        .unwrap()
        .iter()
        .any(|v| v == term)
}

fn member_name(key: &str) -> Option<String> {
    Some(format!("\"{}\"", id("m", key)?.strip_prefix("m-")?))
}
fn class_definition(c: &Node) -> Option<String> {
    let parameters = c.texts("parameters");
    let fields = c.nodes("fields");
    if !c.is("ClassDefinition")
        || c.flag("hasConstructor") != Some(true)
        || fields.len() != parameters.len()
    {
        return None;
    }
    let class = id("c", c.str("name")?)?;
    let mut lhs = vec![class.clone()];
    for p in &parameters {
        lhs.push(id("a", p)?);
    }
    let mut table = "newMap".to_owned();
    for (i, field) in fields.into_iter().enumerate().rev() {
        if field.str("parameter")? != parameters[i] {
            return None;
        }
        table = format!(
            "(initialize {} {} {table})",
            member_name(field.str("name")?)?,
            lhs[i + 1]
        );
    }
    let mut methods = "[]".to_owned();
    for m in c.nodes("methods").into_iter().rev() {
        let mut code = block(m.node("body")?)?;
        for (i, p) in m.nodes("parameters").into_iter().enumerate().rev() {
            code = format!(
                "(parameter params (pos {i}) (λ {} → {code}))",
                id("v", p.str("name")?)?
            );
        }
        methods = format!(
            "(member (method {} (λ self params → {code})) {methods})",
            member_name(m.str("name")?)?
        );
    }
    Some(format!(
        "  {class} : {}IO Object\n  {} = (build {table} {methods})\n",
        "IO Int → ".repeat(parameters.len()),
        lhs.join(" ")
    ))
}
