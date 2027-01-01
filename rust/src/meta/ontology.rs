//! The ontology of the meta language, described as data in data/ontology/.
//!
//! concepts.lino defines every term the meta language uses: node kinds and
//! their fields, types, operators, and the capabilities a program may need.
//! Every term is defined by links to other terms (an `is` chain that reaches
//! the root term `concept`), never by prose alone. support.lino declares,
//! per target, the capabilities a writer cannot express yet, with a reason;
//! a translation that needs one of them is refused with that reason instead
//! of writing code that looks right but is not. The JavaScript twin is
//! js/src/meta/ontology.js; both engines read the same files.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::LazyLock;

use super::definitions;
use super::links::{named, references, values_of};
use super::sql_values::{is_output as is_sql_output, is_selection as is_sql_selection};
use super::tree::{Node, Value, walk};

pub const CONCEPTS: &str = include_str!("../../../data/ontology/concepts.lino");
pub const SUPPORT: &str = include_str!("../../../data/ontology/support.lino");

/// One entry of the ontology: its term and its keys, in file order. A key
/// may repeat (`with` does).
#[derive(Clone, Debug)]
pub struct Entry {
    pub id: String,
    pub keys: Vec<(String, Vec<String>)>,
}

impl Entry {
    /// Every value list of a key.
    pub fn values(&self, key: &str) -> Vec<&[String]> {
        self.keys
            .iter()
            .filter(|(name, _)| name == key)
            .map(|(_, values)| values.as_slice())
            .collect()
    }

    /// The values of the first occurrence of a key.
    pub fn first(&self, key: &str) -> &[String] {
        self.values(key).first().copied().unwrap_or(&[])
    }
}

fn entries_of(source: &str, root: &str) -> Result<Vec<Entry>, String> {
    let document = definitions::document(source, root)?;
    let mut entries = Vec::new();
    for entry in values_of(&document) {
        let (id, links) = named(entry)?;
        let mut keys = Vec::new();
        for link in links {
            let (key, children) = named(link)?;
            let values = if root == "ontology" && key == "binding" && children.len() != 1 {
                definitions::binding_values(children)?
            } else {
                references(children)?
            };
            keys.push((key.to_owned(), values));
        }
        entries.push(Entry {
            id: id.to_owned(),
            keys,
        });
    }
    Ok(entries)
}

/// The ontology: every term with its entry, in file order.
pub struct Ontology {
    order: Vec<String>,
    entries: BTreeMap<String, Entry>,
}

fn load() -> Result<Ontology, String> {
    let mut order = Vec::new();
    let mut entries = BTreeMap::new();
    for entry in entries_of(CONCEPTS, "ontology")? {
        if entries.contains_key(&entry.id) {
            return Err(format!("The ontology defines {} twice", entry.id));
        }
        order.push(entry.id.clone());
        entries.insert(entry.id.clone(), entry);
    }
    let parents = entries
        .iter()
        .map(|(name, entry)| {
            (
                name.clone(),
                entry.first("is").first().cloned().unwrap_or_default(),
            )
        })
        .collect();
    for (id, members) in definitions::resolve(definitions::SOURCE, &parents)? {
        order.push(id.clone());
        entries.insert(
            id.clone(),
            Entry {
                id,
                keys: vec![
                    ("is".into(), vec!["concept-set".into()]),
                    ("members".into(), members),
                ],
            },
        );
    }
    Ok(Ontology { order, entries })
}

static ONTOLOGY: LazyLock<Result<Ontology, String>> = LazyLock::new(load);

/// The ontology, loaded once.
pub fn ontology() -> &'static Ontology {
    match &*ONTOLOGY {
        Ok(ontology) => ontology,
        Err(error) => panic!("data/ontology/concepts.lino: {error}"),
    }
}

impl Ontology {
    fn member(&self, set: &str, value: &str) -> bool {
        self.get(set).is_some_and(|entry| {
            entry
                .first("members")
                .binary_search_by(|name| name.as_str().cmp(value))
                .is_ok()
        })
    }

    pub fn get(&self, term: &str) -> Option<&Entry> {
        self.entries.get(term)
    }

    pub fn has(&self, term: &str) -> bool {
        self.entries.contains_key(term)
    }

    pub fn terms(&self) -> impl Iterator<Item = &str> {
        self.order.iter().map(String::as_str)
    }

    /// The parent term of a term.
    pub fn parent_of(&self, term: &str) -> Option<&str> {
        self.get(term)?.first("is").first().map(String::as_str)
    }

    /// Whether a term reaches an ancestor by following `is`.
    pub fn reaches(&self, term: &str, ancestor: &str) -> bool {
        let mut seen = BTreeSet::new();
        let mut current = Some(term);
        while let Some(term) = current {
            if term == ancestor {
                return true;
            }
            if !seen.insert(term) {
                return false;
            }
            current = self.parent_of(term);
        }
        false
    }

    /// The terms that reach an ancestor, in file order.
    pub fn terms_under(&self, ancestor: &str) -> Vec<&str> {
        self.terms()
            .filter(|term| *term != ancestor && self.reaches(term, ancestor))
            .collect()
    }

    /// All fields a node kind carries, including the inherited ones.
    pub fn fields_of(&self, kind: &str) -> Vec<String> {
        let mut fields = Vec::new();
        let mut seen = BTreeSet::new();
        let mut current = Some(kind);
        while let Some(term) = current {
            if !seen.insert(term) {
                break;
            }
            let Some(entry) = self.get(term) else { break };
            fields.extend(entry.first("carries").iter().cloned());
            current = self.parent_of(term);
        }
        fields
    }

    /// The sort a field of a node kind holds.
    pub fn field_sort(&self, kind: &str, field: &str) -> Option<String> {
        let mut seen = BTreeSet::new();
        let mut current = Some(kind);
        while let Some(term) = current {
            if !seen.insert(term) {
                break;
            }
            let entry = self.get(term)?;
            if entry.first("carries").iter().any(|f| f == field) {
                return entry.first(field).first().cloned();
            }
            current = self.parent_of(term);
        }
        None
    }

    /// The problems of the ontology: empty when every term is formally
    /// defined. The rules mirror validateOntology in the JavaScript twin.
    pub fn validate(&self) -> Vec<String> {
        let mut problems = Vec::new();

        for term in self.terms() {
            let entry = &self.entries[term];
            let mut report = |text: String| problems.push(format!("{term}: {text}"));
            let parents = entry.values("is");
            if parents.len() != 1 || parents[0].len() != 1 {
                report("needs exactly one is".into());
            } else if !self.has(&parents[0][0]) {
                report(format!("parent {} is not defined", parents[0][0]));
            } else if !self.reaches(term, "concept")
                || (term == "concept" && parents[0][0] != "concept")
            {
                report("does not reach concept".into());
            }
            let node = self.reaches(term, "node");
            let inherited = self.fields_of(term);
            let relation = |key: &str| self.has(key) && self.reaches(key, "relation");
            let mut seen = BTreeSet::new();
            for (key, values) in &entry.keys {
                if values.is_empty() {
                    report(format!("empty {key}"));
                }
                let repeats = matches!(key.as_str(), "with" | "without")
                    || (key == "binding" && values.len() > 1);
                if !seen.insert(key) && !repeats {
                    report(format!("duplicate {key}"));
                }
                if key == "gloss" {
                    if values.len() != 1 {
                        report("gloss holds one quoted text".into());
                    }
                    continue;
                }
                let field = node && inherited.contains(key);
                if !field && !relation(key) {
                    report(format!(
                        "key {key} is neither a relation nor a carried field"
                    ));
                    continue;
                }
                if field && values.len() != 1 {
                    report(format!("field {key} holds exactly one sort"));
                }
                if key == "binding" && !field {
                    if !self.reaches(term, "library-member")
                        || values.len() < 2
                        || !self.member("binding-forms", &format!("bind-{}", values[0]))
                    {
                        report(
                            "binding needs a source form and spelling on a library member".into(),
                        );
                    }
                    for language in values.iter().skip(2) {
                        if !self.member("binding-languages", language) {
                            report(format!("binding language {language} is not defined"));
                        }
                    }
                    continue;
                }
                if matches!(key.as_str(), "carries" | "with" | "without") {
                    continue;
                }
                for value in values {
                    if !self.has(value) {
                        report(format!("value of {key} {value} is not defined"));
                    } else if field && !self.member("field-sorts", value) {
                        report(format!("field {key} holds {value}, which is not a sort"));
                    }
                }
            }
            for field in entry.first("carries") {
                if !node {
                    report("carries fields but is not a node".into());
                } else if entry.values(field).len() != 1 {
                    report(format!("carries {field} without its sort"));
                }
            }
            self.check_relations(entry, &mut report);
        }
        problems
    }

    fn check_relations(&self, entry: &Entry, report: &mut impl FnMut(String)) {
        for (key, values) in &entry.keys {
            if let Some(range) = self
                .get(key)
                .and_then(|relation| relation.first("range").first())
            {
                for value in values {
                    if !self.member(range, value) {
                        report(format!("{key} {value} is outside {range}"));
                    }
                }
            }
        }
        for range in entry.values("range") {
            if range.len() != 1
                || !self.reaches(&range[0], "concept-set")
                || !self.reaches(&entry.id, "relation")
            {
                report("range requires one defined concept set on a relation".into());
            }
        }
        let nodes: Vec<&String> = entry
            .first("means")
            .iter()
            .filter(|term| self.reaches(term, "node"))
            .collect();
        let carried = |field: &str| {
            nodes
                .iter()
                .any(|kind| self.fields_of(kind).iter().any(|f| f == field))
        };
        for values in entry.values("with") {
            match values {
                [shape] if !nodes.is_empty() && self.reaches(shape, "shape") => {}
                [field, condition] if carried(field) => {
                    if !self.has(condition) {
                        report(format!("with condition {condition} is not defined"));
                    } else if !self.reaches(condition, "type")
                        && !self.reaches(condition, "node")
                        && !self.reaches(condition, "shape")
                    {
                        report(format!("with {condition} is not a type, a node or a shape"));
                    }
                }
                _ => report("with names a node shape or a field and one condition".into()),
            }
        }
        for values in entry.values("without") {
            if values.len() != 1 || !carried(&values[0]) {
                report("without names one field of a means node".into());
            }
        }
        if !entry.values("operands").is_empty() && !self.reaches(&entry.id, "operator") {
            report("has operands but is not an operator".into());
        }
    }
}

static LIBRARY_MEMBERS: LazyLock<Vec<&'static Entry>> = LazyLock::new(|| {
    let ontology = ontology();
    ontology
        .terms_under("library-member")
        .into_iter()
        .map(|term| &ontology.entries[term])
        .collect()
});

/// Source spellings of a library operation. Passing no language collects
/// the spellings used by existing readers that share a parsing rule.
pub(crate) fn library_spellings(
    term: &str,
    form: &str,
    language: Option<&str>,
) -> Vec<&'static str> {
    let Some(entry) = ontology().get(term) else {
        return Vec::new();
    };
    entry
        .values("binding")
        .into_iter()
        .filter_map(|row| match row {
            [kind, spelling, languages @ ..]
                if kind == form
                    && language.is_none_or(|id| {
                        languages.is_empty() || languages.iter().any(|language| language == id)
                    }) =>
            {
                Some(spelling.as_str())
            }
            _ => None,
        })
        .collect()
}

pub(crate) fn common_library_member(operation: &str) -> bool {
    library_spellings(&format!("library-{operation}"), "common-call", None).contains(&operation)
}

static LIBRARY_NAMESPACES: LazyLock<BTreeSet<&'static str>> = LazyLock::new(|| {
    LIBRARY_MEMBERS
        .iter()
        .flat_map(|entry| entry.values("binding"))
        .filter_map(|row| match row {
            [form, word, ..]
                if matches!(form.as_str(), "call" | "format" | "wrapper")
                    && is_dotted(word)
                    && !head_of(word).is_empty() =>
            {
                Some(head_of(word))
            }
            _ => None,
        })
        .collect()
});

static MEMBER_TERMS_BY_KIND: LazyLock<BTreeMap<&'static str, Vec<&'static str>>> =
    LazyLock::new(|| {
        let mut kinds: BTreeMap<_, Vec<_>> = BTreeMap::new();
        for entry in LIBRARY_MEMBERS.iter() {
            for kind in entry.first("means") {
                kinds
                    .entry(kind.as_str())
                    .or_default()
                    .push(entry.id.as_str());
            }
        }
        kinds
    });

fn add_member_terms(node: &Node, present: &mut BTreeSet<String>) {
    match node.kind.as_str() {
        "Print" | "PrintError" => {
            let term = match (node.is("PrintError"), node.flag("newline") == Some(true)) {
                (true, true) => "library-print-error-line",
                (true, false) => "library-print-error",
                (false, true) => "library-print-line",
                (false, false) => "library-print",
            };
            present.insert(term.to_owned());
        }
        "CStringOperation" => {
            if let Some(operation) = node.str("operation") {
                present.insert(operation.to_owned());
            }
        }
        "CollectionCall" => {
            if let Some(operation) = node.str("operation") {
                present.insert(format!("library-{operation}"));
            }
        }
        "PropertyAssignment" => {
            if let Some(member) = node.str("library") {
                present.insert(member.to_owned());
            }
        }
        "Question" => {
            if let Some(aspect) = node.str("aspect") {
                let term = format!("library-question-{aspect}");
                if ontology().has(&term) {
                    present.insert(term);
                }
            }
        }
        kind => {
            let kind = if kind == "Binary" {
                node.str("operator").unwrap_or(kind)
            } else {
                kind
            };
            if let Some(terms) = MEMBER_TERMS_BY_KIND.get(kind) {
                present.extend(terms.iter().map(|term| (*term).to_owned()));
            }
        }
    }
}

fn unresolved_member(node: &Node, declared: &BTreeSet<String>) -> Option<String> {
    if node
        .str("library")
        .is_some_and(|library| !library.is_empty())
    {
        return None;
    }
    if let Some(spelling) = node.str("unresolvedMember") {
        return Some(spelling.to_owned());
    }
    let word = node.str(if node.is("Name") { "name" } else { "callee" });
    if matches!(node.kind.as_str(), "Name" | "Call")
        && word.is_some_and(|word| {
            is_dotted(word)
                && (declared.contains(head_of(word)) || LIBRARY_NAMESPACES.contains(head_of(word)))
        })
    {
        return node.str("sourceMember").or(word).map(str::to_owned);
    }
    let (receiver, member) = match node.kind.as_str() {
        "Call" if word.is_some_and(|word| word.starts_with('.')) => {
            (node.nodes("arguments").first().copied()?, word?.to_owned())
        }
        "Method" => (node.node("receiver")?, format!(".{}", node.str("name")?)),
        "PropertyAssignment" => (node.node("object")?, format!(".{}", node.str("property")?)),
        _ => return None,
    };
    let receiver_name = receiver.str("name").unwrap_or_default();
    (receiver
        .str("type")
        .is_some_and(|kind| !matches!(kind, "object" | "any") && !kind.starts_with("source:"))
        || declared.contains(receiver_name)
        || LIBRARY_NAMESPACES.contains(receiver_name))
    .then(|| format!("{receiver_name}{member}"))
}

// --- Terms a program uses ----------------------------------------------

const TYPE_FIELDS: [&str; 3] = ["type", "returnType", "castType"];

/// The fields whose words a program declares as names of values, with the
/// field holding the type of the value.
const DECLARING_FIELDS: [(&str, &str, Option<&str>); 5] = [
    ("Declaration", "name", Some("type")),
    ("Parameter", "name", Some("type")),
    ("CountingLoop", "variable", None),
    ("ForEach", "variable", Some("type")),
    ("Catch", "name", Some("type")),
];

fn is_dotted(word: &str) -> bool {
    word.contains('.') || word.contains("::")
}

fn head_of(word: &str) -> &str {
    word.split(['.', ':']).next().unwrap_or_default()
}

fn references_file_scope<'a>(
    node: &'a Node,
    names: &BTreeSet<&str>,
    locals: &mut BTreeSet<&'a str>,
) -> bool {
    fn value_references_file_scope<'a>(
        value: &'a Value,
        names: &BTreeSet<&str>,
        locals: &mut BTreeSet<&'a str>,
    ) -> bool {
        match value {
            Value::Node(node) => references_file_scope(node, names, locals),
            Value::List(items) => items
                .iter()
                .any(|item| value_references_file_scope(item, names, locals)),
            _ => false,
        }
    }

    let fields = |scope: &mut BTreeSet<&'a str>| {
        node.fields
            .values()
            .any(|value| value_references_file_scope(value, names, scope))
    };
    match node.kind.as_str() {
        "Assignment" | "IndexAssignment" | "Name"
            if node
                .str("name")
                .is_some_and(|name| names.contains(name) && !locals.contains(name)) =>
        {
            true
        }
        "ForEach" => {
            node.node("array")
                .is_some_and(|array| references_file_scope(array, names, locals))
                || node.node("body").is_some_and(|body| {
                    let mut scope = locals.clone();
                    scope.extend(node.str("variable"));
                    references_file_scope(body, names, &mut scope)
                })
        }
        "Block" | "CountingLoop" => {
            let mut scope = locals.clone();
            scope.extend(node.str("variable"));
            fields(&mut scope)
        }
        _ => {
            let found = fields(locals);
            if node.is("Declaration") {
                locals.extend(node.str("name"));
            }
            found
        }
    }
}

fn has_file_scope_references(program: &Node) -> bool {
    let names: BTreeSet<_> = program
        .node("main")
        .into_iter()
        .flat_map(|main| main.nodes("statements"))
        .filter(|item| item.is("Declaration") && item.number("cppFileOrder").is_some())
        .filter_map(|item| item.str("name"))
        .collect();
    !names.is_empty()
        && program.nodes("functions").iter().any(|function| {
            function.node("body").is_some_and(|body| {
                let mut locals = function
                    .nodes("parameters")
                    .into_iter()
                    .filter_map(|parameter| parameter.str("name"))
                    .collect();
                references_file_scope(body, &names, &mut locals)
            })
        })
}

fn is_numeric_array(ty: Option<&str>) -> bool {
    matches!(ty, Some("array" | "array<real>"))
}

fn is_numeric_array_parameter(node: &Node) -> bool {
    is_numeric_array(node.str("type"))
}

fn mutates_array_parameter(function: &Node, p: &Node) -> bool {
    let mut mutated = p.str("passing") == Some("mutable-reference");
    if let Some(body) = function.node("body") {
        walk(body, |item| {
            mutated |= (item.is("IndexAssignment") && item.str("name") == p.str("name"))
                || (item.is("ArrayAppend")
                    && item.node("array").and_then(|a| a.str("name")) == p.str("name"));
        });
    }
    mutated
}

fn has_mutated_array_parameter(function: &Node) -> bool {
    function
        .nodes("parameters")
        .iter()
        .any(|p| is_numeric_array_parameter(p) && mutates_array_parameter(function, p))
}

fn has_numeric_array_parameter_length(function: &Node) -> bool {
    let arrays: BTreeSet<_> = function
        .nodes("parameters")
        .into_iter()
        .filter(|parameter| is_numeric_array_parameter(parameter))
        .filter_map(|parameter| parameter.str("name"))
        .collect();
    let mut found = false;
    if !arrays.is_empty()
        && let Some(body) = function.node("body")
    {
        walk(body, |node| {
            found |= node.is("Length")
                && node
                    .node("array")
                    .and_then(|array| array.str("name"))
                    .is_some_and(|name| arrays.contains(name));
        });
    }
    found
}

fn numeric_slice(ty: &str) -> bool {
    ty.strip_prefix("source:&")
        .map(str::trim_start)
        .map(|s| s.strip_prefix("mut").unwrap_or(s).trim_start())
        .and_then(|s| s.strip_prefix('['))
        .and_then(|s| s.strip_suffix(']'))
        .map(str::trim)
        .is_some_and(|ty| {
            matches!(ty, "f32" | "f64")
                || ty
                    .strip_prefix(['u', 'i'])
                    .is_some_and(|size| matches!(size, "8" | "16" | "32" | "64" | "128" | "size"))
        })
}

fn beyond_scalar(node: &Node, arrays: bool, contracts: Option<&Node>) -> bool {
    if arrays && node.is("ArrayAppend") {
        return false;
    }
    let terms = ontology();
    if !terms.member("scalar-nodes", &node.kind) {
        return true;
    }
    if terms.member("value-statements", &node.kind) {
        return node.node("value").is_none();
    }
    if node.is("Function") {
        let params = contracts
            .and_then(|c| {
                c.nodes("routines")
                    .into_iter()
                    .find(|r| r.str("name") == node.str("name"))
            })
            .map(|r| r.nodes("typeParameters"))
            .unwrap_or_default();
        let generic = |ty: &str| {
            ty.strip_prefix("source:")
                .is_some_and(|name| params.iter().any(|p| p.str("name") == Some(name)))
        };
        let result = node.str("returnType");
        let supported = terms.member("scalar-result-types", result.unwrap_or_default())
            || (arrays && is_numeric_array(result))
            || (contracts.is_some() && result.is_some_and(|ty| numeric_slice(ty) || generic(ty)));
        return !supported
            || node.nodes("parameters").iter().any(|p| {
                let ty = p.str("type").unwrap_or_default();
                if generic(ty) || (arrays && is_numeric_array_parameter(p)) {
                    return false;
                }
                if arrays && (ty == "array<text>" || (contracts.is_some() && numeric_slice(ty))) {
                    return mutates_array_parameter(node, p);
                }
                if ty == "array" {
                    let mut written = false;
                    walk(node, |item| {
                        written |= item.is("IndexAssignment") && item.str("name") == p.str("name")
                    });
                    return written;
                }
                !terms.member("scalar-input-types", ty)
                    && !matches!(
                        ty,
                        "source:&common_library::TcpStream" | "source:&common_library::TcpListener"
                    )
            });
    }
    false
}
fn single_action(block: &Node) -> bool {
    block.is("If")
        || (block.is("Block")
            && matches!(block.nodes("statements").as_slice(), [s] if matches!(s.kind.as_str(), "Print" | "If" | "CountingLoop")))
}

fn beyond_equations(node: &Node) -> bool {
    if node.str("type") == Some("real")
        || node.str("returnType") == Some("real")
        || ontology().member("non-equational-nodes", &node.kind)
    {
        return true;
    }
    match node.kind.as_str() {
        "Number" => node.number("value").is_some_and(|x| x < 0.0),
        "Binary" => {
            let op = node.str("operator").unwrap_or_default();
            let expected = if matches!(op, "and" | "or") {
                "boolean"
            } else {
                "integer"
            };
            !ontology().member("natural-equation-operators", op)
                || (matches!(op, "divide" | "remainder")
                    && !node.node("right").is_some_and(|r| {
                        r.is("Number") && r.number("value").is_some_and(|v| v > 0.0)
                    }))
                || ["left", "right"]
                    .iter()
                    .any(|side| node.node(side).and_then(|n| n.str("type")) != Some(expected))
        }
        "If" => {
            !node.node("then").is_some_and(single_action)
                || !node.node("otherwise").is_some_and(single_action)
        }
        "CountingLoop" => {
            node.node("step").is_some() || !node.node("body").is_some_and(single_action)
        }
        "Function" => node.node("body").is_none_or(|body| {
            let mut statements = body
                .nodes("statements")
                .into_iter()
                .filter(|s| !ontology().member("trivia", &s.kind));
            statements.next().is_none_or(|s| !s.is("Return")) || statements.next().is_some()
        }),
        _ => false,
    }
}
fn contains_node(program: &Node, test: impl Fn(&Node) -> bool) -> bool {
    let mut found = false;
    walk(program, |node| found = found || test(node));
    found
}

fn has_node_shape(shape: &str, node: &Node) -> bool {
    match shape {
        "incompatible-array-append" => !matches!(
            (
                node.node("array").and_then(|a| a.str("type")),
                node.node("value").and_then(|v| v.str("type"))
            ),
            (Some("array" | "array<real>"), Some("integer"))
                | (Some("array<real>"), Some("real"))
                | (Some("array<text>"), Some("text"))
        ),
        "has-mutated-array-parameter" => has_mutated_array_parameter(node),
        "has-numeric-array-parameter-length" => has_numeric_array_parameter_length(node),
        "beyond-array-functions" => {
            let contracts = node.node("rattle");
            contains_node(node, |item| beyond_scalar(item, true, contracts))
        }
        "beyond-scalar-functions" => contains_node(node, |item| beyond_scalar(item, false, None)),
        "nonlocal-branch-effect" => node
            .node("main")
            .is_some_and(|main| contains_node(main, |item| item.is("Return"))),
        "beyond-natural-equations" => contains_node(node, beyond_equations),
        "non-selection-program" => {
            !node.nodes("functions").is_empty()
                || node.node("main").is_some_and(|main| {
                    let mut statements = main
                        .nodes("statements")
                        .into_iter()
                        .filter(|item| !matches!(item.kind.as_str(), "Comment" | "Blank"));
                    !statements.clone().all(is_sql_selection) && !statements.all(is_sql_output)
                })
        }
        "raw-record-references" => {
            let names: BTreeSet<_> = node
                .nodes("definitions")
                .into_iter()
                .filter_map(|definition| definition.str("name"))
                .collect();
            if names.is_empty() {
                return false;
            }
            let mut found = false;
            walk(node, |current| {
                let reference = match current.kind.as_str() {
                    "Name" => current.str("name"),
                    "Call" => current
                        .str("callee")
                        .map(|name| name.strip_prefix("new ").unwrap_or(name)),
                    _ => None,
                };
                found |= reference.is_some_and(|name| names.contains(head_of(name)));
            });
            found
        }
        "non-scalar-row-projection" => node
            .node("projection")
            .filter(|projection| projection.is("ArrayLiteral"))
            .is_some_and(|projection| {
                projection.nodes("elements").iter().any(|value| {
                    value.is("ArrayLiteral")
                        || node.str("variable").is_some_and(|name| value.is_name(name))
                })
            }),
        "scoped-using" => node.nodes("statements").iter().any(|statement| {
            statement.is("Import")
                && statement
                    .str("text")
                    .and_then(|text| text.strip_prefix("using"))
                    .is_some_and(|rest| rest.starts_with(char::is_whitespace))
        }),
        "file-scope-reference" => has_file_scope_references(node),
        _ => false,
    }
}

/// Whether a field holds a value with the given shape.
fn has_shape(shape: &str, held: Option<&Value>, declared: &BTreeSet<String>) -> bool {
    match (shape, held) {
        ("nonempty", Some(Value::List(parts))) => !parts.is_empty(),
        ("deferred", Some(Value::Bool(eager))) => !eager,
        ("enabled", Some(Value::Bool(enabled))) => *enabled,
        ("explicit-step", Some(Value::Node(_))) => true,
        ("invalid-c-entry-signature", Some(Value::List(parts))) => match parts.as_slice() {
            [] => false,
            [Value::Node(count), Value::Node(vector)] => {
                count.str("type") != Some("integer") || vector.str("type") != Some("array<text>")
            }
            _ => true,
        },
        ("duplicate-record-names", Some(Value::List(parts))) => {
            let names: BTreeSet<_> = parts
                .iter()
                .filter_map(|part| part.as_node()?.str("name"))
                .collect();
            names.len() != parts.len()
        }
        ("has-numeric-array-parameter", Some(Value::List(parts))) => parts
            .iter()
            .any(|part| part.as_node().is_some_and(is_numeric_array_parameter)),
        ("short-row-projection", Some(Value::Node(projection))) => {
            projection.is("ArrayLiteral") && projection.nodes("elements").len() < 2
        }
        ("library-binding", Some(Value::Text(word))) => ontology().reaches(word, "library-member"),
        ("contains-nul", Some(Value::Text(word))) => word.contains('\0'),
        ("dotted", Some(Value::Text(word))) => is_dotted(word),
        ("member-of-declared", Some(Value::Text(word))) => {
            is_dotted(word)
                && (declared.contains(head_of(word)) || LIBRARY_NAMESPACES.contains(head_of(word)))
        }
        _ => false,
    }
}

/// A declaration whose type the meta language owns (not kept from the
/// source).
fn meta_typed(node: &Node, field: Option<&str>) -> bool {
    match field {
        None => true,
        Some(field) => node
            .str(field)
            .is_some_and(|held| !held.starts_with("source:")),
    }
}

/// The names a program declares with a meta type, less the range variables
/// of its queries, whose items have no settled type.
fn declared_names(nodes: &[Node]) -> BTreeSet<String> {
    let mut declared = BTreeSet::new();
    let mut ranging = BTreeSet::new();
    for node in nodes {
        if let Some((_, name_field, type_field)) = DECLARING_FIELDS
            .iter()
            .find(|(kind, ..)| *kind == node.kind)
            && let Some(name) = node.str(name_field)
            && meta_typed(node, *type_field)
        {
            declared.insert(name.to_owned());
        }
        if node.kind == "Query"
            && let Some(variable) = node.str("variable")
        {
            ranging.insert(variable.to_owned());
        }
    }
    declared.difference(&ranging).cloned().collect()
}

fn satisfies(node: &Node, refinement: &Refinement, declared: &BTreeSet<String>) -> bool {
    let Some(field) = refinement.field else {
        return has_node_shape(refinement.condition, node);
    };
    let held = node.get(field);
    if refinement.shape {
        return has_shape(refinement.condition, held, declared);
    }
    match held {
        Some(Value::Text(text)) => text == refinement.condition,
        Some(Value::Node(inner)) => {
            inner.kind == refinement.condition || inner.str("type") == Some(refinement.condition)
        }
        _ => false,
    }
}

fn is_empty(value: Option<&Value>) -> bool {
    match value {
        None => true,
        Some(Value::Text(text)) => text.is_empty(),
        _ => false,
    }
}

/// One `with` refinement of a capability on a node or one of its fields.
struct Refinement {
    field: Option<&'static str>,
    condition: &'static str,
    shape: bool,
}

/// A capability as a rule over one node, read from its entry once: the
/// kinds it means, its refinements, the fields it is `without`, and the
/// terms whose presence evidences it. Reading the entries for every node of
/// every program made the support check cost more than the translation.
struct CapabilityRule {
    term: &'static str,
    kinds: &'static [String],
    refinements: Vec<Refinement>,
    exclusions: Vec<&'static str>,
    evidence: Vec<&'static str>,
}

static CAPABILITY_RULES: LazyLock<Vec<CapabilityRule>> = LazyLock::new(|| {
    let ontology = ontology();
    ontology
        .terms_under("capability")
        .into_iter()
        .filter(|term| !ontology.reaches(term, "source-capability"))
        .map(|term| {
            let entry = &ontology.entries[term];
            let means = entry.first("means");
            CapabilityRule {
                term,
                kinds: means,
                refinements: entry
                    .values("with")
                    .into_iter()
                    .map(|values| {
                        let (field, condition) = match values {
                            [field, condition] => (Some(field.as_str()), condition.as_str()),
                            [shape] => (None, shape.as_str()),
                            _ => unreachable!("invalid with refinement for {term}"),
                        };
                        Refinement {
                            field,
                            condition,
                            shape: ontology.reaches(condition, "shape"),
                        }
                    })
                    .collect(),
                exclusions: entry
                    .values("without")
                    .into_iter()
                    .map(|values| values[0].as_str())
                    .collect(),
                evidence: means
                    .iter()
                    .filter(|meant| !ontology.reaches(meant, "node"))
                    .map(String::as_str)
                    .collect(),
            }
        })
        .collect()
});

fn capabilities_of(
    node: &Node,
    present: &BTreeSet<String>,
    declared: &BTreeSet<String>,
) -> Vec<(&'static str, bool)> {
    let mut found = Vec::new();
    for rule in CAPABILITY_RULES.iter() {
        let by_kind = rule.kinds.contains(&node.kind) && matches_refinements(node, rule, declared);
        let by_term = rule.evidence.iter().any(|term| present.contains(*term));
        if by_kind || by_term {
            found.push((rule.term, by_kind));
        }
    }
    found
}

fn matches_refinements(node: &Node, rule: &CapabilityRule, declared: &BTreeSet<String>) -> bool {
    let mut refinements = rule
        .refinements
        .iter()
        .filter(|refinement| {
            refinement
                .field
                .is_none_or(|field| node.get(field).is_some())
        })
        .peekable();
    (rule.refinements.is_empty() || refinements.peek().is_some())
        && refinements.all(|refinement| satisfies(node, refinement, declared))
        && rule
            .exclusions
            .iter()
            .all(|field| is_empty(node.get(field)))
}

/// The terms of the ontology a typed meta program uses: its node kinds, its
/// operators, the types its nodes carry, and the capabilities derived from
/// them. Terms the ontology does not define are returned too.
pub fn terms_of(meta: &Node) -> BTreeSet<String> {
    evidence_of(meta).0
}

type MemberSpellings = BTreeMap<String, BTreeSet<String>>;

fn evidence_of(meta: &Node) -> (BTreeSet<String>, MemberSpellings) {
    fn add_type(kind: &str, present: &mut BTreeSet<String>) {
        if let Some((parameters, result)) = super::callables::function_signature(kind) {
            present.insert("function".into());
            for part in parameters.into_iter().chain([result]) {
                add_type(part, present);
            }
        } else {
            present.insert(kind.into());
        }
    }
    let mut present = BTreeSet::new();
    let mut nodes = Vec::new();
    walk(meta, |node| {
        nodes.push(node.clone());
        present.insert(node.kind.clone());
        add_member_terms(node, &mut present);
        if matches!(node.kind.as_str(), "Binary" | "Unary")
            && let Some(operator) = node.str("operator")
        {
            present.insert(operator.to_owned());
        }
        for field in TYPE_FIELDS {
            if let Some(Value::Text(text)) = node.get(field) {
                add_type(text, &mut present);
            }
        }
    });
    let declared = declared_names(&nodes);
    let mut member_spellings = MemberSpellings::new();
    for node in &nodes {
        if let Some(member) = unresolved_member(node, &declared) {
            member_spellings
                .entry("unknown-member".into())
                .or_default()
                .insert(member);
            present.insert("unknown-member".to_owned());
        }
        for (capability, by_kind) in capabilities_of(node, &present, &declared) {
            if by_kind && let Some(spelling) = node.str("sourceMember") {
                member_spellings
                    .entry(capability.into())
                    .or_default()
                    .insert(spelling.into());
            }
            present.insert(capability.to_owned());
        }
    }
    (present, member_spellings)
}

// --- Declared support ----------------------------------------------------

type Declarations = Vec<(String, Vec<(String, String)>)>;

fn load_support() -> Result<Declarations, String> {
    Ok(entries_of(SUPPORT, "support")?
        .into_iter()
        .map(|entry| {
            let targets = entry
                .keys
                .iter()
                .map(|(key, values)| (key.clone(), values.join(" ")))
                .collect();
            (entry.id, targets)
        })
        .collect())
}

static SUPPORT_TABLE: LazyLock<Result<Declarations, String>> = LazyLock::new(load_support);

/// The support declarations: capability -> target or group -> reason.
pub fn support_declarations() -> &'static Declarations {
    match &*SUPPORT_TABLE {
        Ok(table) => table,
        Err(error) => panic!("data/ontology/support.lino: {error}"),
    }
}

/// The groups of targets a support declaration may name instead of one
/// target: the group `all` holds every target; the translator supplies the
/// others (`machine`, `grammar`) with their members.
pub type Groups<'a> = &'a [(&'a str, &'a [&'a str])];

fn in_group(group: &str, target: &str, groups: Groups) -> bool {
    group == "all"
        || groups.iter().any(|(name, members)| {
            *name == group
                && (members.contains(&target)
                    || (group.starts_with("writer-")
                        && target
                            .split_once('@')
                            .is_some_and(|(base, _)| members.contains(&base))))
        })
}

pub fn is_support_group(name: &str, groups: Groups) -> bool {
    name == "all" || groups.iter().any(|(group, _)| *group == name)
}

/// The ways of a translation a declaration may name besides a target or a
/// group: the common library route replaces every print with library calls.
pub const SUPPORT_WAYS: &[&str] = &["common-library"];

/// The declarations that apply to a translation: those of the target and of
/// the groups holding it, unless the target writes back what was read from
/// it (`read_back`), and those of the ways the translation takes.
#[derive(Clone, Copy, Debug, Default)]
pub struct Route<'a> {
    pub read_back: bool,
    pub ways: &'a [&'a str],
}

/// The declarations of the common library route: a print becomes library
/// calls, so the route is refused what the library cannot write, even by
/// the language the program was read from.
pub const COMMON_LIBRARY_ROUTE: Route<'static> = Route {
    read_back: true,
    ways: &["common-library"],
};

impl Route<'_> {
    fn applies(&self, key: &str, target: &str, groups: Groups) -> bool {
        self.ways.contains(&key)
            || (self.ways.is_empty() && key.starts_with("writer-") && in_group(key, target, groups))
            || (!self.read_back && (key == target || in_group(key, target, groups)))
    }
}

/// The reason a declaration declines a capability for a translation, or
/// `None`. The target's own declaration wins over a group's.
pub fn unsupported_reason(
    capability: &str,
    target: &str,
    groups: Groups,
    route: Route,
) -> Option<&'static str> {
    let (_, targets) = support_declarations()
        .iter()
        .find(|(name, _)| name == capability)?;
    if !route.read_back
        && let Some((_, reason)) = targets.iter().find(|(name, _)| name == target)
    {
        return Some(reason);
    }
    targets
        .iter()
        .find(|(key, _)| route.applies(key, target, groups))
        .map(|(_, reason)| reason.as_str())
}

/// The capabilities a program needs that a translation does not support,
/// each with its reason, by name (a `BTreeSet` orders them), so both
/// engines refuse with the same first one.
pub fn unsupported_concepts(
    meta: &Node,
    target: &str,
    groups: Groups,
    route: Route,
) -> Vec<(String, String)> {
    let (present, member_spellings) = evidence_of(meta);
    // The native writer can preserve std:: calls without a source hint.
    // Keep rejecting explicit binding failures and mixed receivers.
    let native_namespace = target == "cpp"
        && member_spellings.get("unknown-member").is_some_and(|words| {
            !words.is_empty() && words.iter().all(|word| word.starts_with("std::"))
        })
        && !contains_node(meta, |n| n.str("unresolvedMember").is_some());
    let scalar_selection =
        present.contains("query") && super::scalar_selections::plan(meta, target).is_some();
    let agda_io =
        target == "agda" && route.ways.is_empty() && super::agda_equations::plan(meta).is_some();
    let sqlite_script =
        target == "sql" && route.ways.is_empty() && present.contains("non-query-program");
    let reduction = matches!(target, "bash" | "sql")
        && route.ways.is_empty()
        && (super::real_reductions::plan(meta).is_some()
            || (target == "bash" && super::real_reductions::bash_arithmetic(meta)));
    let sqlite_stream = sqlite_script
        && [
            "standard-input",
            "file-io",
            "file-append",
            "file-lines",
            "filesystem",
            "process-arguments",
            "text-indexing",
            "text-substring",
            "text-comparison",
            "text-length",
            "text-utf16-length",
        ]
        .iter()
        .any(|term| present.contains(*term))
        && super::sqlite_stream::plan(meta).is_some();
    let recursive = if sqlite_script {
        super::sqlite_recursions::plan(meta)
    } else {
        None
    };
    let regex_sql = sqlite_script && super::sqlite_regex::plan(meta).is_some();
    let sqlite_actions = sqlite_script && super::sqlite_actions::plan(meta).is_some();
    let sqlite_files = sqlite_script && super::sqlite_files::plan(meta).is_some();
    let sqlite_draw_loop = sqlite_script
        && (super::sqlite_draw_loop::plan(meta).is_some()
            || super::sqlite_lookup::plan(meta).is_some());
    let sqlite_recurrence = sqlite_script
        && (super::sqlite_recurrence::plans(meta).is_some()
            || super::sqlite_recurrence::plan_counted_output(meta).is_some()
            || super::sqlite_recurrence::plan_periodic_output(meta).is_some()
            || super::sqlite_recurrence::plan_projection(meta).is_some()
            || super::sqlite_indexed_array::plan(meta).is_some()
            || super::sqlite_list::plan(meta).is_some()
            || super::text_repetition::plan(meta).is_some()
            || super::sqlite_flow::plan(meta).is_some());
    present
        .into_iter()
        .filter_map(|term| {
            if (agda_io && super::agda_equations::supports(&term))
                || (scalar_selection
                    && matches!(
                        term.as_str(),
                        "query"
                            | "deferred-query"
                            | "non-scalar-program"
                            | "non-scalar-or-array-program"
                    ))
                || (matches!(term.as_str(), "query" | "deferred-query")
                    && super::map_selections::map_selections(meta, target))
                || (native_namespace && term == "unknown-member")
                || (target == "python"
                    && term == "statement-closure"
                    && super::callables::only_conditional_closures(meta))
                || (term == "function-value"
                    && ((matches!(target, "c" | "objc")
                        && super::callables::only_conditional_values(meta))
                        || (matches!(
                            target,
                            "c" | "objc" | "ada" | "pascal" | "zig" | "bash" | "gml" | "fortran"
                        ) && super::callables::only_function_arguments(
                            meta,
                            matches!(target, "objc" | "fortran" | "bash" | "gml"),
                        ))))
                || (reduction
                    && matches!(
                        (target, term.as_str()),
                        ("bash", "real-number") | ("sql", "non-query-program")
                    ))
                || (regex_sql && term == "non-query-program")
                || (sqlite_recurrence
                    && matches!(term.as_str(), "non-query-program" | "absolute-value"))
                || (sqlite_stream
                    && matches!(
                        term.as_str(),
                        "non-query-program"
                            | "random-below"
                            | "standard-input"
                            | "filesystem"
                            | "process-arguments"
                            | "file-io"
                            | "file-append"
                            | "file-lines"
                            | "text-comparison"
                            | "text-indexing"
                            | "text-substring"
                            | "text-length"
                            | "text-utf16-length"
                    ))
                || recursive
                    .as_ref()
                    .is_some_and(|script| script.capabilities.contains(&term))
                || (sqlite_actions
                    && matches!(
                        term.as_str(),
                        "non-query-program"
                            | "common-collections"
                            | "file-io"
                            | "file-lines"
                            | "text-character-iteration"
                            | "absolute-value"
                            | "text-comparison"
                            | "text-substring"
                            | "text-length"
                            | "text-utf16-length"
                    ))
                || (sqlite_files && matches!(term.as_str(), "non-query-program" | "file-bytes"))
                || (sqlite_draw_loop
                    && matches!(term.as_str(), "non-query-program" | "random-below"))
            {
                return None;
            }
            if term == "object-methods"
                && target.split('@').next() == Some("csharp")
                && meta.nodes("definitions").into_iter().any(|class| {
                    class.is("ClassDefinition")
                        && class
                            .nodes("fields")
                            .into_iter()
                            .chain(class.nodes("methods"))
                            .any(|member| member.str("name") == class.str("name"))
                })
            {
                return Some((
                    term,
                    "C# fields and methods cannot share the name of their enclosing class"
                        .to_owned(),
                ));
            }
            let reason = unsupported_reason(&term, target, groups, route)?;
            let reason = if let Some(spellings) = member_spellings.get(&term) {
                let members = spellings
                    .iter()
                    .map(|member| serde_json::to_string(member).expect("a string is valid JSON"))
                    .collect::<Vec<_>>()
                    .join(", ");
                format!("{reason}: {members}")
            } else {
                reason.to_owned()
            };
            Some((term, reason))
        })
        .collect()
}

/// Refuse a program a translation cannot write faithfully.
pub fn require_concept_support(
    meta: &Node,
    target: &str,
    groups: Groups,
    route: Route,
) -> Result<(), super::GrammarError> {
    match unsupported_concepts(meta, target, groups, route).first() {
        Some((concept, reason)) => Err(super::GrammarError::new(format!(
            "{target} does not support {concept}: {reason}"
        ))),
        None => Ok(()),
    }
}

pub fn validate_support(targets: &[&str], groups: Groups) -> Vec<String> {
    let ontology = ontology();
    let mut problems = Vec::new();
    for (capability, entries) in support_declarations() {
        if !ontology.has(capability) || !ontology.reaches(capability, "capability") {
            problems.push(format!("{capability} is not a capability of the ontology"));
        }
        for (target, reason) in entries {
            if !is_support_group(target, groups)
                && !SUPPORT_WAYS.contains(&target.as_str())
                && !targets.contains(&target.as_str())
            {
                problems.push(format!(
                    "{capability}: {target} is not a target, a group or a way"
                ));
            }
            if reason.is_empty() {
                problems.push(format!("{capability}: {target} needs a reason"));
            }
        }
    }
    problems
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_term_is_formally_defined() {
        assert_eq!(ontology().validate(), Vec::<String>::new());
    }

    #[test]
    fn a_member_of_a_declared_value_is_an_unknown_member() {
        let member =
            Node::new("Print").with("value", Node::new("Name").with("name", "values.length"));
        let declared = Node::new("Declaration")
            .with("name", "values")
            .with("type", "array<integer>");
        let program = Node::new("Program").with("main", vec![declared, member.clone()]);
        assert!(terms_of(&program).contains("unknown-member"));
        assert!(unsupported_reason("unknown-member", "python", &[], Route::default()).is_some());
        // A member of an undeclared value (a library call) is kept as written.
        let library = Node::new("Program").with("main", vec![member]);
        assert!(!terms_of(&library).contains("unknown-member"));
    }
}

#[cfg(test)]
mod validation_tests {
    #[test]
    fn source_bindings_require_a_registered_language() {
        let mut ontology = super::load().unwrap();
        let entry = ontology.entries.get_mut("library-array-length").unwrap();
        entry.keys.push((
            "binding".into(),
            ["call", "len", "pythno", "integer"]
                .map(String::from)
                .to_vec(),
        ));
        let problems = ontology.validate();
        for id in ["pythno", "integer"] {
            assert!(problems.contains(&format!(
                "library-array-length: binding language {id} is not defined"
            )));
        }
    }
}
