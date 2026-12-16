//! Explicit bindings between named productions in a structural grammar merge.
use super::{Grammar, GrammarError, GrammarMergeOptions, GrammarWorkspace, error};
use crate::meta::links::references;
use links_notation::{LiNo, ParserConfig, parse_lino_to_links_with_config};
use meta_language::grammar::merge::{GrammarMergeAlternativeReason, MergedGrammarGroup};
use meta_language::grammar::{GrammarExpr, GrammarSourceName};
use meta_language::{LinkId, LinkMetadata, LinkNetwork, SubstitutionRule};
use std::collections::BTreeMap;

fn commands(document: &str) -> Result<Vec<Vec<String>>, GrammarError> {
    let roots = parse_lino_to_links_with_config(document, &ParserConfig::without_comments())
        .map_err(error)?;
    let [
        LiNo::Link {
            id: Some(id),
            values,
        },
    ] = roots.as_slice()
    else {
        return Err(error("Expected one grammar-substitutions document"));
    };
    if id != "grammar-substitutions" || values.is_empty() {
        return Err(error("Expected a nonempty grammar-substitutions document"));
    }
    values
        .iter()
        .map(|command| match command {
            LiNo::Link { id: None, values } => references(values).map_err(error),
            _ => Err(error("Expected a grammar substitution command")),
        })
        .collect()
}

#[derive(Default)]
struct Plan {
    start: Option<String>,
    edits: BTreeMap<String, (String, bool)>,
}

fn plan(group: &MergedGrammarGroup, document: &str) -> Result<Plan, GrammarError> {
    let resolve = |source: &str, name: &str| {
        let key = format!("{source}:{name}");
        group
            .identities
            .get(&key)
            .and_then(|canonical| group.grammar.rule(canonical))
            .filter(|rule| !source.contains(':') && rule.attributes.parameters.is_empty())
            .map(|rule| rule.name.clone())
            .ok_or_else(|| {
                error(format!(
                    "Expected a parameterless rule in this grammar group: {key}"
                ))
            })
    };
    let mut plan = Plan::default();
    for command in commands(document)? {
        match command.as_slice() {
            [op, source, name] if op == "start" && plan.start.is_none() => {
                plan.start = Some(resolve(source, name)?);
            }
            [op, source, name, other, target] if op == "extend" || op == "replace" => {
                let left = resolve(source, name)?;
                let right = resolve(other, target)?;
                if plan.edits.contains_key(&left) {
                    return Err(error(format!("Duplicate substitution for {source}:{name}")));
                }
                // Follow only substitution edges, never ordinary grammar recursion.
                let mut next = &right;
                loop {
                    if next == &left {
                        return Err(error("Cyclic grammar substitution"));
                    }
                    let Some((destination, _)) = plan.edits.get(next) else {
                        break;
                    };
                    next = destination;
                }
                plan.edits.insert(left, (right, op == "extend"));
            }
            _ => {
                return Err(error(
                    "Expected one start or a grammar extend/replace command",
                ));
            }
        }
    }
    Ok(plan)
}

fn bindings(plan: &Plan) -> (LinkNetwork, BTreeMap<&str, LinkId>) {
    // The first reference owns the binding. In the alternatives, a reference
    // back to that owner denotes its original expression.
    let mut graph = LinkNetwork::new();
    let mut bindings = BTreeMap::new();
    for (name, (target, extend)) in &plan.edits {
        let left = graph.insert_point(name);
        let right = graph.insert_point(target);
        let binding = graph.insert_link([left, left], LinkMetadata::new());
        bindings.insert(name.as_str(), binding);
        let rule = if *extend {
            SubstitutionRule::new([left, left], [left, left, right])
        } else {
            SubstitutionRule::new([left, left], [left, right])
        };
        graph.apply_substitution(&rule);
    }
    (graph, bindings)
}

fn substitute(original: GrammarExpr, graph: &LinkNetwork, binding: LinkId) -> GrammarExpr {
    let alternative = |id: LinkId| {
        let point = graph.link(id).expect("bound grammar rule");
        GrammarExpr::NonTerminal(point.metadata().term().expect("named rule").into())
    };
    match *graph.link(binding).expect("updated binding").references() {
        [_, target] => alternative(target),
        [_, _, target] => GrammarExpr::Choice {
            ordered: true,
            alternatives: vec![original, alternative(target)],
        },
        _ => unreachable!("a replacement or an extension"),
    }
}

fn compose(group: &MergedGrammarGroup, plan: &Plan) -> Grammar {
    let old = &group.grammar;
    let mut result = Grammar::new().with_declarations(old.declarations().clone());
    result.set_kinds(old.kinds().to_vec());
    if let Some(format) = old.source_format() {
        result.set_source_format(format);
    }
    if let Some(start) = plan.start.as_deref().or(old.start()) {
        result.set_start(start);
    }
    let (graph, bindings) = bindings(plan);
    let mut aliases = BTreeMap::<_, Vec<GrammarSourceName>>::new();
    for (key, canonical) in &group.identities {
        if let Some((source, name)) = key.split_once(':') {
            aliases
                .entry(canonical.as_str())
                .or_default()
                .push(GrammarSourceName {
                    source: source.into(),
                    name: name.into(),
                });
        }
    }
    for mut rule in old.rules().iter().cloned() {
        if let Some(&binding) = bindings.get(rule.name.as_str()) {
            rule.expr = substitute(rule.expr, &graph, binding);
        }
        for alias in aliases.remove(rule.name.as_str()).unwrap_or_default() {
            if !rule.source_names.contains(&alias) {
                rule.source_names.push(alias);
            }
        }
        result.add_rule(rule);
    }
    result
}

impl GrammarWorkspace {
    /// Apply a Links Notation substitution document to one merged group.
    /// Source grammars are retained unchanged for export and replay.
    ///
    /// # Errors
    /// Rejects ambiguous declarations, invalid edits and unknown aliases.
    pub fn compose(
        &self,
        document: &str,
        language: &str,
        edition: &str,
    ) -> Result<Grammar, GrammarError> {
        let merged = self.merge(&GrammarMergeOptions::default())?;
        let group = merged
            .groups
            .iter()
            .find(|group| group.language == language && group.edition == edition)
            .ok_or_else(|| error(format!("No imported grammar for {language}@{edition}")))?;
        if group
            .alternatives
            .iter()
            .any(|a| a.reason == GrammarMergeAlternativeReason::DeclarationConflict)
        {
            return Err(error(
                "Resolve conflicting grammar declarations before substitution",
            ));
        }
        Ok(compose(group, &plan(group, document)?))
    }
}
