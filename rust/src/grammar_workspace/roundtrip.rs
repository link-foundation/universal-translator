use std::collections::{BTreeMap, BTreeSet};

use super::{FeatureParseOptions, GrammarReading, GrammarSource, GrammarWorkspace, error};
use crate::concrete_syntax::{reconstruct_concrete, record};
use crate::meta::{GrammarError, Node, Value};

/// The merged fragments index the original readings in descriptor order.
#[derive(Debug)]
pub struct GrammarRoundTrip {
    pub links: BTreeMap<String, String>,
    pub syntax: Node,
    pub readings: Vec<GrammarReading>,
}

/// Recompile independent grammars from Links and replay their concrete trees.
pub fn round_trip_grammars(
    descriptors: &[GrammarSource],
    source: &str,
    limits: &FeatureParseOptions,
) -> Result<GrammarRoundTrip, GrammarError> {
    let first = descriptors
        .first()
        .ok_or_else(|| error("Expected at least one grammar reading"))?;
    let mut original = GrammarWorkspace::new();
    let mut restored = GrammarWorkspace::new();
    let mut links = BTreeMap::new();
    for descriptor in descriptors {
        if descriptor.language != first.language || descriptor.edition != first.edition {
            return Err(error("Expected grammars for the same language and edition"));
        }
        let id = &descriptor.id;
        if links.contains_key(id) {
            return Err(error(format!("Duplicate grammar source {id}")));
        }
        original.import(descriptor.clone())?;
        let serialized = original.export("links", &first.language, &first.edition, Some(id))?;
        restored.import(GrammarSource {
            format: "links".into(),
            source: serialized.clone(),
            ..descriptor.clone()
        })?;
        links.insert(id.clone(), serialized);
    }
    let mut readings = Vec::new();
    for descriptor in descriptors {
        let id = &descriptor.id;
        let parse = |workspace: &GrammarWorkspace, text: &str| {
            let reading = workspace.parse(
                text,
                &first.language,
                &first.edition,
                Some(id),
                limits.clone(),
            )?;
            if !reading.outcome.ok || !reading.syntax.nodes("errors").is_empty() {
                return Err(error(format!(
                    "Grammar {id} rejected source: {:?}",
                    reading.outcome.rejection
                )));
            }
            Ok(reading)
        };
        let before = parse(&original, source)?;
        let replay = reconstruct_concrete(&before.syntax).map_err(error)?;
        let after = parse(&restored, &replay)?;
        if replay != source || before.syntax != after.syntax {
            return Err(error(format!("Links changed the concrete syntax for {id}")));
        }
        readings.push(after);
    }
    let syntax =
        merge_syntax(source, &first.language, &readings).with("edition", first.edition.as_str());
    Ok(GrammarRoundTrip {
        links,
        syntax,
        readings,
    })
}

// All ranges were validated by the workspace's concrete tree builder.
fn merge_syntax(source: &str, language: &str, readings: &[GrammarReading]) -> Node {
    let mut cuts = BTreeSet::new();
    let mut streams = Vec::new();
    let mut productions = Vec::new();
    for (index, reading) in readings.iter().enumerate() {
        let leaves = reading.syntax.nodes("children");
        for leaf in &leaves {
            cuts.insert(leaf.number("end").expect("concrete leaf end") as usize);
        }
        streams.push(leaves);
        for rule in reading.syntax.nodes("productions") {
            productions.push(rule.clone().with("reading", index as f64));
        }
    }
    let mut positions = vec![0; streams.len()];
    let mut children = Vec::new();
    let mut start = 0;
    for end in cuts {
        let primary = streams[0][positions[0]];
        let mut leaves = Vec::new();
        for (stream, position) in streams.iter().zip(&mut positions) {
            leaves.push(Value::Number(*position as f64));
            if stream[*position].number("end") == Some(end as f64) {
                *position += 1;
            }
        }
        children.push(
            Node::new(&primary.kind)
                .with("type", primary.str("type").unwrap_or_default())
                .with("start", start as f64)
                .with("end", end as f64)
                .with("text", &source[start..end])
                .with("leaves", Value::List(leaves)),
        );
        start = end;
    }
    record(source, language, children, productions)
}
