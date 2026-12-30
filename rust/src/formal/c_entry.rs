//! Lower guarded reads from C main parameters to process arguments.
use crate::meta::{Node, name, number, rewrite, text};
use crate::source_origins::inherit;

struct Entry<'a> {
    count: &'a str,
    vector: &'a str,
}

#[derive(Clone, Copy)]
enum Status {
    Native,
    Typed,
    Exit(&'static str),
}

fn status(target: &str) -> Option<Status> {
    // Managed machine targets convert main's integer return into a process exit.
    Some(match target {
        "agda" | "rocq" | "fortran" | "objc" | "jvm" | "cil" | "llvm" | "arm64" | "gas"
        | "nasm" => Status::Native,
        "blood" => Status::Exit("std.sys.Process.exit"),
        "zig" | "lean" | "wat" | "kova" => Status::Typed,
        "ada" => Status::Exit("Ada.Command_Line.Set_Exit_Status"),
        "gml" => Status::Exit("external_call"),
        "elixir" => Status::Exit("System.halt"),
        "pascal" => Status::Exit("Halt"),
        "python" => Status::Exit("sys.exit"),
        "javascript" | "typescript" => Status::Exit("process.exit"),
        "rust" | "rattle" => Status::Exit("std::process::exit"),
        "go" => Status::Exit("os.Exit"),
        "java" | "groovy" => Status::Exit("System.exit"),
        "csharp" | "vb" => Status::Exit("System.Environment.Exit"),
        "kotlin" => Status::Exit("kotlin.system.exitProcess"),
        "scala" => Status::Exit("scala.sys.exit"),
        "matlab" | "swift" | "dart" | "d" | "bash" | "crystal" | "ruby" | "php" | "julia"
        | "perl" => Status::Exit("exit"),
        "r" | "nim" => Status::Exit("quit"),
        "lua" => Status::Exit("os.exit"),
        _ if crate::natural::is_natural_language(target) => Status::Native,
        _ => return None,
    })
}

fn reserved(id: &str, target: &str) -> bool {
    let lower = id.to_lowercase();
    matches!(
        (target, lower.as_str()),
        ("pascal", "halt")
            | ("kova", "ut-args" | "io" | "stdout")
            | ("bash", "reply" | "reply-bytes" | "ut-script-arguments")
            | ("zig", "out" | "buffer" | "writer")
            | ("ada", "ada")
            | (
                "gml",
                "external-call"
                    | "external-define"
                    | "dll-cdecl"
                    | "ty-real"
                    | "array-length"
                    | "show-debug-message"
            )
    ) || matches!(
        lower.as_str(),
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

fn lower_status(body: &Node, status: Status, writing: bool, to: &str) -> Node {
    let mut main = rewrite(body.clone(), |item| {
        if !item.is("Block") {
            return item;
        }
        let Status::Exit(callee) = status else {
            return item;
        };
        let mut lowered = Vec::new();
        for statement in item.node_list("statements") {
            if !statement.is("Return") {
                lowered.push(statement);
                continue;
            }
            let value = statement.node("value").unwrap().clone();
            let arguments = if to == "gml" {
                let handle = Node::new("Call")
                    .with("callee", "external_define")
                    .with(
                        "arguments",
                        vec![
                            text("./ut_gml_system.so"),
                            text("ut_gml_exit"),
                            name("dll_cdecl"),
                            name("ty_real"),
                            number(1.0),
                            name("ty_real"),
                        ],
                    )
                    .with_opt("library", writing.then_some("standard"));
                vec![handle, value]
            } else if to == "r" {
                vec![
                    text("no"),
                    value,
                    Node::new("Boolean")
                        .with("value", false)
                        .with("type", "boolean"),
                ]
            } else {
                vec![value]
            };
            let call = Node::new("Call")
                .with("callee", callee)
                .with("arguments", arguments)
                .with_opt("library", writing.then_some("standard"));
            lowered.push(inherit(
                Node::new("Evaluate").with("expression", call),
                &statement,
            ));
            // Setting Ada's status does not leave the main procedure.
            if to == "ada" {
                lowered.push(inherit(Node::new("Return"), &statement));
            }
        }
        item.with("statements", lowered)
    });
    // A value-returning main runs Zig's deferred flush and lets Lean finish its IO action.
    if writing && matches!(status, Status::Typed) {
        main.set("returnType", "integer");
    }
    main
}

fn lower_main(program: &Node, status: Status, writing: bool, to: &str) -> Option<Node> {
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
        || reserved(entry.count, to)
        || reserved(entry.vector, to)
        || !program.nodes("functions").is_empty()
        || !program.nodes("definitions").is_empty()
    {
        return None;
    }
    let body = program.node("main")?;
    let minimum = safe_block(body, &entry, 0)?;
    // Kova rejects unused I/O parameters and unused local argument counts.
    if to == "kova" {
        let mut prints = false;
        let mut reads_count = false;
        crate::meta::walk(body, |item| {
            prints |= item.is("Print");
            reads_count |= item.is_name(entry.count);
        });
        if !prints || !reads_count {
            return None;
        }
    }
    let args = Node::new("ProcessArguments")
        .with("includeProgram", true)
        .with("type", "array<text>");
    let length = Node::new("Length")
        .with("array", name(entry.vector).with("type", "array<text>"))
        .with("type", "integer");
    let mut statements = vec![declaration(vector, args)?, declaration(count, length)?];
    let main = lower_status(body, status, writing, to);
    statements.extend(main.node_list("statements"));
    // WAT preserves the success result explicitly when read back.
    if minimum != usize::MAX && ((writing && matches!(status, Status::Typed)) || to == "wat") {
        statements.push(Node::new("Return").with("value", number(0.0)));
    }
    Some(main.with("statements", statements))
}

// Rewrite only returns in main, never those in a nested callable.
fn status_tree(block: &Node) -> bool {
    block.is("Block")
        && block
            .nodes("statements")
            .iter()
            .all(|item| match item.kind.as_str() {
                "Return" => item
                    .node("value")
                    .and_then(natural)
                    .is_some_and(|n| n <= 255),
                "If" => {
                    item.node("then").is_some_and(status_tree)
                        && item.node("otherwise").is_none_or(status_tree)
                }
                _ => false,
            })
}

pub(crate) fn lower(mut program: Node, to: &str, writing: bool) -> Node {
    if program.get("mainParameters").is_none()
        && !matches!(to, "python" | "javascript" | "typescript" | "cpp" | "c")
        && let Some(route) = status(to)
    {
        use super::c_exceptions::caught_integer;
        let mut functions = None;
        for (index, function) in program.nodes("functions").iter().enumerate() {
            if function.str("returnType") == Some("integer")
                && let Some(body) = function
                    .node("body")
                    .and_then(|body| caught_integer(body, &function.nodes("parameters")))
            {
                let items = functions.get_or_insert_with(|| program.node_list("functions"));
                items[index].set("body", body);
            }
        }
        if let Some(main) = program.node("main")
            && let Some(body) =
                caught_integer(main, &[]).or_else(|| functions.is_some().then(|| main.clone()))
            && status_tree(&body)
        {
            program.set("main", lower_status(&body, route, writing, to));
        }
        if let Some(items) = functions {
            program.set("functions", items);
        }
    } else if program.get("mainParameters").is_some()
        && let Some(route) = status(to)
        && let Some(main) = lower_main(&program, route, writing, to)
    {
        program.remove("mainParameters");
        program.set("main", main);
    }
    program
}
