//! A machine array has a fixed capacity. Give an unaliased local buffer an
//! independent used length and copy only when the next store would overflow.
use super::{c_array_growth::returns_owned_array, real_printing::names_of};
use crate::meta::{Node, Value, bound_operations::array_operation, rewrite, same_meaning, walk};
use std::collections::HashSet;

fn owned_producers(program: &Node) -> HashSet<String> {
    let mut producers = HashSet::new();
    walk(program, |item| {
        if item.is("Function")
            && let Some(name) = item.str("name")
            && item
                .node("body")
                .is_some_and(|body| returns_owned_array(item, body))
        {
            producers.insert(name.to_owned());
        }
    });
    producers
}

fn passes_buffer(item: &Node, array: &str) -> bool {
    let call = match item.kind.as_str() {
        "Evaluate" => item.node("expression"),
        "Declaration" | "Print" | "Return" => item.node("value"),
        _ => None,
    };
    call.is_some_and(|value| {
        value.is("Call")
            && value
                .nodes("arguments")
                .iter()
                .any(|arg| arg.is_name(array))
    })
}

// A callee may retain the array. Only transfer it at the last use in the
// block that created it, never in a nested loop or before a resize.
fn final_argument(body: &Node, array: &str) -> bool {
    let statements = body.nodes("statements");
    let Some(start) = statements
        .iter()
        .position(|s| s.is("Declaration") && s.str("name") == Some(array))
    else {
        return false;
    };
    for item in statements[start + 1..].iter().rev() {
        if passes_buffer(item, array) {
            return true;
        }
        if names_of(item, str::to_owned).contains(array) {
            return false;
        }
    }
    false
}

// These operations observe the logical length without retaining an alias.
fn exposes_length(statement: &Node, array: &str) -> bool {
    (statement.is("Return") && statement.node("value").is_some_and(|v| v.is_name(array)))
        || (statement.is("Evaluate")
            && statement.node("expression").is_some_and(|v| {
                v.is("WriteFileBytes")
                    && v.nodes("arguments")
                        .get(1)
                        .is_some_and(|n| n.is_name(array))
            }))
}

// A parameter or local in another procedure is a different binding.
// Keep the function header in scope so same-procedure aliases still fail.
fn map_scopes(mut program: Node, mut transform: impl FnMut(Node) -> Node) -> Node {
    let mut apply = |node: &mut Node| {
        *node = transform(std::mem::replace(node, Node::new("Block")));
    };
    if let Some(Value::List(functions)) = program.fields.get_mut("functions") {
        for item in functions {
            if let Value::Node(function) = item {
                apply(function);
            }
        }
    }
    if let Some(Value::Node(main)) = program.fields.get_mut("main") {
        apply(main);
    }
    program
}

fn local(program: &Node, array: &str, producers: &HashSet<String>) -> bool {
    let (mut declarations, mut appends) = (0, 0);
    let transferred = final_argument(program.node("body").unwrap_or(program), array);
    let mut references = if transferred { -1 } else { 0 };
    let mut safe = true;
    walk(program, |item| {
        if item.str("name") == Some(array) {
            if item.is("Name") {
                references += 1;
            } else if item.is("Declaration")
                && item.node("value").is_some_and(|v| {
                    v.is("ArrayLiteral")
                        || v.is("NewArray")
                        || (v.is("Call")
                            && v.str("callee").is_some_and(|id| producers.contains(id)))
                })
                && item
                    .str("type")
                    .is_none_or(|t| matches!(t, "array" | "array<text>"))
            {
                declarations += 1;
            } else if !item.is("IndexAssignment") {
                safe = false;
            }
        }
        if item.str("variable") == Some(array)
            || item
                .nodes("parameters")
                .iter()
                .any(|p| p.str("name") == Some(array))
            || item.texts("parameters").iter().any(|p| p == array)
        {
            safe = false;
        }
        if exposes_length(item, array) {
            references -= 1;
        }
        if !item.node("array").is_some_and(|n| n.is_name(array)) {
            return;
        }
        if item.is("Length") || item.is("Index") {
            references -= 1;
        } else if item.is("ArrayAppend") {
            references -= 1;
            appends += 1;
            safe &= item.node("value").is_some_and(|v| {
                matches!(
                    v.kind.as_str(),
                    "Name"
                        | "Number"
                        | "Index"
                        | "Length"
                        | "Binary"
                        | "Unary"
                        | "Text"
                        | "ReadLine"
                        | "Call"
                ) && v
                    .str("type")
                    .is_none_or(|t| matches!(t, "integer" | "text"))
            });
        }
    });
    // All references must be accounted for. Each append site can
    // execute an arbitrary number of times.
    safe && references == 0 && declarations == 1 && appends > 0
}

struct Buffer {
    array: String,
    used: String,
    next: String,
    index: String,
    text: bool,
}

impl Buffer {
    fn new(array: &str, suffix: &str) -> Self {
        Self {
            array: array.into(),
            text: false,
            used: format!("utsize{suffix}"),
            next: format!("utnext{suffix}"),
            index: format!("utidx{suffix}"),
        }
    }

    fn op(&self, key: &str) -> Node {
        let tree = array_operation(
            key,
            &[
                ("array", &self.array),
                ("used", &self.used),
                ("next", &self.next),
                ("index", &self.index),
            ],
        );
        if !self.text {
            return tree;
        }
        // Text elements are host handles. Even unused slots need a valid handle.
        rewrite(tree, |mut item| {
            if item.str("type") == Some("array") {
                item.set("type", "array<text>");
            }
            if item.is("Index") {
                item.set("type", "text");
            }
            if item.is("NewArray") {
                item.set(
                    "fill",
                    Node::new("Text").with("value", "").with("type", "text"),
                );
            }
            item
        })
    }

    fn available(&self, reserved: &HashSet<String>) -> bool {
        [&self.used, &self.next, &self.index]
            .iter()
            .all(|id| !reserved.contains(*id))
    }

    fn lower(&self, program: Node) -> Node {
        rewrite(program, |item| {
            if item.is("Length") && item.node("array").is_some_and(|n| n.is_name(&self.array)) {
                return self.op("used");
            }
            if !item.is("Block") {
                return item;
            }
            let mut result = Vec::new();
            for s in item.node_list("statements") {
                if s.is("Declaration") && s.str("name") == Some(self.array.as_str()) {
                    result.push(s.with("mutable", true));
                    result.push(self.op("start"));
                } else if s.is("ArrayAppend")
                    && s.node("array").is_some_and(|n| n.is_name(&self.array))
                {
                    result.push(self.op("grow"));
                    result.push(
                        Node::new("IndexAssignment")
                            .with("name", self.array.as_str())
                            .with("index", self.op("used"))
                            .with("value", s.node("value").unwrap().clone()),
                    );
                    result.push(self.op("advance"));
                } else {
                    if exposes_length(&s, &self.array) || passes_buffer(&s, &self.array) {
                        result.push(self.op("trim"));
                    }
                    result.push(s);
                }
            }
            item.with("statements", result)
        })
    }

    fn recover(&self, program: Node, producers: &HashSet<String>) -> Node {
        let mut restored = false;
        let trim = self.op("trim");
        let candidate = rewrite(program.clone(), |item| {
            if !item.is("Block") {
                return item;
            }
            let statements = item.nodes("statements");
            let mut result = Vec::new();
            let mut i = 0;
            while i < statements.len() {
                let s = statements[i];
                if (s.is("Declaration") && s.str("name") == Some(self.used.as_str()))
                    || (s.is("If") && same_meaning(s, &trim))
                {
                    i += 1;
                    continue;
                }
                if s.is("If")
                    && let Some(store) = statements.get(i + 1)
                    && store.is("IndexAssignment")
                    && store.str("name") == Some(self.array.as_str())
                    && store
                        .node("index")
                        .is_some_and(|index| index.is_name(&self.used))
                    && statements
                        .get(i + 2)
                        .is_some_and(|next| next.is("Assignment"))
                    && let Some(value) = store.node("value")
                {
                    result.push(
                        Node::new("ArrayAppend")
                            .with("array", self.op("array"))
                            .with("value", value.clone()),
                    );
                    restored = true;
                    i += 3;
                } else {
                    result.push(s.clone());
                    i += 1;
                }
            }
            item.with("statements", result)
        });
        if !restored {
            return program;
        }
        let original = rewrite(candidate, |item| {
            if item.is_name(&self.used) {
                self.op("capacity")
            } else {
                item
            }
        });
        // Validate every instruction and every use of the temporary names.
        if self.available(&names_of(&original, str::to_lowercase))
            && local(&original, &self.array, producers)
            && same_meaning(&program, &self.lower(original.clone()))
        {
            original
        } else {
            program
        }
    }
}

pub(crate) fn lower(program: Node) -> Node {
    let producers = owned_producers(&program);
    let reserved = names_of(&program, str::to_lowercase);
    let mut suffix = 0;
    map_scopes(program, |mut program| {
        let mut arrays = Vec::new();
        walk(&program, |item| {
            if item.is("ArrayAppend")
                && let Some(n) = item.node("array").filter(|n| n.is("Name"))
                && let Some(name) = n.str("name")
            {
                arrays.push((name.to_owned(), n.str("type") == Some("array<text>")));
            }
        });
        for (array, text) in arrays {
            if local(&program, &array, &producers) {
                loop {
                    suffix += 1;
                    let mut buffer = Buffer::new(&array, &suffix.to_string());
                    buffer.text = text;
                    if buffer.available(&reserved) {
                        program = buffer.lower(program);
                        break;
                    }
                }
            }
        }
        program
    })
}

fn read_scope(mut program: Node, producers: &HashSet<String>) -> Node {
    let mut buffers = Vec::new();
    let mut text_buffers = HashSet::new();
    walk(&program, |item| {
        if item.is("Declaration")
            && let Some(name) = item.str("name")
            && let Some(value) = item.node("value").filter(|n| n.is("NewArray"))
            && value.node("fill").is_some_and(|v| v.is("Text"))
        {
            text_buffers.insert(name.to_owned());
        }
        if item.is("Declaration")
            && let Some(suffix) = item.str("name").and_then(|s| s.strip_prefix("utsize"))
            && !suffix.is_empty()
            && !suffix.starts_with('0')
            && suffix.bytes().all(|n| n.is_ascii_digit())
            && let Some(value) = item.node("value").filter(|n| n.is("Length"))
            && let Some(array) = value
                .node("array")
                .filter(|n| n.is("Name"))
                .and_then(|n| n.str("name"))
        {
            buffers.push(Buffer::new(array, suffix));
        }
    });
    for mut buffer in buffers {
        buffer.text = text_buffers.contains(&buffer.next);
        program = buffer.recover(program, producers);
    }
    program
}

pub(crate) fn read(program: Node) -> Node {
    let producers = owned_producers(&program);
    let restored = map_scopes(program, |scope| read_scope(scope, &producers));
    // Removing growth assignments can reveal a fresh array return that
    // another procedure grows further, regardless of declaration order.
    let recovered = owned_producers(&restored);
    if recovered.len() > producers.len() {
        map_scopes(restored, |scope| read_scope(scope, &recovered))
    } else {
        restored
    }
}
