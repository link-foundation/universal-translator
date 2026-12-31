//! Source-ordered links for display. Positions select the containing scope
//! and the order of links. Only the original CST needs to store them.
use super::{Node, Value};
use std::collections::HashMap;

fn link(kind: &str, value: impl Into<Value>) -> Node {
    Node::new(kind).with("value", value)
}

fn visible(text: &str) -> String {
    text.replace('\\', "\\\\")
        .replace('\r', "\\r")
        .replace('\n', "\\n")
        .replace('\t', "\\t")
}

fn position(node: &Node, key: &str) -> usize {
    node.number(key).map_or(usize::MAX, |n| n as usize)
}

fn start(node: &Node) -> usize {
    position(node.node("layout").unwrap_or(node), "start")
}

type Event = (usize, Node);

fn sequence(mut events: Vec<Event>) -> Vec<Node> {
    events.sort_by_key(|entry| entry.0);
    events.into_iter().map(|(_, item)| item).collect()
}

struct Gap<'a> {
    previous: Option<&'a Node>,
    next: Option<&'a Node>,
    text: String,
}

// Grammar tokens and adjacent trivia can share a single line ending.
fn gaps<'a>(children: &[&'a Node]) -> Vec<Gap<'a>> {
    let mut result = Vec::new();
    let mut previous = None;
    let mut text = String::new();
    for &child in children {
        let value = child.str("text").unwrap_or_default();
        if value
            .chars()
            .all(|ch| matches!(ch, ' ' | '\t' | '\r' | '\n'))
        {
            text.push_str(value);
            continue;
        }
        if !text.is_empty() {
            result.push(Gap {
                previous,
                next: Some(child),
                text: std::mem::take(&mut text),
            });
        }
        previous = Some(child);
    }
    if !text.is_empty() {
        result.push(Gap {
            previous,
            next: None,
            text,
        });
    }
    result
}

fn whitespace(events: &mut Vec<Event>, gaps: &[Gap<'_>], ending: &str, indent: &str) {
    for gap in gaps {
        let at = gap
            .previous
            .and_then(|node| node.number("end"))
            .unwrap_or(0.0) as usize;
        let mut parts = gap.text.split(ending).collect::<Vec<_>>();
        let tail = parts.pop().unwrap_or_default();
        let ordinary = if !parts.is_empty() || gap.previous.is_none() {
            tail.is_empty()
                || (gap.next.is_some()
                    && !indent.is_empty()
                    && tail == indent.repeat(tail.len() / indent.len()))
        } else {
            gap.next.is_some() && gap.text == " "
        };
        if !ordinary || parts.iter().any(|part| !part.is_empty()) {
            let text = |node: &Node| node.str("text").map(visible);
            events.push((
                at,
                link("Whitespace", visible(&gap.text))
                    .with_opt("after", gap.previous.and_then(text))
                    .with_opt("before", gap.next.and_then(text)),
            ));
        } else {
            let skip = usize::from(gap.previous.is_some());
            for _ in skip..parts.len() {
                events.push((at + skip * ending.len(), link("Empty", "line")));
            }
        }
    }
}

// Repeated token pairs within a statement need a relative occurrence
// number to distinguish the exceptional gap from the default ones.
fn occurrences(program: &Node, children: &[&Node], events: &mut [Event]) {
    let mut unusual: HashMap<_, _> = events
        .iter_mut()
        .filter(|(_, item)| item.is("Whitespace"))
        .map(|(at, item)| (*at, item))
        .collect();
    if unusual.is_empty() {
        return;
    }
    let mut starts = Vec::new();
    super::walk(program, |node| {
        if node.is("Block") {
            starts.extend(
                node.nodes("statements")
                    .into_iter()
                    .filter(|s| semantic(s))
                    .map(start),
            );
        }
    });
    starts.sort_unstable();
    let mut statements = starts.into_iter().peekable();
    let mut counts = HashMap::new();
    let mut previous: Option<&Node> = None;
    for &child in children {
        let text = child.str("text").unwrap_or_default();
        if text.trim_matches([' ', '\t', '\r', '\n']).is_empty() {
            continue;
        }
        if let Some(left) = previous {
            while statements
                .next_if(|at| *at <= position(left, "start"))
                .is_some()
            {
                counts.clear();
            }
            let count = counts.entry((left.str("text"), text)).or_insert(0_usize);
            *count += 1;
            if *count > 1
                && let Some(item) = unusual.get_mut(&position(left, "end"))
            {
                item.set("occurrence", *count as f64);
            }
        }
        previous = Some(child);
    }
}

// Only symbols between two parsed operands contribute spacing samples.
fn binary_spacing(
    program: &Node,
    children: &[&Node],
    spaces: &[Gap<'_>],
    style: &mut Vec<Node>,
    events: &mut Vec<Event>,
) {
    let mut operands = HashMap::new();
    super::walk(program, |node| {
        if (node.is("Binary") || node.is("SqlBinary"))
            && let Some(left) = node.node("left").and_then(|n| n.node("layout"))
            && let Some(right) = node.node("right").and_then(|n| n.node("layout"))
            && position(left, "end") < position(right, "start")
        {
            operands.insert(position(left, "end"), position(right, "start"));
        }
    });
    if operands.is_empty() {
        return;
    }
    let tokens: Vec<_> = children
        .iter()
        .copied()
        .filter(|child| {
            !child
                .str("text")
                .unwrap_or_default()
                .trim_matches([' ', '\t', '\r', '\n'])
                .is_empty()
        })
        .collect();
    let widths: HashMap<_, _> = spaces
        .iter()
        .filter_map(|gap| Some((position(gap.previous?, "end"), gap.text.as_str())))
        .collect();
    let mut samples = Vec::new();
    for tokens in tokens.windows(3) {
        let (left, symbol, right) = (tokens[0], tokens[1], tokens[2]);
        if symbol.str("type") == Some("symbol")
            && operands.get(&position(left, "end")) == Some(&position(right, "start"))
        {
            for (previous, next) in [(left, symbol), (symbol, right)] {
                let at = position(previous, "end");
                let text = widths.get(&at).copied().unwrap_or_default();
                if matches!(text, "" | " ") {
                    samples.push((at, previous, next, text));
                }
            }
        }
    }
    if !samples.is_empty() {
        let spaced =
            samples.iter().filter(|sample| !sample.3.is_empty()).count() * 2 >= samples.len();
        style.push(link(
            "OperatorSpacing",
            if spaced { "spaced" } else { "compact" },
        ));
        for (at, previous, next, text) in samples {
            if text.is_empty() == spaced {
                events.push((
                    at,
                    link("Whitespace", text)
                        .with_opt("after", previous.str("text").map(visible))
                        .with_opt("before", next.str("text").map(visible)),
                ));
            }
        }
    }
}

fn observe(program: &Node, syntax: &Node) -> (Vec<Node>, Vec<Event>) {
    let children = syntax.nodes("children");
    let spaces = gaps(&children);
    let (mut lf, mut crlf) = (0, 0);
    let mut indent = "";
    for gap in &spaces {
        let mut parts = gap.text.split('\n').collect::<Vec<_>>();
        let prefix = parts.pop().unwrap_or_default();
        if (!parts.is_empty() || gap.previous.is_none())
            && gap.next.is_some()
            && !prefix.is_empty()
            && (indent.is_empty() || prefix.len() < indent.len())
        {
            indent = prefix;
        }
        for part in parts {
            if part.ends_with('\r') {
                crlf += 1;
            } else {
                lf += 1;
            }
        }
    }
    let mut style = vec![Node::new("ConcreteSyntax").with_opt("language", syntax.str("language"))];
    if lf + crlf > 0 {
        style.push(link("LineEnding", if crlf > lf { "crlf" } else { "lf" }));
    }
    if !indent.is_empty() {
        if indent.bytes().all(|ch| ch == b' ') {
            style.push(link("Indent", indent.len() as f64));
        } else if indent == "\t" {
            style.push(link("Indent", "tab"));
        } else {
            style.push(link("Indent", visible(indent)));
        }
    }
    let braces = children
        .iter()
        .filter(|child| child.str("type") == Some("symbol") && child.str("text") == Some("{"))
        .count();
    if braces > 0 {
        let breaks = spaces
            .iter()
            .filter(|gap| {
                gap.next.and_then(|node| node.str("text")) == Some("{") && gap.text.contains('\n')
            })
            .count();
        style.push(link(
            "Braces",
            if breaks * 2 > braces {
                "next-line"
            } else {
                "same-line"
            },
        ));
    }
    style.push(link(
        "FinalNewline",
        children
            .last()
            .and_then(|node| node.str("text"))
            .is_some_and(|s| s.ends_with('\n')),
    ));
    let mut events: Vec<_> = children
        .iter()
        .filter(|child| child.str("type") == Some("comment"))
        .map(|child| {
            (
                position(child, "start"),
                Node::new("Comment").with("text", visible(child.str("text").unwrap_or_default())),
            )
        })
        .collect();
    whitespace(
        &mut events,
        &spaces,
        if crlf > lf { "\r\n" } else { "\n" },
        indent,
    );
    binary_spacing(program, &children, &spaces, &mut style, &mut events);
    occurrences(program, &children, &mut events);
    (style, events)
}

fn semantic(item: &Node) -> bool {
    !item.is("Comment") && !item.is("Blank")
}

struct Scope {
    start: usize,
    end: usize,
    function: usize,
    statements: Vec<usize>,
    events: Vec<Event>,
}

fn declarations(
    program: &Node,
    layout: &Node,
    view: &mut Node,
    mut events: Vec<Event>,
) -> Vec<Node> {
    let original = program.nodes("functions");
    let statements = program
        .node("main")
        .map(|main| main.nodes("statements"))
        .unwrap_or_default();
    let imports = program.texts("imports");
    let mut functions = view.node_list("functions");
    let main = functions.len();
    let mut root = Vec::new();
    let mut scopes: Vec<Scope> = Vec::new();
    let mut script = false;
    let mut parts = Vec::new();
    for entry in layout.nodes("references") {
        let index = position(entry, "index");
        let at = position(entry, "start");
        let end = position(entry, "end");
        match entry.str("field") {
            Some("main.statements") => {
                let Some(statement) = statements.get(index) else {
                    continue;
                };
                if !semantic(statement) && program.get("mainComments").is_none() {
                    continue;
                };
                if !script {
                    parts.push(root.len());
                    root.push((at, Node::new("Function").with("name", "main")));
                    scopes.push(Scope {
                        start: at,
                        end,
                        function: main,
                        statements: Vec::new(),
                        events: Vec::new(),
                    });
                    script = true;
                }
                if let Some(scope) = scopes.last_mut() {
                    scope.end = end;
                    if semantic(statement) {
                        scope.statements.push(start(statement));
                    }
                }
            }
            Some("functions") => {
                let Some(function) = original.get(index) else {
                    continue;
                };
                root.push((
                    at,
                    Node::new("Function").with_opt("name", function.str("name")),
                ));
                let body = function
                    .node("body")
                    .map(|body| {
                        body.nodes("statements")
                            .into_iter()
                            .filter(|node| semantic(node))
                            .map(start)
                            .collect()
                    })
                    .unwrap_or_default();
                scopes.push(Scope {
                    start: at,
                    end,
                    function: index,
                    statements: body,
                    events: Vec::new(),
                });
                script = false;
            }
            Some("imports") => {
                if let Some(text) = imports.get(index) {
                    root.push((at, link("Import", text.clone())));
                    script = false;
                }
            }
            _ => {}
        }
    }
    if parts.len() > 1 {
        for (i, &index) in parts.iter().enumerate() {
            root[index].1.set("part", (i + 1) as f64);
        }
    }
    let named_main = functions.iter().any(|f| f.str("name") == Some("main"));
    if !parts.is_empty() || (view.node("main").is_some() && !named_main) {
        let mut function = Node::new("Function").with("name", "main");
        if named_main {
            function.set("entry", true);
            for &index in &parts {
                root[index].1.set("entry", true);
            }
        }
        function.set_opt("body", view.get("main").cloned());
        function.set_opt("parameters", view.get("mainParameters").cloned());
        functions.push(function);
        if parts.is_empty() {
            root.push((usize::MAX, Node::new("Function").with("name", "main")));
        }
    }
    for function in &mut functions {
        function.remove("comments");
        function.remove("blankAfter");
        if let Some(Value::Node(body)) = function.fields.get_mut("body")
            && let Some(Value::List(items)) = body.fields.get_mut("statements")
        {
            items.retain(|item| item.as_node().is_none_or(semantic));
        }
    }
    scopes.retain(|scope| scope.start != usize::MAX && scope.end != usize::MAX);
    scopes.sort_by_key(|scope| scope.start);
    let mut cursor = 0;
    for event in events {
        while cursor < scopes.len() && scopes[cursor].end <= event.0 {
            cursor += 1;
        }
        if let Some(scope) = scopes
            .get_mut(cursor)
            .filter(|scope| scope.start <= event.0)
        {
            scope.events.push(event);
        } else {
            root.push(event);
        }
    }
    let mut main_index = 0;
    let mut part = 0;
    for scope in scopes {
        let function = &mut functions[scope.function];
        let offset = if scope.function == main {
            main_index
        } else {
            0
        };
        if scope.function == main {
            main_index += scope.statements.len();
        }
        if !scope.events.is_empty() || (scope.function == main && parts.len() > 1) {
            let mut links = function.node_list("layout");
            if scope.function == main && parts.len() > 1 {
                part += 1;
                links.push(link("Part", part as f64));
            }
            let mut local: Vec<_> = scope
                .statements
                .into_iter()
                .enumerate()
                .map(|(i, at)| (at, link("Statement", (offset + i + 1) as f64)))
                .collect();
            local.extend(scope.events);
            links.extend(sequence(local));
            function.set("layout", links);
        }
    }
    view.set("functions", functions);
    for field in [
        "main",
        "mainParameters",
        "mainComments",
        "comments",
        "imports",
    ] {
        view.remove(field);
    }
    sequence(root)
}

// Claim nested trivia from the inside out. Only blocks with non-default
// layout need statement links. The CST itself stays on the original tree.
fn strip(node: &mut Node, events: &mut Vec<Event>, inside: bool) {
    let block = node.is("Block");
    let nested = block && inside && !events.is_empty();
    let layout = node.remove("layout");
    let mut local = Vec::new();
    if nested {
        for (i, statement) in node
            .nodes("statements")
            .into_iter()
            .filter(|s| semantic(s))
            .enumerate()
        {
            local.push((start(statement), link("Statement", (i + 1) as f64)));
        }
    }
    for value in node.fields.values_mut() {
        match value {
            Value::Node(child) => strip(child, events, inside || block),
            Value::List(items) => {
                for item in items {
                    if let Value::Node(child) = item {
                        strip(child, events, inside || block);
                    }
                }
            }
            _ => {}
        }
    }
    let Some(Value::Node(range)) = layout.filter(|_| nested) else {
        return;
    };
    let (from, to) = (position(&range, "start"), position(&range, "end"));
    if from >= to || to == usize::MAX {
        return;
    }
    let first = events.partition_point(|event| event.0 < from);
    let last = events.partition_point(|event| event.0 < to);
    if first < last {
        local.extend(events.drain(first..last));
        if let Some(Value::List(items)) = node.fields.get_mut("statements") {
            items.retain(|item| item.as_node().is_none_or(semantic));
        }
        node.set("layout", sequence(local));
    }
}

pub(super) fn relative_layout(program: &Node) -> Option<Node> {
    let layout = program.node("layout")?;
    let syntax = layout.node("syntax")?;
    let mut view = program.clone();
    let (style, mut events) = observe(program, syntax);
    view.set("style", style);
    let links = if program.is("Program") && layout.get("references").is_some() {
        events.sort_by_key(|event| event.0);
        strip(&mut view, &mut events, false);
        declarations(program, layout, &mut view, events)
    } else {
        strip(&mut view, &mut Vec::new(), false);
        for (index, item) in program
            .nodes("items")
            .into_iter()
            .enumerate()
            .filter(|(_, item)| semantic(item))
        {
            events.push((start(item), link("Item", (index + 1) as f64)));
        }
        if let Some(Value::List(items)) = view.fields.get_mut("items") {
            for item in items {
                if let Value::Node(child) = item
                    && child.is("SourceItem")
                {
                    child.remove("start");
                    child.remove("end");
                }
            }
        }
        sequence(events)
    };
    view.set("layout", links);
    Some(view)
}
