//! Concrete source data shared by the grouped and sequential Meta views.
//! Like source locations, it stays outside the fields compared for meaning.

use super::{Node, Value};
use crate::source_origins::{SourceOrigin, comment_origins};
use std::sync::Arc;

pub(crate) fn retain(mut program: Node, source: &str, language: &str) -> Node {
    if let Some(syntax) = &mut program.syntax {
        // The parser knows the base grammar. Retain the requested edition too.
        if let Some((base, _)) = language.split_once('@')
            && syntax.str("language") == Some(base)
        {
            Arc::make_mut(syntax).set("language", language);
        }
    } else {
        program.syntax = Some(Arc::new(crate::source_syntax::source_syntax(
            source,
            language,
            Some(&program),
            &[],
        )));
    }
    program
}

pub(crate) fn fragment(mut program: Node, source: &str, language: &str) -> Node {
    program.syntax = None;
    retain(program, source, language)
}

fn bounds(origin: &SourceOrigin) -> Option<(usize, usize)> {
    Some((origin.covered.first()?.0, origin.covered.last()?.1))
}

fn range(node: &Node) -> Option<(usize, usize)> {
    if let Some(span) = node.origin.as_deref().and_then(bounds) {
        return Some(span);
    }
    if node.is("Block") {
        let statements = node.nodes("statements");
        return Some((range(statements.first()?)?.0, range(statements.last()?)?.1));
    }
    None
}

fn reference(
    field: &str,
    index: Option<usize>,
    value: &Value,
    comment: Option<&SourceOrigin>,
) -> Node {
    let mut entry = Node::new("LayoutReference")
        .with("field", field)
        .with_opt("index", index.map(|i| i as f64));
    if let Some((start, end)) = comment
        .and_then(bounds)
        .or_else(|| value.as_node().and_then(range))
    {
        entry.set("start", start as f64);
        entry.set("end", end as f64);
    }
    entry
}

fn references(node: &Node) -> Vec<Node> {
    let mut refs = Vec::new();
    for (field, child) in &node.fields {
        let (key, value) = if node.is("Program") && field == "main" {
            let Some(list) = child.as_node().and_then(|block| block.get("statements")) else {
                continue;
            };
            ("main.statements", list)
        } else {
            (field.as_str(), child)
        };
        match value {
            Value::List(items) => {
                let comments = comment_origins(node, key);
                for (i, item) in items.iter().enumerate() {
                    if item.as_node().is_some()
                        || matches!(key, "comments" | "mainComments" | "imports")
                    {
                        refs.push(reference(
                            key,
                            Some(i),
                            item,
                            comments.get(i).and_then(Option::as_deref),
                        ));
                    }
                }
            }
            Value::Node(_) => refs.push(reference(key, None, value, None)),
            _ => {}
        }
    }
    if let Some(syntax) = node
        .concrete()
        .filter(|_| !node.texts("imports").is_empty())
    {
        let imports = syntax
            .nodes("productions")
            .into_iter()
            .filter(|p| p.str("concept") == Some("Import"))
            .collect::<Vec<_>>();
        let mut entries = refs
            .iter_mut()
            .filter(|item| item.str("field") == Some("imports"))
            .collect::<Vec<_>>();
        if entries.len() == imports.len() {
            for (entry, decl) in entries.iter_mut().zip(imports) {
                entry.set_opt("start", decl.number("start"));
                entry.set_opt("end", decl.number("end"));
            }
        }
    }
    // A lifted function may have no span. Order the whole function group
    // by its first known declaration comment so undocumented siblings stay
    // in order. The comment range still belongs only to the comment.
    let group_start = node.nodes("functions").into_iter().find_map(|function| {
        comment_origins(function, "comments")
            .into_iter()
            .flatten()
            .find_map(|origin| bounds(&origin).map(|span| span.0))
    });
    refs.sort_by_key(|r| {
        let fallback = match r.str("field") {
            Some("functions") => group_start,
            _ => None,
        };
        r.number("start")
            .map(|n| n as usize)
            .or(fallback)
            .unwrap_or(usize::MAX)
    });
    refs
}

fn strip(node: &mut Node) {
    node.syntax = None;
    node.origin = None;
    for child in node.fields.values_mut() {
        match child {
            Value::Node(item) => strip(item),
            Value::List(items) => {
                for value in items {
                    if let Value::Node(item) = value {
                        strip(item);
                    }
                }
            }
            _ => {}
        }
    }
}

impl Node {
    /// Borrow the exact token and trivia stream retained on a text reading.
    pub fn concrete(&self) -> Option<&Node> {
        self.syntax.as_deref()
    }

    /// References use field names, optional list indices and UTF-8 byte ranges.
    pub fn layout(&self) -> Node {
        let mut layout = Node::new("Layout").with("references", references(self));
        if let Some(syntax) = self.concrete() {
            layout.set("syntax", syntax.clone());
            layout.set("start", 0.0);
            layout.set_opt("end", syntax.number("end"));
        } else if let Some((start, end)) = range(self) {
            layout.set("start", start as f64);
            layout.set("end", end as f64);
        }
        layout
    }

    /// Expose layout as ordinary fields for JSON or Links Notation output.
    pub fn with_layout(self) -> Node {
        super::rewrite(self, |mut node| {
            if !node.kind.is_empty() {
                node.set("layout", node.layout());
            }
            node
        })
    }

    /// Discard the source record and all nested locations.
    pub fn to_ast(&self) -> Node {
        let mut tree = self.clone();
        strip(&mut tree);
        tree
    }

    /// Interleave functions, comments and top-level statements in source order.
    pub fn to_sequence(&self) -> Node {
        if !self.is("Program") {
            return self.clone();
        }
        let mut seq = self.clone();
        seq.kind = "SequenceProgram".into();
        seq.remove("main");
        let mut items = Vec::new();
        for mut entry in references(self) {
            let Some(field) = entry.str("field") else {
                continue;
            };
            let list = if field == "main.statements" {
                self.node("main").and_then(|main| main.get("statements"))
            } else {
                seq.remove(field);
                self.get(field)
            };
            let Some(value) = list else {
                continue;
            };
            let selected = match (entry.number("index"), value.as_list()) {
                (Some(index), Some(list)) => &list[index as usize],
                _ => value,
            };
            entry.kind = "SourceItem".into();
            entry.origin = selected.as_node().and_then(|item| item.origin.clone());
            entry.set("value", selected.clone());
            items.push(entry);
        }
        seq.with("items", items)
    }

    /// Restore the grouped program consumed by semantic passes and writers.
    pub fn to_dictionary(&self) -> Node {
        if !self.is("SequenceProgram") {
            return self.clone();
        }
        let mut program = self.clone();
        program.kind = "Program".into();
        program.remove("items");
        let mut statements = Vec::new();
        for item in self.nodes("items") {
            let (Some(key), Some(value)) = (item.str("field"), item.get("value")) else {
                continue;
            };
            if key == "main.statements" {
                statements.push(value.clone());
            } else if item.get("index").is_none() {
                program.set(key, value.clone());
            } else if let Value::List(list) = program
                .fields
                .entry(key.into())
                .or_insert_with(|| Value::List(Vec::new()))
            {
                list.push(value.clone());
            }
        }
        program.with(
            "main",
            Node::new("Block").with("statements", Value::List(statements)),
        )
    }
}
