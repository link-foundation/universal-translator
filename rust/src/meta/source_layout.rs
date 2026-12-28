//! Concrete source data shared by the grouped and sequential Meta views.
//! Like source locations, it stays outside the fields compared for meaning.

use super::{Node, Value};
use crate::source_origins::{SourceLocator, SourceOrigin, attach_comment_origins, comment_origins};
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

fn position(record: &Node, key: &str) -> Option<usize> {
    let number = record.number(key)?;
    (number >= 0.0 && number.fract() == 0.0).then_some(number as usize)
}

fn saved_origin(record: &Node, locator: &SourceLocator) -> Option<Arc<SourceOrigin>> {
    locator.byte_range(position(record, "start")?, position(record, "end")?)
}

fn restore_node(mut node: Node, locator: &SourceLocator) -> Node {
    let Some(Value::Node(layout)) = node.remove("layout") else {
        return node;
    };
    if !layout.is("Layout") {
        return node;
    }
    if node.origin.is_none() {
        node.origin = saved_origin(&layout, locator);
    }
    // Grouped comments are strings. Repeated text can have different origins.
    for field in ["comments", "mainComments"] {
        let Some(texts) = node.get(field).and_then(Value::as_list) else {
            continue;
        };
        if texts.is_empty() || !comment_origins(&node, field).is_empty() {
            continue;
        }
        let mut positions = vec![None; texts.len()];
        for entry in layout.nodes("references") {
            if entry.is("LayoutReference")
                && entry.str("field") == Some(field)
                && let Some(index) = position(entry, "index")
                && let Some(slot) = positions.get_mut(index)
            {
                *slot = saved_origin(entry, locator);
            }
        }
        node = attach_comment_origins(node, field, positions);
    }
    node
}

/// Recover private source records from materialized layout fields. The edited
/// nodes are authoritative, so the concrete text is only used for locations.
pub(crate) fn restore(mut program: Node) -> Node {
    let Some(Value::Node(layout)) = program.fields.get_mut("layout") else {
        return program;
    };
    if !layout.is("Layout") {
        return program;
    }
    let Some(Value::Node(syntax)) = layout.remove("syntax") else {
        return program;
    };
    if syntax.str("unit") == Some("utf8")
        && let Ok(source) = crate::reconstruct_concrete(&syntax)
    {
        let locator = SourceLocator::new(&source);
        program.syntax = Some(Arc::new(syntax));
        return super::rewrite(program, |node| restore_node(node, &locator));
    }
    program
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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::meta::tree::{json_node, to_json};
    use crate::{Mode, Translator, reconstruct_concrete};

    fn round_trip(translator: &Translator, source: &str, language: &str) -> Node {
        let parsed = translator.parse_meta(source, language).unwrap();
        let live = translator.generalize_meta(&parsed).unwrap();
        let json = to_json(Some(&Value::Node(parsed.with_layout())));
        let saved = json_node(&serde_json::from_str(&json).unwrap());
        let restored = translator.generalize_meta(&saved).unwrap();
        assert_eq!(
            reconstruct_concrete(restored.concrete().unwrap()).unwrap(),
            source
        );
        assert_eq!(
            restored.to_sequence().with_layout(),
            live.to_sequence().with_layout(),
            "{language}"
        );
        assert_eq!(
            restored.clone().with_layout(),
            live.with_layout(),
            "{language}"
        );
        restored
    }

    #[test]
    fn saved_concrete_tree_preserves_nested_byte_ranges() {
        let source = "// π\r\nconsole.log(Math.abs(-7));\r\n";
        let restored = round_trip(&Translator::new(), source, "javascript");
        let call = restored
            .node("main")
            .unwrap()
            .nodes("statements")
            .last()
            .unwrap()
            .node("expression")
            .unwrap();
        assert_eq!(call.layout().number("start"), Some(7.0));
        let literal = call.nodes("arguments")[0].nodes("arguments")[0].layout();
        let start = position(&literal, "start").unwrap();
        let end = position(&literal, "end").unwrap();
        assert_eq!(&source[start..end], "-7");
    }

    #[test]
    fn saved_negative_exponents_include_the_sign() {
        let translator = Translator::new();
        for (language, source) in [
            ("matlab", "disp(2 ^ -3);"),
            (
                "vb",
                "Module Program\nSub Main()\nConsole.WriteLine(2 ^ -3)\nEnd Sub\nEnd Module\n",
            ),
        ] {
            let restored = round_trip(&translator, source, language);
            let call = restored
                .node("main")
                .unwrap()
                .nodes("statements")
                .last()
                .unwrap()
                .node("expression")
                .unwrap();
            let exponent = call.nodes("arguments")[0].node("right").unwrap().layout();
            let start = position(&exponent, "start").unwrap();
            let end = position(&exponent, "end").unwrap();
            assert_eq!(&source[start..end], "-3", "{language}");
        }
    }

    #[test]
    fn saved_comment_ranges_use_the_field_and_index() {
        let translator = Translator::new();
        let input = "// π 😀\n\n// π 😀\nfunction plus(a) {\n  return a + 5;\n}\n// π 😀\nconsole.log(plus(2));";
        for language in ["english", "wat"] {
            let source = translator
                .translate(input, "javascript", language, Mode::default())
                .unwrap();
            round_trip(
                &translator,
                &source.replace("\r\n", "\n").replace('\n', "\r\n"),
                language,
            );
        }
    }

    #[test]
    fn malformed_saved_ranges_do_not_index_the_source() {
        let locator = SourceLocator::new("π");
        let mut layout = Node::new("Layout").with("end", 2.0);
        for start in [-1.0, 0.5, 1.0, 3.0, f64::INFINITY] {
            layout.set("start", start);
            assert!(saved_origin(&layout, &locator).is_none());
        }
        layout.set("start", 2.0);
        layout.set("end", 0.0);
        assert!(saved_origin(&layout, &locator).is_none());
    }
}
