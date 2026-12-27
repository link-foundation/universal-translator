//! A machine array has a fixed capacity. Give an unaliased local buffer an
//! independent used length and copy only when the next store would overflow.
use super::real_printing::names_of;
use crate::meta::{Node, bound_operations::array_operation, rewrite, same_meaning, walk};

fn local(program: &Node, array: &str) -> bool {
    let (mut declarations, mut references, mut appends) = (0, 0, 0);
    let mut safe = true;
    walk(program, |item| {
        if item.str("name") == Some(array) {
            if item.is("Name") {
                references += 1;
            } else if item.is("Declaration")
                && item.node("value").is_some_and(|v| v.is("ArrayLiteral"))
                && item.str("type").is_none_or(|t| t == "array")
            {
                declarations += 1;
            } else {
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
        if !item.node("array").is_some_and(|n| n.is_name(array)) {
            return;
        }
        if item.is("Length") || item.is("Index") {
            references -= 1;
        } else if item.is("ArrayAppend") {
            references -= 1;
            appends += 1;
            safe &= item.node("value").is_some_and(|v| {
                (v.is("Name") || v.is("Number")) && v.str("type").is_none_or(|t| t == "integer")
            });
        }
    });
    // All references must be accounted for. A single static append site can
    // execute an arbitrary number of times.
    safe && references == 0 && declarations == 1 && appends == 1
}

struct Buffer {
    array: String,
    used: String,
    next: String,
    index: String,
}

impl Buffer {
    fn new(array: &str, suffix: &str) -> Self {
        Self {
            array: array.into(),
            used: format!("utsize{suffix}"),
            next: format!("utnext{suffix}"),
            index: format!("utidx{suffix}"),
        }
    }

    fn op(&self, key: &str) -> Node {
        array_operation(
            key,
            &[
                ("array", &self.array),
                ("used", &self.used),
                ("next", &self.next),
                ("index", &self.index),
            ],
        )
    }

    fn available(&self, reserved: &std::collections::HashSet<String>) -> bool {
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
                    result.push(s);
                }
            }
            item.with("statements", result)
        })
    }

    fn recover(&self, program: Node) -> Node {
        let mut restored = false;
        let candidate = rewrite(program.clone(), |item| {
            if !item.is("Block") {
                return item;
            }
            let statements = item.nodes("statements");
            let mut result = Vec::new();
            let mut i = 0;
            while i < statements.len() {
                let s = statements[i];
                if s.is("Declaration") && s.str("name") == Some(self.used.as_str()) {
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
            && local(&original, &self.array)
            && same_meaning(&program, &self.lower(original.clone()))
        {
            original
        } else {
            program
        }
    }
}

pub(crate) fn lower(mut program: Node) -> Node {
    let mut arrays = Vec::new();
    walk(&program, |item| {
        if item.is("ArrayAppend")
            && let Some(n) = item
                .node("array")
                .filter(|n| n.is("Name"))
                .and_then(|n| n.str("name"))
        {
            arrays.push(n.to_owned());
        }
    });
    if arrays.is_empty() {
        return program;
    }
    let reserved = names_of(&program, str::to_lowercase);
    let mut suffix = 0;
    for array in arrays {
        if local(&program, &array) {
            loop {
                suffix += 1;
                let buffer = Buffer::new(&array, &suffix.to_string());
                if buffer.available(&reserved) {
                    program = buffer.lower(program);
                    break;
                }
            }
        }
    }
    program
}

pub(crate) fn read(mut program: Node) -> Node {
    let mut buffers = Vec::new();
    walk(&program, |item| {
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
    for buffer in buffers {
        program = buffer.recover(program);
    }
    program
}
