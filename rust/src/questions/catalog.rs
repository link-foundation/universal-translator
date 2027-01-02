//! Compile the finite lookup graph into reversible terminal streams.
//! Expansion follows named productions only. Literals carry no references.
use super::{MAX_DEPTH, valid};
use crate::meta::links::{
    Fields, Link, children, elements, fields, named, read_relations, reference, references, value,
};
use crate::meta::ontology::ontology;
use links_notation::LiNo;
use std::collections::{BTreeMap, BTreeSet};

type Rules = BTreeMap<String, Rule>;
type Strings = BTreeMap<String, String>;

#[derive(Clone, Debug)]
enum Terminal {
    Literal(String),
    Slot(String),
    Repeat(Vec<Terminal>),
}

#[derive(Clone, Debug)]
pub(super) struct Rule {
    kind: String,
    parts: Vec<Terminal>,
}

impl Rule {
    pub(super) fn render(&self, path: &str) -> String {
        self.expand(path, &[])
    }

    // Each repeated model slot refers to one intermediate identifier.
    // Reusing its index keeps the signature, parameter types and body in sync.
    fn at_depth(&self, depth: usize) -> impl Iterator<Item = (&Terminal, usize)> {
        self.parts.iter().flat_map(move |part| {
            let (items, indices) = match part {
                Terminal::Repeat(step) => (step.as_slice(), 1..depth.saturating_sub(1)),
                _ => (std::slice::from_ref(part), 0..1),
            };
            indices.flat_map(move |index| items.iter().map(move |item| (item, index)))
        })
    }

    pub(super) fn expand(&self, path: &str, extra: &[(&str, &str)]) -> String {
        let names: Vec<_> = path.split('.').collect();
        let mut output = String::new();
        for (part, index) in self.at_depth(names.len()) {
            output.push_str(match part {
                Terminal::Literal(text) => text,
                Terminal::Slot(name) => match name.as_str() {
                    "model" => names[index],
                    "field" => names[names.len() - 1],
                    _ => {
                        extra
                            .iter()
                            .find(|(key, _)| *key == name)
                            .expect("validated question slot")
                            .1
                    }
                },
                Terminal::Repeat(_) => unreachable!("steps are expanded by at_depth"),
            });
        }
        output
    }

    pub(super) fn recognize(&self, source: &str) -> Option<String> {
        (2..=MAX_DEPTH).find_map(|depth| self.recognize_depth(source, depth, false))
    }

    pub(super) fn recognize_prefix(&self, source: &str) -> Option<String> {
        (2..=MAX_DEPTH)
            .rev()
            .find_map(|depth| self.recognize_depth(source, depth, true))
    }

    fn recognize_depth(&self, source: &str, depth: usize, prefix: bool) -> Option<String> {
        let mut rest = source;
        let mut names = [""; MAX_DEPTH];
        for (part, index) in self.at_depth(depth) {
            match part {
                Terminal::Literal(text) => rest = rest.strip_prefix(text.as_str())?,
                Terminal::Slot(slot) => {
                    let capture = match slot.as_str() {
                        "model" => &mut names[index],
                        "field" => &mut names[depth - 1],
                        _ => return None,
                    };
                    let length = rest.bytes().take_while(u8::is_ascii_alphanumeric).count();
                    let (identifier, tail) = rest.split_at(length);
                    if identifier.is_empty() || (!capture.is_empty() && *capture != identifier) {
                        return None;
                    }
                    *capture = identifier;
                    rest = tail;
                }
                Terminal::Repeat(_) => unreachable!("steps are expanded by at_depth"),
            }
        }
        if !prefix && !rest.is_empty() {
            return None;
        }
        let path = names[..depth].join(".");
        valid(&path).then_some(path)
    }

    fn check(&self, kind: &str, slots: &[&str]) -> Result<(), String> {
        let actual: BTreeSet<_> = self
            .parts
            .iter()
            .filter_map(|part| match part {
                Terminal::Slot(name) => Some(name.as_str()),
                Terminal::Literal(_) | Terminal::Repeat(_) => None,
            })
            .collect();
        if self.kind != kind || actual != slots.iter().copied().collect() {
            return Err(format!(
                "Expected {kind} with slots {slots:?}, got {} with {actual:?}",
                self.kind
            ));
        }
        Ok(())
    }
}

struct Graph<'a> {
    entries: BTreeMap<&'a str, (&'a str, &'a [Link])>,
    active: BTreeSet<String>,
    rules: Rules,
}

impl<'a> Graph<'a> {
    fn compile(groups: &'a [Link]) -> Result<Rules, String> {
        let mut graph = Self {
            entries: BTreeMap::new(),
            active: BTreeSet::new(),
            rules: Rules::new(),
        };
        for (kind, items) in fields(groups)? {
            if !ontology().reaches(kind, "node") {
                return Err(format!("Unresolved question concept {kind}"));
            }
            for (id, parts) in fields(items)? {
                if parts.is_empty() || graph.entries.insert(id, (kind, parts)).is_some() {
                    return Err(format!("Duplicate or empty question definition {id}"));
                }
            }
        }
        let ids: Vec<_> = graph.entries.keys().copied().collect();
        for id in ids {
            graph.resolve(id)?;
        }
        Ok(graph.rules)
    }

    fn resolve(&mut self, id: &str) -> Result<(), String> {
        if self.rules.contains_key(id) {
            return Ok(());
        }
        if !self.active.insert(id.to_owned()) {
            return Err(format!("Cyclic question reference {id}"));
        }
        let &(kind, links) = self
            .entries
            .get(id)
            .ok_or_else(|| format!("Unresolved question reference {id}"))?;
        let mut parts = Vec::new();
        for link in links {
            if let LiNo::Ref(target) = link {
                self.resolve(target)?;
                parts.extend_from_slice(&self.rules[target].parts);
            } else {
                let (tag, values) = named(link)?;
                let text = reference(values)?;
                parts.push(match (tag, text.as_str()) {
                    ("repeat", _) => {
                        self.resolve(&text)?;
                        let step = &self.rules[&text].parts;
                        if step.iter().any(|item| match item {
                            Terminal::Repeat(_) => true,
                            Terminal::Slot(slot) => slot != "model",
                            Terminal::Literal(_) => false,
                        }) {
                            return Err(format!("Invalid question path step {text}"));
                        }
                        Terminal::Repeat(step.clone())
                    }
                    ("literal", _) => Terminal::Literal(text),
                    ("break", "line") => Terminal::Literal("\n".to_owned()),
                    ("slot", "model" | "field" | "title" | "details" | "binding") => {
                        Terminal::Slot(text)
                    }
                    _ => return Err(format!("Unknown question terminal {tag} {text}")),
                });
            }
        }
        self.rules.insert(
            id.to_owned(),
            Rule {
                kind: kind.to_owned(),
                parts,
            },
        );
        self.active.remove(id);
        Ok(())
    }
}

pub(super) struct Binding {
    pub path: String,
    pub api: String,
    pub description: String,
    pub details: String,
    pub sources: Strings,
    pub code: Rules,
}

pub(super) struct Catalog {
    pub aliases: Strings,
    pub names: Strings,
    pub natural: Rules,
    pub model: Rules,
    pub queries: Rules,
    pub nested_queries: Rules,
    pub phrases: Rules,
    pub bindings: Vec<Binding>,
    pub services: BTreeMap<String, Binding>,
    pub readings: Strings,
}

fn entries<T>(
    values: &[Link],
    mut read: impl FnMut(&str, &[Link]) -> Result<T, String>,
) -> Result<BTreeMap<String, T>, String> {
    fields(values)?
        .into_iter()
        .map(|(key, ids)| Ok((key.to_owned(), read(key, ids)?)))
        .collect()
}

fn find<'a>(rules: &'a Rules, id: &str) -> Result<&'a Rule, String> {
    rules
        .get(id)
        .ok_or_else(|| format!("Unknown question production {id}"))
}

fn binding(
    rules: &Rules,
    model: &Rules,
    values: Fields<'_>,
    path: String,
    api: String,
) -> Result<Binding, String> {
    let detail_id = value(&values, "description")?;
    let details = find(rules, &detail_id)?;
    details.check("Sentence", &[])?;
    let code = entries(elements(&values, "targets")?, |id, ids| {
        find(model, id)?;
        let rule = find(rules, &reference(ids)?)?;
        rule.check("Function", &["model", "field"])?;
        Ok(rule.clone())
    })?;
    Ok(Binding {
        path,
        api,
        description: details.render(""),
        details: detail_id,
        sources: Strings::new(),
        code,
    })
}

fn readings(sections: &Fields<'_>, rules: &Rules, names: &Strings) -> Result<Strings, String> {
    let mut variants = BTreeMap::<String, Vec<String>>::new();
    let groups = elements(sections, "variants")?;
    fields(groups)?;
    for item in groups {
        let (id, children) = named(item)?;
        let [expression] = children else {
            return Err(format!("Invalid syntax rule {id}"));
        };
        let (op, values) = named(expression)?;
        if !ontology().reaches(op, "syntax-expression") {
            return Err(format!("Unresolved syntax operator {op}"));
        }
        let mut phrases = match op {
            "syntax-choice" => Vec::new(),
            "syntax-sequence" => vec![String::new()],
            _ => return Err(format!("Unknown syntax operator {op}")),
        };
        for token in references(values)? {
            let suffixes = if let Some(words) = variants.get(&token) {
                words.clone()
            } else {
                let rule = find(rules, &token)?;
                rule.check(&rule.kind, &[])?;
                vec![rule.render("")]
            };
            if op == "syntax-choice" {
                phrases.extend(suffixes);
            } else {
                phrases = phrases
                    .iter()
                    .flat_map(|prefix| {
                        suffixes
                            .iter()
                            .map(move |suffix| format!("{prefix}{suffix}"))
                    })
                    .collect();
            }
        }
        variants.insert(id.to_owned(), phrases);
    }
    let mut result = Strings::new();
    for (path, ids) in fields(elements(sections, "readings")?)? {
        if !names.contains_key(path) {
            return Err(format!("Unknown question path {path}"));
        }
        let id = reference(ids)?;
        for text in variants
            .get(&id)
            .ok_or_else(|| format!("Unknown variant {id}"))?
        {
            if result
                .insert(text.to_ascii_lowercase(), path.to_owned())
                .is_some_and(|prior| prior != path)
            {
                return Err(format!("Ambiguous question {text}"));
            }
        }
    }
    Ok(result)
}

// Check global identities before converting anonymous applications into
// a local field view. Only terms and the document root have identities.
#[derive(Clone, Copy)]
enum Role {
    Root,
    Section,
    Group,
    Term,
    Operand,
}

fn validate<'a>(link: &'a Link, role: Role, names: &mut BTreeSet<&'a str>) -> Result<(), String> {
    let (children, next) = match (role, link) {
        (
            Role::Root | Role::Term,
            LiNo::Link {
                id: Some(id),
                values,
            },
        ) => {
            if id.is_empty() || values.is_empty() || !names.insert(id.as_str()) {
                return Err(format!("Expected a unique question definition {id}"));
            }
            let next = if matches!(role, Role::Root) {
                Role::Section
            } else {
                Role::Operand
            };
            (values.as_slice(), next)
        }
        (Role::Operand, LiNo::Ref(_)) => return Ok(()),
        (Role::Section | Role::Group | Role::Operand, LiNo::Link { id: None, values }) => {
            let [LiNo::Ref(head), args @ ..] = values.as_slice() else {
                return Err("Question relation needs a reference head".to_owned());
            };
            if head.is_empty() || args.is_empty() {
                return Err("Empty question relation".to_owned());
            }
            let next = match (role, head.as_str()) {
                (Role::Group, _) | (Role::Section, "variants" | "bindings") => Role::Term,
                (Role::Section, "definitions") => Role::Group,
                _ => Role::Operand,
            };
            (args, next)
        }
        _ => return Err("Expected an anonymous relation or a named question term".to_owned()),
    };
    for child in children {
        validate(child, next, names)?;
    }
    Ok(())
}

fn check_targets(sections: &Fields<'_>) -> Result<(), String> {
    let members = |name: &str| {
        ontology()
            .get(name)
            .map(|entry| entry.first("members"))
            .ok_or_else(|| format!("Unknown target set {name}"))
    };
    let queries = members("question-queries")?;
    for section in [
        "queries",
        "aliases",
        "natural",
        "interfaces",
        "services",
        "model",
    ] {
        let actual: BTreeSet<_> = fields(elements(sections, section)?)?.into_keys().collect();
        let targets = if section == "model" {
            members("binding-languages")?
        } else {
            members(&format!("question-{section}"))?
        };
        let expected: BTreeSet<_> = targets
            .iter()
            .filter(|id| section != "model" || !queries.contains(id))
            .map(String::as_str)
            .collect();
        if actual != expected {
            let missing = expected.difference(&actual).collect::<Vec<_>>();
            let unknown = actual.difference(&expected).collect::<Vec<_>>();
            return Err(format!(
                "Invalid question {section}: missing {missing:?}, unknown {unknown:?}"
            ));
        }
    }
    Ok(())
}

fn localized_phrases(
    section: &[Link],
    rules: &Rules,
    natural: &Rules,
    phrases: &mut Rules,
    bindings: &[Binding],
) -> Result<(), String> {
    for (language, ids) in fields(section)? {
        if !natural.contains_key(language) || language == "english" {
            return Err(format!("Unknown question language {language}"));
        }
        for key in references(ids)? {
            if !key.starts_with(&format!("{language}.")) || phrases.contains_key(&key) {
                return Err(format!("Invalid localized question {key}"));
            }
            phrases.insert(key.clone(), find(rules, &key)?.clone());
        }
    }
    for language in natural.keys().filter(|name| name.as_str() != "english") {
        let rule = |role: &str| find(phrases, &format!("{language}.{role}"));
        rule("machine.cpu")?.check("Question", &[])?;
        rule("machine.gpu")?.check("Question", &[])?;
        rule("question")?.check("Question", &["model", "field"])?;
        rule("query")?.check("Sentence", &["binding"])?;
        for role in ["model", "web", "program"] {
            rule(role)?.check("Sentence", &[])?;
        }
        if let Some(template) = phrases.get(&format!("{language}.native")) {
            template.check("Sentence", &["binding"])?;
        } else {
            for item in bindings {
                rule(&item.details)?.check("Sentence", &[])?;
            }
        }
    }
    Ok(())
}

pub(super) fn compile(source: &str) -> Result<Catalog, String> {
    let roots = links_notation::parse_lino_to_links(source).map_err(|error| error.to_string())?;
    let [root] = roots.as_slice() else {
        return Err("Expected one questions document".to_owned());
    };
    validate(root, Role::Root, &mut BTreeSet::new())?;
    let roots = read_relations(roots);
    let sections = fields(children(&roots[0], "questions")?)?;
    check_targets(&sections)?;
    let section = |name| elements(&sections, name);
    let rules = Graph::compile(section("definitions")?)?;
    let table = |name, kind| {
        entries(section(name)?, |_, ids| {
            let rule = find(&rules, &reference(ids)?)?;
            rule.check(kind, &["model", "field"])?;
            Ok(rule.clone())
        })
    };
    let model = table("model", "Function")?;
    let natural = table("natural", "Sentence")?;
    let queries = table("queries", "Query")?;
    let nested_queries = table("nested-queries", "Query")?;
    if nested_queries.len() != 1 || !nested_queries.contains_key("sql") {
        return Err("Invalid question nested queries".to_owned());
    }
    let aliases = entries(section("aliases")?, |_, ids| {
        let id = reference(ids)?;
        find(&queries, &id)?;
        Ok(id)
    })?;
    let names = entries(section("names")?, |path, ids| {
        if !valid(path) {
            return Err(format!("Invalid named selector {path}"));
        }
        let rule = find(&rules, &reference(ids)?)?;
        rule.check("Question", &[])?;
        Ok(rule.render(""))
    })?;
    let known_path = |path: &str| {
        if names.contains_key(path) {
            Ok(())
        } else {
            Err(format!("Unresolved question path {path}"))
        }
    };
    let terms = |key| {
        entries(section(key)?, |path, ids| {
            known_path(path)?;
            references(ids)?
                .iter()
                .map(|id| {
                    let rule = find(&rules, id)?;
                    rule.check(&rule.kind, &[])?;
                    Ok(rule.render(""))
                })
                .collect::<Result<Vec<_>, String>>()
        })
    };
    let readings = readings(&sections, &rules, &names)?;
    // JavaScript uses these during discovery. Check their links here too.
    terms("signals")?;
    let mut phrases = entries(section("phrases")?, |_, ids| {
        Ok(find(&rules, &reference(ids)?)?.clone())
    })?;
    find(&phrases, "prefix")?.check("Word", &[])?;
    find(&phrases, "summary")?.check("Sentence", &["title", "details"])?;
    find(&phrases, "model")?.check("Sentence", &["model", "field"])?;
    find(&phrases, "query")?.check("Sentence", &["model", "field", "binding"])?;
    find(&phrases, "question")?.check("Question", &["model", "field"])?;
    let mut interfaces = Strings::new();
    fields(section("bindings")?)?;
    for (api, ids) in fields(section("interfaces")?)? {
        for id in references(ids)? {
            if interfaces.insert(id.clone(), api.to_owned()).is_some() {
                return Err(format!("Duplicate interface binding {id}"));
            }
        }
    }
    let mut bindings = Vec::new();
    let mut assigned = BTreeSet::new();
    for entry in section("bindings")? {
        let (id, children) = named(entry)?;
        let values = fields(children)?;
        let path = value(&values, "path")?;
        known_path(&path)?;
        let api = interfaces
            .remove(id)
            .ok_or_else(|| format!("Missing interface for {id}"))?;
        let mut item = binding(&rules, &model, values, path, api)?;
        let key = format!("source.{}", item.details);
        for target in item.code.keys() {
            let source = phrases
                .get(&format!("{key}.{target}"))
                .or_else(|| phrases.get(&key))
                .ok_or_else(|| format!("Missing question source {key} for {target}"))?;
            source.check(&source.kind, &[])?;
            item.sources.insert(target.clone(), source.render(""));
            let pair = format!("{}/{target}", item.path);
            if !assigned.insert(pair.clone()) {
                return Err(format!("Ambiguous question binding {pair}"));
            }
        }
        bindings.push(item);
    }
    if !interfaces.is_empty() {
        return Err("Unknown question interface binding".to_owned());
    }
    localized_phrases(
        section("localized")?,
        &rules,
        &natural,
        &mut phrases,
        &bindings,
    )?;
    let services = entries(section("services")?, |api, values| {
        binding(
            &rules,
            &model,
            fields(values)?,
            String::new(),
            api.to_owned(),
        )
    })?;
    Ok(Catalog {
        aliases,
        names,
        model,
        natural,
        queries,
        nested_queries,
        phrases,
        bindings,
        services,
        readings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    const SOURCE: &str = include_str!("../../../data/translation/questions.lino");
    #[test]
    fn lexical_choice_and_repeated_slots() {
        let catalog = compile(SOURCE).unwrap();
        assert_eq!(catalog.readings.len(), 304);
        assert_eq!(
            catalog.readings["which graphics card do i have?"],
            "machine.gpu"
        );
        let rule = &catalog.model["python"];
        let code = rule.render("article.title");
        assert_eq!(rule.recognize(&code).as_deref(), Some("article.title"));
        assert!(
            rule.recognize(&code.replacen("article", "other", 1))
                .is_none()
        );
    }

    #[test]
    fn question_identities_are_global_and_applications_are_anonymous() {
        for (reference, definition) in [
            ("slot model", "slot: model"),
            ("python python-model", "python: python-model"),
            ("node-cpu:", "answer:"),
            ("interrogative:", "model-field:"),
            ("literal processor", "literal: processor"),
        ] {
            let bad = SOURCE.replacen(reference, definition, 1);
            assert_ne!(bad, SOURCE);
            assert!(compile(&bad).is_err());
        }
    }

    #[test]
    fn question_graph_requires_resolved_acyclic_definitions() {
        for change in ["missing", "model-field", "(slot unknown)"] {
            let invalid = SOURCE.replacen(
                "model-field: model-name",
                &format!("model-field: {change}"),
                1,
            );
            assert!(compile(&invalid).is_err());
        }
    }

    #[test]
    fn localized_questions_and_explanations() {
        use crate::questions::{CONTEXT, translate};
        for language in CONTEXT.natural.keys() {
            if language != "english" {
                for (role, path) in [
                    ("machine.cpu", "machine.cpu"),
                    ("machine.gpu", "machine.gpu"),
                    ("question", "user.idNumber"),
                ] {
                    let text = CONTEXT.phrases[&format!("{language}.{role}")].render(path);
                    assert_eq!(
                        translate(&text, language, "json", None).unwrap(),
                        format!("$.{path}\n"),
                        "{language}"
                    );
                }
            }
            for item in CONTEXT.bindings.iter().chain(CONTEXT.services.values()) {
                let path = if item.path.is_empty() {
                    "account.name"
                } else {
                    &item.path
                };
                for (target, rule) in &item.code {
                    let original = rule.render(path);
                    let explanation = translate(&original, target, language, None).unwrap();
                    assert_eq!(
                        translate(&explanation, language, target, None)
                            .unwrap()
                            .trim(),
                        original,
                        "{language}"
                    );
                }
            }
        }
    }

    #[test]
    fn question_targets_are_complete_and_unambiguous() {
        for (before, after) in [
            ("arabic arabic-description", "arbaic arabic-description"),
            ("arabic.web arabic.program", "arabic.program"),
            ("repeat name-step", "repeat field-name"),
            ("repeat name-step", "repeat selector"),
            ("sql sql-nested", "json sql-nested"),
            ("thai.model thai.query", "thai.model hindi.query"),
            (
                "source.linux-bios-details firmware-file",
                "source.linux-bios-details selector",
            ),
            ("lino links", "line links"),
            ("os node-cpu", "device node-cpu"),
            ("    blood blood-model\n", ""),
            ("linq linq-queries", "linqq linq-queries"),
            ("    web\n", "    network\n"),
            ("ruby ruby-linux-cpu", "javascript ruby-linux-cpu"),
        ] {
            let bad = SOURCE.replacen(before, after, 1);
            assert_ne!(bad, SOURCE);
            assert!(compile(&bad).is_err(), "{after}");
        }
        let catalog = compile(SOURCE).unwrap();
        for source in [
            "$.constructor.name",
            "$.account.prototype",
            "$.K.name",
            "$.123.name",
        ] {
            assert!(catalog.queries["jsonpath"].recognize(source).is_none());
        }
    }
}
