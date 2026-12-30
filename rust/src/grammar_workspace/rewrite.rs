//! Role-directed replacements on validated UTF-8 production boundaries.
use super::{FeatureParseOptions, GrammarError, GrammarWorkspace, error};
use std::collections::{BTreeMap, BTreeSet};

impl GrammarWorkspace {
    /// Replace exact occurrences of a syntax production. Reject recovered
    /// parses, overlapping matches and replacements that introduce siblings.
    pub fn rewrite_syntax(
        &self,
        source: &str,
        source_id: &str,
        mapping: &str,
        role: &str,
        from: &str,
        to: &str,
    ) -> Result<String, GrammarError> {
        if role.is_empty() || from.is_empty() || to.is_empty() {
            return Err(error(
                "Mapped rewrite requires a role and nonempty source and target text",
            ));
        }
        let parse = |text: &str| {
            let reading =
                self.parse_mapped(text, source_id, mapping, FeatureParseOptions::default())?;
            if !reading.outcome.ok || !reading.syntax.nodes("errors").is_empty() {
                return Err(error("Mapped rewrite requires a complete parse"));
            }
            let offset =
                |node: &super::Node, key: &str| node.number(key).unwrap_or_default() as usize;
            let mut leading = BTreeMap::new();
            let mut trailing = BTreeMap::new();
            for child in reading
                .syntax
                .nodes("children")
                .into_iter()
                .filter(|n| n.is("Trivia"))
            {
                let start = offset(child, "start");
                let end = offset(child, "end");
                if start < end {
                    leading.insert(start, end);
                    trailing.insert(end, start);
                }
            }
            Ok(reading
                .syntax
                .nodes("productions")
                .into_iter()
                .filter(|node| node.str("syntaxRole") == Some(role))
                .map(|node| {
                    let mut start = offset(node, "start");
                    let mut end = offset(node, "end");
                    while let Some(next) = leading.get(&start)
                        && start < end
                    {
                        start = *next;
                    }
                    while let Some(next) = trailing.get(&end)
                        && start < end
                    {
                        end = *next;
                    }
                    (node.str("rule").unwrap_or_default().to_owned(), start, end)
                })
                .collect::<Vec<_>>())
        };
        let mut result = String::new();
        let mut position = 0;
        let mut expected = Vec::new();
        for (rule, start, end) in parse(source)? {
            if source.get(start..end) != Some(from) {
                continue;
            }
            result.push_str(
                source
                    .get(position..start)
                    .ok_or_else(|| error("Ambiguous overlapping rewrite"))?,
            );
            let next = result.len();
            result.push_str(to);
            expected.push((rule, next, result.len()));
            position = end;
        }
        if expected.is_empty() {
            return Err(error("No matching syntax production"));
        }
        result.push_str(&source[position..]);
        let found: BTreeSet<_> = parse(&result)?.into_iter().collect();
        if expected.iter().any(|span| !found.contains(span)) {
            return Err(error("Replacement changed the mapped production boundary"));
        }
        Ok(result)
    }
}
