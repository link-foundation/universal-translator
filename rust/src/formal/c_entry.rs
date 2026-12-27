//! Lower guarded reads from C main parameters to process arguments.
use crate::meta::{Node, name, rewrite};
use crate::source_origins::inherit;

struct Entry<'a> {
    count: &'a str,
    vector: &'a str,
}

enum Status {
    Native,
    Exit(&'static str),
}

fn status(target: &str) -> Option<Status> {
    // Only the C-ABI machine entries have an integer return slot.
    Some(match target {
        "llvm" | "arm64" | "gas" | "nasm" => Status::Native,
        "python" => Status::Exit("sys.exit"),
        "javascript" | "typescript" => Status::Exit("process.exit"),
        "rust" => Status::Exit("std::process::exit"),
        "go" => Status::Exit("os.Exit"),
        "java" => Status::Exit("System.exit"),
        "csharp" => Status::Exit("System.Environment.Exit"),
        "kotlin" => Status::Exit("kotlin.system.exitProcess"),
        "scala" => Status::Exit("scala.sys.exit"),
        "ruby" | "php" | "julia" | "perl" => Status::Exit("exit"),
        "nim" => Status::Exit("quit"),
        "lua" => Status::Exit("os.exit"),
        _ => return None,
    })
}

fn reserved(id: &str) -> bool {
    matches!(
        id.to_lowercase().as_str(),
        "process"
            | "sys"
            | "os"
            | "std"
            | "fmt"
            | "len"
            | "print"
            | "console"
            | "system"
            | "kotlin"
            | "scala"
            | "exit"
            | "quit"
            | "common-library"
            | "process-arguments"
            | "ut-process-arguments"
            | "ut-native-args"
    )
}

fn natural(item: &Node) -> Option<usize> {
    if !item.is("Number") || item.str("type")? != "integer" {
        return None;
    }
    let value = item.number("value")?;
    (value.fract() == 0.0 && (0.0..=32767.0).contains(&value)).then_some(value as usize)
}

// Guaranteed lower bounds on argc in the true and false branches.
fn bounds(test: &Node, count: &str) -> Option<(usize, usize)> {
    if !test.is("Binary") || !test.node("left")?.is_name(count) {
        return None;
    }
    let n = natural(test.node("right")?)?;
    match test.str("operator")? {
        "equal" | "greaterOrEqual" => Some((n, 0)),
        "notEqual" | "less" => Some((0, n)),
        "greater" => Some((n + 1, 0)),
        "lessOrEqual" => Some((0, n + 1)),
        _ => None,
    }
}

fn printable(item: &Node, entry: &Entry<'_>, minimum: usize) -> bool {
    match item.kind.as_str() {
        "Text" => true,
        "Number" => natural(item).is_some(),
        "Name" => item.is_name(entry.count),
        "Interpolation" => item
            .nodes("parts")
            .iter()
            .all(|part| printable(part, entry, minimum)),
        // The program name varies across launchers. argv[argc] is a null
        // pointer in C. Only proven user arguments are portable elements.
        "Index" => {
            item.node("array").is_some_and(|a| a.is_name(entry.vector))
                && item
                    .node("index")
                    .and_then(natural)
                    .is_some_and(|i| i > 0 && i < minimum)
        }
        _ => false,
    }
}

fn safe_block(block: &Node, entry: &Entry<'_>, mut minimum: usize) -> Option<usize> {
    if !block.is("Block") {
        return None;
    }
    for item in block.nodes("statements") {
        match item.kind.as_str() {
            "Blank" | "Comment" => {}
            "Print" if printable(item.node("value")?, entry, minimum) => {}
            // Exited branches do not constrain the next statement.
            "Return" if natural(item.node("value")?)? <= 255 => minimum = usize::MAX,
            "If" => {
                let (yes, no) = bounds(item.node("condition")?, entry.count)?;
                let left = safe_block(item.node("then")?, entry, minimum.max(yes))?;
                let right = if let Some(otherwise) = item.node("otherwise") {
                    safe_block(otherwise, entry, minimum.max(no))?
                } else {
                    minimum.max(no)
                };
                minimum = left.min(right);
            }
            _ => return None,
        }
    }
    Some(minimum)
}

fn declaration(parameter: &Node, value: Node) -> Option<Node> {
    Some(inherit(
        Node::new("Declaration")
            .with("name", parameter.str("name")?)
            .with("type", parameter.str("type")?)
            .with("value", value)
            .with("mutable", false),
        parameter,
    ))
}

fn lower_main(program: &Node, status: Status, writing: bool) -> Option<Node> {
    let parameters = program.nodes("mainParameters");
    let [count, vector] = parameters.as_slice() else {
        return None;
    };
    let entry = Entry {
        count: count.str("name")?,
        vector: vector.str("name")?,
    };
    if !count.is("Parameter")
        || !vector.is("Parameter")
        || count.str("type")? != "integer"
        || vector.str("type")? != "array<text>"
        || entry.count == entry.vector
        || reserved(entry.count)
        || reserved(entry.vector)
        || !program.nodes("functions").is_empty()
        || !program.nodes("definitions").is_empty()
    {
        return None;
    }
    let body = program.node("main")?;
    safe_block(body, &entry, 0)?;
    let args = Node::new("ProcessArguments")
        .with("includeProgram", true)
        .with("type", "array<text>");
    let length = Node::new("Length")
        .with("array", name(entry.vector).with("type", "array<text>"))
        .with("type", "integer");
    let mut statements = vec![declaration(vector, args)?, declaration(count, length)?];
    let main = rewrite(body.clone(), |item| {
        if item.is("Return")
            && let Status::Exit(callee) = status
        {
            // Mark the standard library binding for the emitter. The reader
            // represents native calls by qualified name and argument trees.
            let call = Node::new("Call")
                .with("callee", callee)
                .with("arguments", vec![item.node("value").unwrap().clone()])
                .with_opt("library", writing.then_some("standard"));
            Node::new("Evaluate").with("expression", call)
        } else {
            item
        }
    });
    statements.extend(main.node_list("statements"));
    Some(main.with("statements", statements))
}

pub(crate) fn lower(mut program: Node, to: &str, writing: bool) -> Node {
    if program.get("mainParameters").is_some()
        && let Some(route) = status(to)
        && let Some(main) = lower_main(&program, route, writing)
    {
        program.remove("mainParameters");
        program.set("main", main);
    }
    program
}
