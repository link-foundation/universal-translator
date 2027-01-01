use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use super::emitter::Emitter;
use super::languages::{IntegerDivision, Syntax};
use super::objpak_reader::LibrarySource;
use super::versions::split_version;
use crate::meta::runtime_operations::{
    OPERATIONS, is_random_bound, operation, uses_native_byte_text,
};
use crate::meta::{GrammarError, Node, number, rewrite, walk};

const MARKER: &str = "Universal Translator Unicode scalar operation:";
const UTF16_MARKER: &str = "Universal Translator UTF-16 operation:";
const UTF8_MARKER: &str = "Universal Translator UTF-8 operation:";
const BINARY64_MARKER: &str = "Universal Translator binary64 operation:";
const RADIX_MARKER: &str = "Universal Translator integer radix operation:";
const RANDOM_MARKER: &str = "Universal Translator bounded random operation:";
const ROUNDING_MARKER: &str = "Universal Translator rounding operation:";
const IO_MARKER: &str = "Universal Translator I/O operation:";
const IO_HELPERS: [(&str, &str); 32] = [
    ("ThreadStart", "ut_thread_start"),
    ("ThreadJoin", "ut_thread_join"),
    ("TcpListen", "ut_tcp_listen"),
    ("TcpLocalPort", "ut_tcp_local_port"),
    ("TcpConnect", "ut_tcp_connect"),
    ("TcpAccept", "ut_tcp_accept"),
    ("TcpSend", "ut_tcp_send"),
    ("TcpReceive", "ut_tcp_receive"),
    ("TcpClose", "ut_tcp_close"),
    ("PrintInteger", "ut_print_integer"),
    ("IntegerText", "ut_integer_text"),
    ("ProcessArguments", "ut_process_arguments"),
    ("ReadCharacter", "ut_read_character"),
    ("ReadLine", "ut_read_line"),
    ("ReadFile", "ut_read_file"),
    ("ReadFileLines", "ut_read_file_lines"),
    ("WriteFile", "ut_write_file"),
    ("AppendFile", "ut_append_file"),
    ("IsFile", "ut_is_file"),
    ("IsDirectory", "ut_is_directory"),
    ("IsSymlink", "ut_is_symlink"),
    ("ListDirectory", "ut_list_directory"),
    ("RealPath", "ut_real_path"),
    ("FileSize", "ut_file_size"),
    ("MakeDirectory", "ut_make_directory"),
    ("RemoveFile", "ut_remove_file"),
    ("RemoveDirectory", "ut_remove_directory"),
    ("RenamePath", "ut_rename_path"),
    ("TryTruncateFile", "ut_try_truncate_file"),
    ("ReadFileBytes", "ut_read_file_bytes"),
    ("CollectionCall", "ut_collection"),
    ("WriteFileBytes", "ut_write_file_bytes"),
];
const MARKERS: [&str; 8] = [
    RADIX_MARKER,
    ROUNDING_MARKER,
    IO_MARKER,
    MARKER,
    UTF16_MARKER,
    UTF8_MARKER,
    BINARY64_MARKER,
    RANDOM_MARKER,
];

pub(super) fn abs_helper(node: &Node) -> &'static str {
    if node.str("type") == Some("real") {
        "RealAbs"
    } else {
        "IntegerAbs"
    }
}
fn read_arithmetic(kind: &str, args: &[Node]) -> Option<Node> {
    if matches!(kind, "RealRemainder" | "IntegerPower") {
        let operator = if kind == "IntegerPower" {
            "power"
        } else {
            "remainder"
        };
        let [left, right] = args else { return None };
        return Some(
            crate::meta::binary(operator, left.clone(), right.clone()).with("type", "real"),
        );
    }
    let (code, operands) = args.split_first()?;
    if !code.is("Number") {
        return None;
    }
    let operator = crate::meta::real_reductions::bash_operators(kind)
        .iter()
        .enumerate()
        .find_map(|(i, op)| (code.number("value") == Some((i + 1) as f64)).then_some(*op))?;
    if operator == "negate" {
        let [operand] = operands else {
            return None;
        };
        return Some(
            Node::new("Unary")
                .with("operator", operator)
                .with("operand", operand.clone())
                .with("type", "real"),
        );
    }
    let [left, right] = operands else {
        return None;
    };
    let result = if kind == "RealArithmetic" || matches!(operator, "power" | "remainder") {
        "real"
    } else {
        "boolean"
    };
    Some(crate::meta::binary(operator, left.clone(), right.clone()).with("type", result))
}

fn marker_for(kind: &str) -> &'static str {
    match kind {
        "IntegerAbs" | "RealAbs" | "Truncate" => ROUNDING_MARKER,
        "ParseIntegerRadix" | "FormatIntegerRadix" => RADIX_MARKER,
        "ReadByte" | "WriteByte" => IO_MARKER,
        "RandomBelow" => RANDOM_MARKER,
        "TextUtf16Length" => UTF16_MARKER,
        "TextUtf8Length" | "TextUtf8Byte" => UTF8_MARKER,
        "DecodeFloat64LE" | "EncodeFloat64LE" | "RealArithmetic" | "RealScalar"
        | "RealRemainder" | "IntegerPower" => BINARY64_MARKER,
        _ if IO_HELPERS.iter().any(|&(name, _)| name == kind) => IO_MARKER,
        _ => MARKER,
    }
}

fn marker_suffix(syntax: &Syntax) -> &'static str {
    if syntax.id == "rocq" { " *)" } else { "" }
}

static RUNTIMES: LazyLock<HashMap<String, HashMap<String, String>>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/runtime-operations.json"
    ))
    .expect("valid runtime operation data")
});

fn runtime(target: &str) -> Option<&'static HashMap<String, String>> {
    let (id, _) = split_version(target);
    RUNTIMES.get(target).or_else(|| {
        RUNTIMES.get(match id {
            "objc" => "c",
            "rattle" => "rust",
            _ => id,
        })
    })
}

fn runtime_body(target: &str, kind: &str) -> Option<&'static str> {
    runtime(target)
        .and_then(|operations| operations.get(kind))
        .or_else(|| {
            if target == "rattle" {
                RUNTIMES.get("rust")?.get(kind)
            } else if target == "cpp" && matches!(kind, "RandomBelow" | "ReadByte" | "WriteByte") {
                RUNTIMES.get("c")?.get(kind)
            } else {
                None
            }
        })
        .map(String::as_str)
}

fn input_runtime(target: &str) -> Option<&'static str> {
    match target {
        "r" => Some("r-input"),
        "gml" => Some("gml-input"),
        "c" | "objc" => Some("c-input"),
        _ => None,
    }
}

fn wide_runtime(target: &str) -> Option<&'static str> {
    match target {
        "csharp" => Some("csharp-wide"),
        "kotlin" => Some("kotlin-wide"),
        _ => None,
    }
}

fn runtime_target(syntax: &Syntax) -> &'static str {
    match (syntax.id, syntax.version) {
        ("java", Some("1.4")) => "java@1.4",
        ("python", Some("2")) => "python@2",
        ("swift", Some("1")) => "swift@1",
        _ => syntax.id,
    }
}

fn rocq_host_operation(kind: &str) -> bool {
    matches!(
        kind,
        "RandomBelow" | "ReadByte" | "ReadCharacter" | "WriteByte"
    )
}
pub(crate) fn supports(kind: &str, target: &str) -> bool {
    if super::machine_io::supports(target) {
        return super::machine_io::HostIo::for_target(kind, target).is_some();
    }
    if target == "sql" {
        return matches!(kind, "TextLength" | "TextUtf8Length");
    }
    if target == "agda" && matches!(kind, "ReadByte" | "WriteByte") {
        return true;
    }
    if target == "rocq" && rocq_host_operation(kind) {
        return true; // A HostIO action, supplied by the common library.
    }
    runtime_body(target, kind).is_some()
        && !(target == "javascript@es5"
            && matches!(
                kind,
                "TextDecodeUtf8" | "TextUtf8Byte" | "DecodeFloat64LE" | "EncodeFloat64LE"
            ))
}

fn definition(target: &str, kind: &str, binding: &str, text_builder: &str) -> Option<String> {
    let body = runtime_body(target, kind)?;
    if body.contains("@TEXT@") && text_builder.is_empty() {
        return None;
    }
    Some(
        body.replace("@NAME@", binding)
            .replace("@TEXT@", text_builder),
    )
}

pub(super) fn gml_fragment(node: &Node) -> bool {
    node.is("Print")
        && node.flag("newline") == Some(false)
        && node.node("value").is_some_and(|value| {
            value.str("type") == Some("integer")
                || (value.is("Name") && value.str("type") == Some("text"))
                || value.is("Number")
                    && value.number("value").is_some_and(|n| {
                        n.fract() == 0.0 && n.abs() <= crate::meta::MAX_SAFE_INTEGER
                    })
        })
}

fn helpers() -> impl Iterator<Item = (&'static str, &'static str)> {
    OPERATIONS
        .iter()
        .map(|op| (op.kind, op.native))
        .chain([
            ("Truncate", "ut_trunc"),
            ("IntegerAbs", "ut_integer_abs"),
            ("RealAbs", "ut_real_abs"),
            ("IntegerPower", "ut_integer_power"),
            ("RealRemainder", "ut_real_remainder"),
            ("RealArithmetic", "ut_real_arithmetic"),
            ("RealScalar", "ut_real_scalar"),
        ])
        .chain(IO_HELPERS)
}

pub(super) fn is_path_operation(kind: &str) -> bool {
    crate::meta::io::OPERATIONS
        .get(kind)
        .is_some_and(|spec| spec.parameters.first().is_some_and(|p| p == "path"))
}

pub(super) fn binding_operation(binding: &str) -> Option<&'static str> {
    helpers().find_map(|(kind, native)| {
        binding
            .strip_prefix(native)
            .is_some_and(|suffix| suffix.bytes().all(|c| c.is_ascii_digit()))
            .then_some(kind)
    })
}

// Exclude helper headings from lexical layout matching. Readers still
// verify the complete definition before binding an operation.
pub(crate) fn is_runtime_heading(text: &str) -> bool {
    text.starts_with("Universal Translator ")
        && text.rsplit_once(' ').is_some_and(|(marker, name)| {
            binding_operation(name).is_some_and(|kind| marker_for(kind) == marker)
        })
}

pub(super) fn is_random_binding(binding: &str) -> bool {
    binding_operation(binding) == Some("RandomBelow")
}

pub(crate) fn prepare_source(
    source: &str,
    syntax: &Syntax,
    text_builders: &[String],
) -> LibrarySource {
    let mut found = LibrarySource::default();
    let target = runtime_target(syntax);
    if !MARKERS.iter().any(|marker| source.contains(marker)) || runtime(target).is_none() {
        return found;
    }
    let mut position = 0;
    let lines: Vec<_> = source
        .split_inclusive('\n')
        .map(|line| {
            let start = position;
            position += line.len();
            (start, line.trim_end())
        })
        .collect();
    let prefixes = MARKERS.map(|marker| (marker, format!("{} {marker} ", syntax.line_comment)));
    for (index, &(start, line)) in lines.iter().enumerate() {
        let heading = line.trim_start();
        let Some((marker, binding)) = prefixes.iter().find_map(|(marker, prefix)| {
            heading
                .strip_prefix(prefix)
                .and_then(|binding| binding.strip_suffix(marker_suffix(syntax)))
                .map(|binding| (*marker, binding))
        }) else {
            continue;
        };
        let Some(kind) = binding_operation(binding).filter(|kind| marker_for(kind) == marker)
        else {
            continue;
        };
        let indent = &line[..line.len() - heading.len()];
        let body = std::iter::once("")
            .chain(text_builders.iter().map(String::as_str))
            .filter_map(|builder| definition(target, kind, binding, builder))
            .chain(input_runtime(target).and_then(|input| definition(input, kind, binding, "")))
            .chain(wide_runtime(target).and_then(|wide| definition(wide, kind, binding, "")))
            // Earlier Bash comparisons printed their result. Keep matching
            // the complete legacy definition, as for Kova collection methods.
            .chain(match target {
                "crystal" => definition("crystal-legacy", kind, binding, ""),
                "kova" => definition("kova-legacy", kind, binding, ""),
                "bash" => definition("bash-legacy", kind, binding, ""),
                _ => None,
            })
            .find(|body| {
                body.lines().enumerate().all(|(offset, expected)| {
                    lines.get(index + offset + 1).is_some_and(|&(_, line)| {
                        if expected.is_empty() || (target == "fortran" && expected.starts_with('#'))
                        {
                            line == expected
                        } else {
                            line.strip_prefix(indent) == Some(expected)
                        }
                    })
                })
            });
        if let Some(body) = body {
            let (last, line) = lines[index + body.lines().count()];
            found.bindings.push(binding.to_owned());
            found.definitions.push((start, last + line.len()));
        }
    }
    found
}

pub(crate) fn requires_complete_draws(target: &str) -> bool {
    matches!(target, "ada" | "fortran" | "pascal")
}

// In Ada and Pascal, arithmetic and comparisons need both operands. Accept
// one draw only when the other operand cannot perform a second effect.
// In particular, a bare name can be a parameterless function call.
fn simple_operand(value: &Node, functions: &HashSet<String>) -> bool {
    match value.kind.as_str() {
        "Number" => true,
        "Name" => value
            .str("name")
            .is_some_and(|name| !functions.contains(&name.to_lowercase())),
        "Binary" => {
            matches!(value.str("operator"), Some("add" | "subtract" | "multiply"))
                && ["left", "right"].iter().all(|side| {
                    value
                        .node(side)
                        .is_some_and(|part| simple_operand(part, functions))
                })
        }
        _ => false,
    }
}

// Fortran can omit operands. A literal in the range of a nonconstant
// draw makes both outcomes possible, so equality requires the draw.
fn draw_equality(value: &Node, is_draw: &impl Fn(&Node) -> bool) -> bool {
    if !value.is("Binary") || !matches!(value.str("operator"), Some("equal" | "notEqual")) {
        return false;
    }
    let (Some(left), Some(right)) = (value.node("left"), value.node("right")) else {
        return false;
    };
    let (draw, item) = if is_draw(left) {
        (left, right)
    } else {
        (right, left)
    };
    let args = draw.nodes("arguments");
    let [limit] = args.as_slice() else {
        return false;
    };
    let Some(bound) = limit.number("value") else {
        return false;
    };
    is_draw(draw)
        && is_random_bound(limit)
        && bound > 1.0
        && item.is("Number")
        && item.str("type") != Some("real")
        && item
            .number("value")
            .is_some_and(|n| n.fract() == 0.0 && (0.0..bound).contains(&n))
}

fn isolated_draw(
    target: &str,
    value: &Node,
    is_draw: &impl Fn(&Node) -> bool,
    functions: &HashSet<String>,
) -> bool {
    // Fortran may skip an operand when the result does not depend on it.
    // Addition and subtraction require the draw even for a zero offset.
    if target == "fortran" && !matches!(value.str("operator"), Some("add" | "subtract")) {
        return false;
    }
    let (Some(left), Some(right)) = (value.node("left"), value.node("right")) else {
        return false;
    };
    value.is("Binary")
        && matches!(
            value.str("operator"),
            Some(
                "add"
                    | "subtract"
                    | "multiply"
                    | "equal"
                    | "notEqual"
                    | "less"
                    | "greater"
                    | "lessOrEqual"
                    | "greaterOrEqual"
            )
        )
        && ((is_draw(left) && simple_operand(right, functions))
            || (is_draw(right) && simple_operand(left, functions)))
}

// Fortran may omit operands. Ada and Pascal also have multiple boolean
// evaluation modes, so never descend through a boolean connective.
pub(crate) fn assert_complete_draws(
    program: &Node,
    target: &str,
    is_draw: impl Fn(&Node) -> bool,
    source_draws: Option<usize>,
) -> Result<(), GrammarError> {
    let output: &[&str] = match target {
        "fortran" => &["print", "write"],
        "pascal" => &["write", "writeln"],
        _ => &[],
    };
    let functions = program
        .nodes(if program.is("SourceProgram") {
            "items"
        } else {
            "functions"
        })
        .into_iter()
        .filter(|item| item.is("Function"))
        .filter_map(|item| item.str("name"))
        .map(str::to_lowercase)
        .collect::<HashSet<_>>();
    let mut draws = 0;
    let mut complete = 0;
    walk(program, |current| {
        draws += usize::from(is_draw(current));
        let value = match current.kind.as_str() {
            "Assignment" | "Declaration" | "Print" | "Return" => current.node("value"),
            "IndexAssignment"
                if current
                    .node("index")
                    .is_some_and(|index| simple_operand(index, &functions)) =>
            {
                current.node("value")
            }
            "If" => current.node("condition"),
            "Evaluate" => current
                .node("expression")
                .filter(|expression| {
                    expression.is("Call")
                        && expression.str("callee").is_some_and(|callee| {
                            let name = callee.to_ascii_lowercase();
                            output.contains(&name.strip_prefix("system.").unwrap_or(&name))
                        })
                })
                .and_then(
                    |expression| match expression.nodes("arguments").as_slice() {
                        [value] => Some(*value),
                        _ => None,
                    },
                ),
            _ => None,
        };
        complete += usize::from(value.is_some_and(|item| {
            if target == "fortran" && current.is("If") {
                draw_equality(item, &is_draw)
            } else {
                is_draw(item) || isolated_draw(target, item, &is_draw, &functions)
            }
        }));
    });
    if draws != complete || source_draws.is_some_and(|count| count != complete) {
        let language = format!("{}{}", target[..1].to_ascii_uppercase(), &target[1..]);
        return Err(GrammarError::new(format!(
            "{language} requires a bounded draw to be a complete value"
        )));
    }
    Ok(())
}

pub(super) fn recognize(mut program: Node) -> Node {
    let bindings = program.texts("textOperationBindings");
    if bindings.is_empty() {
        return program;
    }
    let r = program.str("language") == Some("r");
    let ignore_case = program.str("language").is_some_and(requires_complete_draws);
    program.fields.remove("textOperationBindings");
    let bindings: HashMap<_, _> = bindings
        .iter()
        .filter_map(|binding| Some((binding.as_str(), binding_operation(binding)?)))
        .collect();
    let language = program.str("language").unwrap_or_default().to_owned();
    let prefix = bindings
        .iter()
        .find_map(|(binding, kind)| (*kind == "CollectionCall").then(|| format!("{binding}_")));
    rewrite(program, |node| {
        if language == "ada"
            && node.is("Name")
            && let Some(binding) = node.str("name")
            && bindings.get(binding.to_ascii_lowercase().as_str()) == Some(&"ReadByte")
            && let Some(read) = operation("ReadByte").and_then(|op| op.expression(vec![]))
        {
            return read;
        }
        if language == "elixir"
            && node.is("Return")
            && let Some(action) = node.node("value")
            && crate::meta::io::OPERATIONS
                .get(&action.kind)
                .is_some_and(|spec| spec.result == "nothing")
        {
            return Node::new("Evaluate").with("expression", action.clone());
        }
        if node.is("Call")
            && let Some(prefix) = prefix.as_deref()
            && let Some(callee) = node.str("callee")
            && let Some(spelling) = callee.strip_prefix(prefix)
        {
            let spelling = spelling.replace('_', "-");
            if let Some(operation) =
                super::collection_writer::read_name(&language, callee, &spelling, true)
                && crate::meta::collections::OPERATIONS
                    .get(operation)
                    .is_some_and(|contract| contract.arity == node.nodes("arguments").len())
            {
                return Node::new("CollectionCall")
                    .with("operation", operation.to_owned())
                    .with("arguments", node.node_list("arguments"))
                    .with("sourceMember", callee.to_owned());
            }
        }
        if node.is("Evaluate")
            && let Some(call) = node.node("expression").filter(|call| call.is("Call"))
            && call.str("callee").and_then(|name| bindings.get(name)) == Some(&"PrintInteger")
            && let [value] = call.nodes("arguments").as_slice()
        {
            return Node::new("Print")
                .with("value", (*value).clone())
                .with("newline", false);
        }
        if node.is("Call")
            && let Some(binding) = node.str("callee")
            && let Some(&kind) = if ignore_case {
                bindings.get(binding.to_ascii_lowercase().as_str())
            } else {
                bindings.get(binding)
            }
        {
            let args = node.node_list("arguments");
            if kind == "ThreadStart"
                && let [worker] = args.as_slice()
                && let Some(name) = match worker.kind.as_str() {
                    "Name" | "FunctionReference"
                        if matches!(language.as_str(), "kova" | "blood" | "gml") =>
                    {
                        worker.str("name")
                    }
                    "Text" if !matches!(language.as_str(), "kova" | "blood" | "gml") => {
                        worker.str("value")
                    }
                    _ => None,
                }
            {
                return Node::new(kind)
                    .with(
                        "arguments",
                        vec![Node::new("FunctionReference").with("name", name)],
                    )
                    .with("sourceMember", binding);
            }
            if kind == "ThreadStart" {
                return node;
            }
            if kind == "ProcessArguments"
                && let [flag] = args.as_slice()
                && flag.is("Boolean")
                && let Some(include) = flag.flag("value")
            {
                return Node::new(kind)
                    .with("includeProgram", include)
                    .with("sourceMember", binding);
            }
            if matches!(kind, "IntegerAbs" | "RealAbs") && args.len() == 1 {
                return Node::new("AbsoluteValue").with("arguments", args);
            }
            if let Some(value) = read_arithmetic(kind, &args) {
                return value;
            }
            if kind == "Truncate" && args.len() == 1 {
                return node.with("callee", "Math.trunc");
            }
            if kind == "IntegerText" && args.len() == 1 {
                return node.with("callee", if r { "base::as.character" } else { "tostring" });
            }
            if let Some(op) = operation(kind) {
                if let Some(expression) = op.expression(args) {
                    return expression;
                }
            } else if crate::meta::io::OPERATIONS
                .get(kind)
                .is_some_and(|io| io.parameters.len() == args.len())
            {
                return Node::new(kind)
                    .with("arguments", args)
                    .with("sourceMember", binding);
            }
        }
        node
    })
}

fn native_cpp_length_receiver<'a>(target: &str, expression: &'a Node) -> Option<&'a Node> {
    if target != "cpp" || !matches!(expression.kind.as_str(), "TextLength" | "TextUtf8Length") {
        return None;
    }
    let receiver = *expression.nodes("arguments").first()?;
    if !receiver.is("Name") {
        return None;
    }
    let spelling = expression.str("sourceMember")?;
    if expression.is("TextLength") {
        return (spelling == ".from_bytes().size()").then_some(receiver);
    }
    let owner = spelling
        .strip_suffix(".size")
        .or_else(|| spelling.strip_suffix(".length"))?;
    (receiver.str("name") == Some(owner)).then_some(receiver)
}

// Ada's ** takes a Standard.Integer exponent. Keep static powers native,
// but allow a computed exponent the full signed range, including negatives.
pub(super) fn needs_integer_power(node: &Node) -> bool {
    if !node.is("Binary") || node.str("operator") != Some("power") {
        return false;
    }
    let (Some(left), Some(right)) = (node.node("left"), node.node("right")) else {
        return false;
    };
    if left.str("type") != Some("integer") || right.str("type") != Some("integer") {
        return false;
    }
    let mut dynamic = false;
    walk(right, |part| {
        dynamic |= !matches!(part.kind.as_str(), "Binary" | "Unary" | "Number");
    });
    dynamic
}

pub(super) fn needs_real_remainder(emitter: &Emitter, node: &Node) -> bool {
    node.is("Binary")
        && node.str("operator") == Some("remainder")
        && node.str("type") == Some("real")
        && runtime_body(runtime_target(&emitter.syntax), "RealRemainder").is_some()
}

pub(super) fn prepare(emitter: &mut Emitter, program: &Node) -> Result<(), GrammarError> {
    let mut used = HashSet::new();
    let mut taken = HashSet::new();
    let mut reads_text = false;
    walk(program, |node| {
        reads_text |= node.is("ReadCharacter")
            || node.is("ReadLine")
            || node.is("ReadFile")
            || node.is("ReadFileLines");
        if node.is("Call") {
            match (emitter.id(), node.str("callee")) {
                ("go", Some("os.Exit")) => {
                    emitter.uses.insert("os");
                }
                ("ada", Some("Ada.Command_Line.Set_Exit_Status")) => {
                    emitter.uses.insert("ada-command-line");
                }
                _ => {}
            }
        }
        // Free Pascal re-encodes unmarked source bytes in UTF8String arrays.
        if emitter.id() == "pascal"
            && node.is("Text")
            && node.str("value").is_some_and(|s| !s.is_ascii())
        {
            emitter.uses.insert("utf8-strings");
        }
        if emitter.id() == "perl"
            && crate::meta::io::OPERATIONS
                .get(&node.kind)
                .is_some_and(|spec| spec.parameters.first().is_some_and(|name| name == "path"))
        {
            emitter.uses.insert("perl-utf8");
        }
        if emitter.id() == "ada" && needs_integer_power(node) {
            used.insert("IntegerPower");
        }
        if needs_real_remainder(emitter, node) {
            used.insert("RealRemainder");
        }
        if emitter.id() == "bash"
            && let Some((helper, _)) = crate::meta::real_reductions::bash_real_helper(node)
        {
            used.insert(helper);
        }
        if node.is("AbsoluteValue")
            && runtime_body(runtime_target(&emitter.syntax), abs_helper(node)).is_some()
        {
            used.insert(abs_helper(node));
        }
        if let Some(IntegerDivision::RuntimeWrapper(kind)) = emitter.syntax.integer_division
            && node.is("Binary")
            && matches!(node.str("operator"), Some("divide" | "floorDivide"))
        {
            used.insert(kind);
        }
        if emitter.syntax.id == "gml" && gml_fragment(node) {
            used.insert("PrintInteger");
        }
        if (emitter.syntax.print_line_with_io || emitter.syntax.id == "r")
            && ((node.is("Print")
                && node
                    .node("value")
                    .is_some_and(|value| value.str("type") == Some("integer")))
                || (node.is("Interpolation")
                    && node
                        .nodes("parts")
                        .iter()
                        .any(|part| part.str("type") == Some("integer"))))
        {
            used.insert("IntegerText");
        }
        if let Some(operation) = operation(&node.kind)
            && native_cpp_length_receiver(emitter.id(), node).is_none()
            && !(emitter.id() == "rocq" && rocq_host_operation(&node.kind))
        {
            used.insert(operation.kind);
        } else if let Some(&(kind, _)) = IO_HELPERS.iter().find(|(kind, _)| node.is(kind))
            && runtime_body(runtime_target(&emitter.syntax), kind).is_some()
        {
            used.insert(kind);
        }
        for field in ["name", "callee", "variable"] {
            if let Some(value) = node.str(field) {
                taken.insert(value.to_ascii_lowercase());
            }
        }
    });
    if requires_complete_draws(emitter.id()) && used.contains("RandomBelow") {
        assert_complete_draws(program, emitter.id(), |node| node.is("RandomBelow"), None)?;
    }
    for (kind, native) in helpers() {
        if used.contains(kind) {
            let symbols: &[&str] = if emitter.id() == "ada" && kind == "RandomBelow" {
                &["", "_rng", "_state", "_seeded"]
            } else {
                &[""]
            };
            let mut binding = native.to_owned();
            let mut suffix = 2;
            while symbols
                .iter()
                .any(|symbol| taken.contains(&format!("{binding}{symbol}")))
                || (kind == "CollectionCall"
                    && taken
                        .iter()
                        .any(|name| name.starts_with(&format!("{binding}_"))))
            {
                binding = format!("{native}{suffix}");
                suffix += 1;
            }
            emitter.runtime_operations.push((kind, binding));
        }
    }
    if emitter.id() == "ada"
        && (used.contains("TextLength") || used.contains("TextItem") || used.contains("TextSlice"))
    {
        emitter.uses.insert("ada-utf8-encoding");
    }
    if emitter.id() == "ada" && used.contains("TextCharacters") {
        emitter.uses.insert("ada-utf8-encoding");
        emitter.uses.insert("text_array");
    }
    if emitter.id() == "ada" && used.contains("ProcessArguments") {
        emitter.uses.insert("ada-command-line");
        emitter.uses.insert("text_array");
    }
    if emitter.id() == "ada" && used.contains("RandomBelow") {
        emitter.uses.insert("ada-discrete-random");
    }
    if runtime_target(&emitter.syntax) == "swift@1"
        && (used.contains("RandomBelow") || used.contains("RealRemainder"))
    {
        emitter.uses.insert("Darwin");
    }
    if emitter.id() == "go"
        && (used.contains("ParseIntegerRadix") || used.contains("FormatIntegerRadix"))
    {
        emitter.uses.insert("strconv");
    }
    if emitter.id() == "c" && used.contains("TextCharacters") {
        emitter.uses.insert("common_library.h");
    }
    if used.contains("ReadByte") || used.contains("WriteByte") {
        for (id, import) in [
            ("go", "os"),
            ("swift", "Foundation"),
            ("dart", "dart:io"),
            ("c", "stdio"),
            ("cpp", "stdio"),
            ("objc", "stdio"),
        ] {
            if emitter.id() == id {
                emitter.uses.insert(import);
            }
        }
    }
    if used.contains("RealRemainder") {
        match emitter.id() {
            "go" => {
                emitter.uses.insert("math");
            }
            "c" | "objc" => {
                emitter.uses.insert("math.h");
            }
            "cpp" => {
                emitter.uses.insert("cmath");
            }
            _ => {}
        }
    }
    if emitter.id() == "go" && used.contains("RandomBelow") {
        emitter.uses.insert("math/rand");
    }
    if emitter.id() == "cpp" && !used.is_empty() {
        emitter.uses.insert("string");
    }
    // Only mixed GML input needs a line reader sharing the scalar adapter's stdin.
    let input_lines = match emitter.syntax.id {
        "gml" => used.contains("ReadCharacter") || used.contains("ReadByte"),
        id => reads_text && (id == "bash" || input_runtime(id).is_some()),
    };
    if input_lines {
        emitter.uses.insert("input-lines");
    }
    if emitter.id() == "pascal"
        && (reads_text
            || [
                "TextLength",
                "TextUtf8Length",
                "TextItem",
                "TextSlice",
                "TextCharacters",
                "TextCompare",
            ]
            .iter()
            .any(|kind| used.contains(*kind)))
    {
        emitter.uses.insert("utf8-strings");
    }
    if matches!(emitter.id(), "c" | "objc")
        && (used.contains("TextItem")
            || used.contains("TextSlice")
            || used.contains("FormatIntegerRadix"))
    {
        emitter.uses.insert("text-building");
    }
    Ok(())
}

pub(super) fn definitions(emitter: &Emitter) -> Vec<String> {
    let mut lines = Vec::new();
    let target = runtime_target(&emitter.syntax);
    for (kind, binding) in &emitter.runtime_operations {
        let variant = if emitter.uses.contains("input-lines") {
            input_runtime(target).and_then(|input| definition(input, kind, binding, ""))
        } else if emitter.syntax.number_suffix == Some("L") {
            wide_runtime(target).and_then(|wide| definition(wide, kind, binding, ""))
        } else {
            None
        };
        if let Some(body) =
            variant.or_else(|| definition(target, kind, binding, &emitter.text_builder))
        {
            lines.push(format!(
                "{} {} {binding}{}",
                emitter.syntax.line_comment,
                marker_for(kind),
                marker_suffix(&emitter.syntax)
            ));
            lines.extend(body.lines().map(str::to_owned));
            lines.push(String::new());
        }
    }
    lines
}

fn worker_identifier(name: &str) -> bool {
    static NAME: LazyLock<regex::Regex> =
        LazyLock::new(|| regex::Regex::new(r"^[\p{L}_][\p{L}\p{M}\p{N}_]*\z").unwrap());
    NAME.is_match(name)
}

pub(super) fn write(emitter: &mut Emitter, expression: &Node) -> Result<String, GrammarError> {
    if let Some(receiver) = native_cpp_length_receiver(emitter.id(), expression) {
        let text = emitter.expression(receiver)?;
        return Ok(if expression.is("TextLength") {
            format!(
                "std::wstring_convert<std::codecvt_utf8<char32_t>, char32_t>().from_bytes({text}.data(), {text}.data() + {text}.size()).size()"
            )
        } else if expression
            .str("sourceMember")
            .is_some_and(|s| s.ends_with(".length"))
        {
            format!("{text}.length()")
        } else {
            format!("{text}.size()")
        });
    }
    let target = runtime_target(&emitter.syntax);
    let operation = if expression.is("AbsoluteValue") {
        abs_helper(expression)
    } else {
        expression.kind.as_str()
    };
    let binding = emitter
        .runtime_operations
        .iter()
        .find_map(|(kind, name)| {
            (operation == *kind && supports(kind, target)).then(|| name.clone())
        })
        .ok_or_else(|| {
            GrammarError::new(format!(
                "Cannot write {} in {}",
                expression.kind, emitter.syntax.id
            ))
        })?;
    if emitter.id() == "ada" && expression.is("ReadByte") {
        return Ok(binding);
    }
    if expression.is("ThreadStart") {
        let name = expression
            .nodes("arguments")
            .first()
            .filter(|arg| {
                arg.is("FunctionReference") && arg.str("type") == Some("function<;integer>")
            })
            .and_then(|arg| arg.str("name"))
            .filter(|name| worker_identifier(name))
            .ok_or_else(|| GrammarError::new("thread-start requires a named worker"))?;
        return Ok(match emitter.syntax.id {
            "blood" => format!("{binding}({name})?"),
            "kova" | "gml" => format!("{binding}({name})"),
            _ => format!(r#"{binding}("{name}")"#),
        });
    }
    if expression.is("ProcessArguments") {
        if emitter.id() != "ada" {
            let include = expression.flag("includeProgram") == Some(true);
            let args = if emitter.id() == "kova" {
                "ut_args, "
            } else {
                ""
            };
            let suffix = if emitter.id() == "blood" { "?" } else { "" };
            return Ok(format!("{binding}({args}{include}){suffix}"));
        }
        let include = if expression.flag("includeProgram") == Some(true) {
            "True"
        } else {
            "False"
        };
        return Ok(format!("{binding} ({include})"));
    }
    // RandomBelow has a positive int literal even in a widened program.
    if matches!(emitter.id(), "java" | "csharp" | "kotlin") && expression.is("RandomBelow") {
        let bound = expression.nodes("arguments")[0]
            .number("value")
            .ok_or_else(|| GrammarError::new("Invalid random bound"))?;
        return Ok(format!("{binding}({bound})"));
    }
    if emitter.id() == "fortran" {
        return emitter.expression(
            &Node::new("Call")
                .with("callee", binding)
                .with("arguments", expression.node_list("arguments")),
        );
    }
    if emitter.id() == "lean" {
        if expression.is("RandomBelow") || expression.is("ReadByte") {
            let written = super::dialects::lean::call(
                emitter,
                &binding,
                &expression.nodes("arguments"),
                0.0,
            )?;
            return Ok(format!("(← {written})"));
        }
        return super::dialects::lean::call(emitter, &binding, &expression.nodes("arguments"), 9.0);
    }
    if emitter.id() == "rocq" {
        return super::dialects::rocq::call(emitter, &binding, &expression.nodes("arguments"), 8.0);
    }
    let mut args = Vec::new();
    for (index, value) in expression.nodes("arguments").into_iter().enumerate() {
        let written = if emitter.id() == "rust" && expression.is("WriteFileBytes") && index == 1 {
            emitter.expression(&Node::new("RustBorrow").with("operand", value.clone()))?
        } else if emitter.id() == "rust"
            && !expression.is("AbsoluteValue")
            && !expression.is("WriteByte")
            && !expression.is("RandomBelow")
            && !expression.is("FormatIntegerRadix")
            && (index == 0 || expression.is("TextCompare") || expression.is("WriteFile"))
        {
            let value = super::dialects::rust::borrowed(emitter, value);
            emitter.expression(&value)?
        } else {
            emitter.expression(value)?
        };
        args.push(
            if emitter.id() == "ada"
                && emitter.built_text
                && (index == 0 || expression.is("TextCompare"))
                && !expression.is("RandomBelow")
                && !expression.is("FormatIntegerRadix")
                && !expression.is("IntegerPower")
            {
                format!("Ada.Strings.Unbounded.To_String ({written})")
            } else {
                written
            },
        );
    }
    if expression.is("ThreadJoin")
        || (emitter.id() == "kova" && (expression.is("TcpClose") || expression.is("TcpLocalPort")))
    {
        return Ok(format!("{binding}({})", args.join(", ")));
    }
    if emitter.id() == "kova"
        && (crate::meta::io::OPERATIONS.contains_key(&expression.kind)
            || matches!(
                expression.kind.as_str(),
                "RandomBelow" | "ReadByte" | "WriteByte"
            ))
    {
        if is_path_operation(&expression.kind) || expression.is("RandomBelow") {
            args.push("io".to_owned());
        } else {
            args.insert(0, "io".to_owned());
        }
        return Ok(format!("try {binding}({})", args.join(", ")));
    }
    let call = format!("{binding}({})", args.join(", "));
    if emitter.id() == "blood"
        && (crate::meta::io::OPERATIONS.contains_key(&expression.kind)
            || matches!(
                expression.kind.as_str(),
                "RandomBelow" | "ReadByte" | "WriteByte"
            ))
    {
        return Ok(format!("{call}?"));
    }
    if emitter.id() == "ada"
        && emitter.built_text
        && matches!(
            expression.kind.as_str(),
            "TextItem" | "TextSlice" | "FormatIntegerRadix"
        )
    {
        return Ok(format!(
            "Ada.Strings.Unbounded.To_Unbounded_String ({call})"
        ));
    }
    Ok(call)
}

// Negative Python bounds count from the end before scalar slice clipping.
fn python_bound(array: &Node, bound: &Node) -> Node {
    if bound.is("Number")
        && bound.str("type") == Some("integer")
        && let Some(n) = bound.number("value").filter(|n| *n < 0.0)
    {
        let length = operation("TextLength")
            .and_then(|op| op.expression(vec![array.clone()]))
            .expect("unary TextLength");
        return crate::meta::binary("subtract", length, number(-n).with("type", "integer"))
            .with("type", "integer");
    }
    bound.clone()
}

pub(crate) fn check_python_slices(program: Node, from: &str) -> Result<Node, GrammarError> {
    let python2 = split_version(from).1 == Some("2");
    let mut invalid = false;
    let mut invalid_bound = false;
    let checked = rewrite(program, |node| {
        if !node.is("Index") {
            return node;
        }
        let (Some(array), Some(index)) = (node.node("array"), node.node("index")) else {
            return node;
        };
        let end = node.node("pythonSliceEnd");
        if array.str("type") != Some("text") || python2 {
            invalid |= end.is_some() || array.is("Text");
            return node;
        }
        let start = python_bound(array, index);
        if let Some(end) = end {
            invalid_bound |=
                index.str("type") != Some("integer") || end.str("type") != Some("integer");
            return operation("TextSlice")
                .and_then(|op| op.expression(vec![array.clone(), start, python_bound(array, end)]))
                .expect("ternary TextSlice");
        }
        node.with("index", start)
    });
    if invalid {
        return Err(GrammarError::new(
            "Expected Python 3 text for scalar slicing",
        ));
    }
    if invalid_bound {
        return Err(GrammarError::new(
            "Expected integer bounds in Python text slice",
        ));
    }
    Ok(checked)
}

fn comparison(node: &Node) -> bool {
    matches!(
        node.str("operator"),
        Some("equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual")
    )
}

fn recognize_text_comparison(node: Node) -> Node {
    if node.is("Binary")
        && comparison(&node)
        && let (Some(left), Some(right)) = (node.node("left"), node.node("right"))
        && left.str("type") == Some("text")
        && right.str("type") == Some("text")
        && let Some(compare) =
            operation("TextCompare").and_then(|op| op.expression(vec![left.clone(), right.clone()]))
    {
        return node
            .with("left", compare)
            .with("right", number(0.0).with("type", "integer"));
    }
    node
}

pub(crate) fn recognize_abstract_text_comparisons(program: Node) -> Node {
    rewrite(program, recognize_text_comparison)
}

pub(super) fn recognize_receivers(program: Node, from: &str) -> Node {
    if uses_native_byte_text(from) {
        return program;
    }
    rewrite(program, |node| {
        let Some(array) = node
            .node("array")
            .filter(|value| value.str("type") == Some("text"))
        else {
            return recognize_text_comparison(node);
        };
        let (kind, args) = match node.kind.as_str() {
            "Length" => ("TextLength", vec![array.clone()]),
            "Index" if from != "sql" || node.str("type") != Some("integer") => {
                let Some(index) = node.node("index") else {
                    return node;
                };
                ("TextItem", vec![array.clone(), index.clone()])
            }
            _ => return node,
        };
        operation(kind)
            .and_then(|op| op.expression(args))
            .unwrap_or(node)
    })
}

// Lean and Rocq use native string equality. Machine runtimes intern text, so
// their handle equality also compares the exact contents.
pub(super) fn lower_equality(program: Node, to: &str) -> Node {
    // Native Rattle orders UTF-8 strings by Unicode scalar value.
    let native = to == "rattle" && program.node("rattle").is_some();
    if !native && !matches!(to, "lean" | "rocq") && !super::machine_io::supports(to) {
        return program;
    }
    rewrite(program, |mut node| {
        if node.is("Binary")
            && (matches!(node.str("operator"), Some("equal" | "notEqual"))
                || native && comparison(&node))
            && let Some(compare) = node.node("left").filter(|left| left.is("TextCompare"))
            && node
                .node("right")
                .is_some_and(|right| right.is("Number") && right.number("value") == Some(0.0))
            && let Ok([left, right]) = <[Node; 2]>::try_from(compare.node_list("arguments"))
        {
            node.set("left", left);
            node.set("right", right);
        }
        node
    })
}

#[cfg(test)]
mod tests {
    use super::worker_identifier;
    #[test]
    fn named_workers_use_identifiers() {
        for name in ["compute_2", "_first", "λ"] {
            assert!(worker_identifier(name));
        }
        for name in [
            "",
            "two words",
            "call()",
            "\"quoted\"",
            "#{name}",
            "line\nbreak",
        ] {
            assert!(!worker_identifier(name));
        }
    }
}
