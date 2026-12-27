//! Semantic regions in original input and final output, independent of spelling.

use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::sync::Arc;

use crate::Translator;
use crate::meta::{GrammarError, Node, Value, sql_values, walk};
use crate::source_origins::{SourceOrigin, comment_origins, expression_origins};
use crate::source_spans::{self, Line, Span};

/// A half-open UTF-8 byte range in a source text.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct ByteRange {
    pub start: usize,
    pub end: usize,
}

/// Two source regions sharing meaning. Either endpoint can occur in several
/// pairs when translation splits or joins a semantic construct.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct TranslationRegion {
    pub source: ByteRange,
    pub target: ByteRange,
}

type Entries = BTreeMap<usize, Vec<Vec<Span>>>;

fn metadata(key: &str) -> bool {
    matches!(
        key,
        "type"
            | "returnType"
            | "mutable"
            | "bindingMutable"
            | "contentMutable"
            | "syntax"
            | "comments"
            | "mainComments"
            | "annotations"
            | "parameterAnnotations"
            | "trailing"
            | "block"
            | "blankAfter"
    )
}

fn owned(origins: &[Arc<SourceOrigin>], source: &str) -> Vec<Span> {
    source_spans::merge(
        origins
            .iter()
            .filter(|origin| origin.source.as_ref() == source)
            .flat_map(|origin| origin.spans.iter().copied())
            .collect(),
    )
    .into_iter()
    .filter_map(|(start, end)| {
        let text = source.get(start..end)?;
        let left = text.len() - text.trim_start().len();
        let right = text.trim_end().len();
        (left < right).then_some((start + left, start + right))
    })
    .collect()
}

fn add_entry(entries: &mut Entries, key: usize, spans: Vec<Span>) {
    if !spans.is_empty() {
        entries.entry(key).or_default().push(spans);
    }
}

// A direct SQLite helper can reorder or repeat equal arguments. Replay
// its substitutions only for a single returned arithmetic expression per
// function, with no statements inserted by the lowering pass.
fn inlined_sql(program: Node) -> Option<Node> {
    let functions = program.nodes("functions");
    if functions.is_empty() {
        return None;
    }
    for function in functions {
        let body = function.node("body")?.nodes("statements");
        let [statement] = body.as_slice() else {
            return None;
        };
        let value = statement.node("value")?;
        if !statement.is("Return") || !(value.is("Binary") || value.is("Unary")) {
            return None;
        }
    }
    let count = program.node("main")?.nodes("statements").len();
    let lowered = sql_values::lower_output(program);
    (lowered.nodes("functions").is_empty()
        && lowered.node("main")?.nodes("statements").len() == count)
        .then_some(lowered)
}

#[derive(Default)]
struct Collector {
    identities: HashMap<String, usize>,
    binary_origins: HashMap<usize, bool>,
}

impl Collector {
    fn identify(&mut self, key: String) -> usize {
        let next = self.identities.len();
        *self.identities.entry(key).or_insert(next)
    }

    fn value(&mut self, value: &Value, source: &str, entries: &mut Entries) -> usize {
        let key = match value {
            Value::Node(node) => return self.visit(node, source, entries),
            Value::List(items) => format!(
                "list:{:?}",
                items
                    .iter()
                    .map(|item| self.value(item, source, entries))
                    .collect::<Vec<_>>()
            ),
            Value::Text(text) => format!("text:{text}"),
            Value::Bool(value) => format!("bool:{value}"),
            Value::Number(value) => format!("number:{value}"),
        };
        self.identify(key)
    }

    fn visit(&mut self, node: &Node, source: &str, entries: &mut Entries) -> usize {
        let fields: Vec<_> = node
            .fields
            .iter()
            .filter(|(key, _)| !metadata(key))
            .map(|(key, value)| (key, self.value(value, source, entries)))
            .collect();
        let key = self.identify(format!("{}:{fields:?}", node.kind));
        if !matches!(node.kind.as_str(), "Program" | "Block" | "Blank") {
            let spans = owned(&expression_origins(node), source);
            if node.is("Binary") {
                *self.binary_origins.entry(key).or_default() |=
                    node.origin.is_some() || spans.len() < 2;
            }
            add_entry(entries, key, spans);
        }
        for field in ["comments", "mainComments"] {
            for (index, origin) in comment_origins(node, field).iter().enumerate() {
                if let Some(origin) = origin {
                    let comment = self.identify(format!("comment:{key}:{field}:{index}"));
                    add_entry(
                        entries,
                        comment,
                        owned(std::slice::from_ref(origin), source),
                    );
                }
            }
        }
        key
    }

    fn collect(&mut self, node: &Node, source: &str) -> Entries {
        let mut entries = Entries::new();
        self.visit(node, source, &mut entries);
        entries
    }

    fn read(
        &mut self,
        translator: &Translator,
        source: &str,
        language: &str,
        other: &str,
    ) -> Result<Entries, GrammarError> {
        if let Ok(fragment) = translator.parse_fragment(source, language) {
            let program = fragment.program;
            let mut entries = self.collect(&program, source);
            if other == "sql"
                && let Some(lowered) = inlined_sql(program)
            {
                // Only reorder leaves. Enclosing expressions keep their original spans.
                let mut operands = Entries::new();
                walk(&lowered, |part| {
                    if part.is("Name") || part.is("Number") {
                        self.visit(part, source, &mut operands);
                    }
                });
                entries.extend(operands);
            }
            return Ok(entries);
        }
        let mut result = Entries::new();
        let after = source_spans::lines(source);
        for part in translator.parse_partial(source, language)?.parts {
            if part.status != crate::PartStatus::Read {
                continue;
            }
            let before = source_spans::lines(&part.source);
            let positions: Vec<_> = (0..before.len())
                .map(|row| Some(part.start + row + 1))
                .collect();
            let fragment = translator.parse_fragment(&part.source, language)?;
            for (key, groups) in self.collect(&fragment.program, &part.source) {
                result.entry(key).or_default().extend(
                    groups
                        .iter()
                        .map(|spans| source_spans::remap(spans, &before, &after, &positions)),
                );
            }
        }
        Ok(result)
    }
}

fn row_at(lines: &[Line], byte: usize) -> usize {
    lines
        .partition_point(|line| line.start <= byte)
        .saturating_sub(1)
}

type Occurrences = BTreeMap<usize, Vec<Span>>;
type Rows = BTreeMap<usize, Occurrences>;
type Links = BTreeMap<usize, Vec<usize>>;

// Keep the spans of one occurrence together on each instruction row.
fn occurrences_by_row(groups: &[Vec<Span>], lines: &[Line]) -> Rows {
    let mut rows = Rows::new();
    for (index, spans) in groups.iter().enumerate() {
        for &span in spans {
            rows.entry(row_at(lines, span.0))
                .or_default()
                .entry(index)
                .or_default()
                .push(span);
        }
    }
    rows
}

// A single row can split into several rows, or several can merge into one.
// Pool only exclusive neighbors and preserve tree traversal order. A single
// occurrence may own multiple instructions in that pool.
fn match_splits(
    one: &mut Rows,
    many: &Rows,
    links: &Links,
    reverse: &Links,
    mut record: impl FnMut(&Occurrences, &Occurrences),
) {
    for (row, neighbors) in links {
        if neighbors.len() < 2 || neighbors.iter().any(|n| reverse[n].len() != 1) {
            continue;
        }
        let mut pooled = Occurrences::new();
        for neighbor in neighbors {
            for (&index, spans) in &many[neighbor] {
                pooled.entry(index).or_default().extend_from_slice(spans);
            }
        }
        if pooled.len() == one[row].len() {
            record(&one[row], &pooled);
            one.remove(row);
        }
    }
}

struct Regions {
    source: Vec<Line>,
    target: Vec<Line>,
    pairs: BTreeSet<TranslationRegion>,
    covered: BTreeSet<(usize, usize)>,
}

impl Regions {
    fn add(&mut self, left: Span, right: Span) {
        if left.0 < left.1 && right.0 < right.1 {
            self.pairs.insert(TranslationRegion {
                source: ByteRange {
                    start: left.0,
                    end: left.1,
                },
                target: ByteRange {
                    start: right.0,
                    end: right.1,
                },
            });
            self.covered
                .insert((row_at(&self.source, left.0), row_at(&self.target, right.0)));
        }
    }

    fn semantic(&mut self, before: Entries, after: Entries, related: &BTreeSet<(usize, usize)>) {
        for (key, sources) in before {
            let Some(targets) = after.get(&key) else {
                continue;
            };
            if sources.len() == targets.len() {
                for (spans, other) in sources.iter().zip(targets) {
                    for &left in spans {
                        for &right in other {
                            if related.contains(&(
                                row_at(&self.source, left.0),
                                row_at(&self.target, right.0),
                            )) {
                                self.add(left, right);
                            }
                        }
                    }
                }
                continue;
            }
            // Inlining changes global counts. Preserve semantic order where
            // the repetitions still balance across linked rows.
            let mut left = occurrences_by_row(&sources, &self.source);
            let mut right = occurrences_by_row(targets, &self.target);
            let mut forward = Links::new();
            let mut reverse = Links::new();
            for &a in left.keys() {
                for &(_, b) in related.range((a, 0)..=(a, usize::MAX)) {
                    if right.contains_key(&b) {
                        forward.entry(a).or_default().push(b);
                        reverse.entry(b).or_default().push(a);
                    }
                }
            }
            match_splits(&mut left, &right, &forward, &reverse, |a, b| {
                self.match_row(a, b)
            });
            match_splits(&mut right, &left, &reverse, &forward, |b, a| {
                self.match_row(a, b)
            });
            for (a, groups) in left {
                for b in forward.get(&a).into_iter().flatten() {
                    if let Some(candidates) = right.get(b) {
                        self.match_row(&groups, candidates);
                    }
                }
            }
        }
    }

    fn match_row(&mut self, sources: &Occurrences, targets: &Occurrences) {
        let ordered: Vec<_> = targets.values().collect();
        for (index, spans) in sources.values().enumerate() {
            let candidates = if sources.len() == targets.len() {
                &ordered[index..=index]
            } else {
                ordered.as_slice()
            };
            for &other in candidates {
                for &left in spans {
                    for &right in other {
                        self.add(left, right);
                    }
                }
            }
        }
    }
}

pub(crate) fn region_map(
    translator: &Translator,
    source: &str,
    target: &str,
    from: &str,
    to: &str,
    line_map: &[(usize, usize)],
) -> Vec<TranslationRegion> {
    // Mapping rereads the final layout; these internal reads are not stages
    // of the translation exposed to the caller's trace hook.
    let reader = Translator {
        trace: None,
        ..translator.clone()
    };
    let mut regions = Regions {
        source: source_spans::lines(source),
        target: source_spans::lines(target),
        pairs: BTreeSet::new(),
        covered: BTreeSet::new(),
    };
    let mut collector = Collector::default();
    if let (Ok(mut before), Ok(after)) = (
        collector.read(&reader, source, from, to),
        collector.read(&reader, target, to, from),
    ) {
        // When neither reader has a range for a binary expression, matching
        // the two unions of child spans would cross-link separate operands.
        for (key, owned) in collector.binary_origins {
            if !owned {
                before.remove(&key);
            }
        }
        regions.semantic(before, after, &line_map.iter().copied().collect());
    }
    for &(a, b) in line_map {
        if let (Some(left), Some(right)) = (regions.source.get(a), regions.target.get(b))
            && !regions.covered.contains(&(a, b))
        {
            regions.add(
                (left.start + left.indent, left.end),
                (right.start + right.indent, right.end),
            );
        }
    }
    regions.pairs.into_iter().collect()
}
