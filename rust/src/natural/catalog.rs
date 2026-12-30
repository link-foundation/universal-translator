//! Controlled natural languages, described as data in data/natural/*.lino.
//!
//! Each file describes one controlled version of a natural language (or one
//! profile of it, such as Attempto Controlled English): the sentence for
//! every meta statement, the phrase for every operator, and a lexicon that
//! translates the words of program names. The writer and the reader both
//! use these tables, so a sentence the writer produces is exactly a sentence
//! the reader accepts. The JavaScript twin is js/src/natural/catalog.js.

use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::LazyLock;

use super::tokens::{Spelling, Token, fold, tokenize};
use crate::meta::links::{self, Link};
pub(crate) use crate::meta::links::{label_of, values_of};
use crate::meta::question_keys::{QUESTION_ASPECTS, answer_key, question_key};

// Natural profiles use anonymous reference-headed relations for fields.
pub(crate) fn parse_root(source: &str) -> Result<Link, String> {
    let root = links::parse_root(source)?;
    Ok(links::read_relations(vec![root]).remove(0))
}

/// The embedded data/natural/*.lino files, in file name order.
pub const SOURCES: &[(&str, &str)] = &[
    (
        "arabic.lino",
        include_str!("../../../data/natural/arabic.lino"),
    ),
    (
        "bengali.lino",
        include_str!("../../../data/natural/bengali.lino"),
    ),
    (
        "chinese.lino",
        include_str!("../../../data/natural/chinese.lino"),
    ),
    (
        "dutch-gellish.lino",
        include_str!("../../../data/natural/dutch-gellish.lino"),
    ),
    (
        "dutch.lino",
        include_str!("../../../data/natural/dutch.lino"),
    ),
    (
        "english-ace.lino",
        include_str!("../../../data/natural/english-ace.lino"),
    ),
    (
        "english-asd-ste100.lino",
        include_str!("../../../data/natural/english-asd-ste100.lino"),
    ),
    (
        "english-basic-english.lino",
        include_str!("../../../data/natural/english-basic-english.lino"),
    ),
    (
        "english-british.lino",
        include_str!("../../../data/natural/english-british.lino"),
    ),
    (
        "english-e-prime.lino",
        include_str!("../../../data/natural/english-e-prime.lino"),
    ),
    (
        "english-gellish.lino",
        include_str!("../../../data/natural/english-gellish.lino"),
    ),
    (
        "english-globish.lino",
        include_str!("../../../data/natural/english-globish.lino"),
    ),
    (
        "english-plain-language.lino",
        include_str!("../../../data/natural/english-plain-language.lino"),
    ),
    (
        "english-sbvr.lino",
        include_str!("../../../data/natural/english-sbvr.lino"),
    ),
    (
        "english-special-english.lino",
        include_str!("../../../data/natural/english-special-english.lino"),
    ),
    (
        "english.lino",
        include_str!("../../../data/natural/english.lino"),
    ),
    (
        "french.lino",
        include_str!("../../../data/natural/french.lino"),
    ),
    (
        "german.lino",
        include_str!("../../../data/natural/german.lino"),
    ),
    (
        "gujarati.lino",
        include_str!("../../../data/natural/gujarati.lino"),
    ),
    (
        "hausa.lino",
        include_str!("../../../data/natural/hausa.lino"),
    ),
    (
        "hebrew.lino",
        include_str!("../../../data/natural/hebrew.lino"),
    ),
    (
        "hindi.lino",
        include_str!("../../../data/natural/hindi.lino"),
    ),
    (
        "indonesian.lino",
        include_str!("../../../data/natural/indonesian.lino"),
    ),
    (
        "italian.lino",
        include_str!("../../../data/natural/italian.lino"),
    ),
    (
        "japanese.lino",
        include_str!("../../../data/natural/japanese.lino"),
    ),
    (
        "korean.lino",
        include_str!("../../../data/natural/korean.lino"),
    ),
    (
        "marathi.lino",
        include_str!("../../../data/natural/marathi.lino"),
    ),
    (
        "minimal-arabic.lino",
        include_str!("../../../data/natural/minimal-arabic.lino"),
    ),
    (
        "minimal-bengali.lino",
        include_str!("../../../data/natural/minimal-bengali.lino"),
    ),
    (
        "minimal-chinese.lino",
        include_str!("../../../data/natural/minimal-chinese.lino"),
    ),
    (
        "minimal-dutch.lino",
        include_str!("../../../data/natural/minimal-dutch.lino"),
    ),
    (
        "minimal-english.lino",
        include_str!("../../../data/natural/minimal-english.lino"),
    ),
    (
        "minimal-french.lino",
        include_str!("../../../data/natural/minimal-french.lino"),
    ),
    (
        "minimal-german.lino",
        include_str!("../../../data/natural/minimal-german.lino"),
    ),
    (
        "minimal-gujarati.lino",
        include_str!("../../../data/natural/minimal-gujarati.lino"),
    ),
    (
        "minimal-hausa.lino",
        include_str!("../../../data/natural/minimal-hausa.lino"),
    ),
    (
        "minimal-hebrew.lino",
        include_str!("../../../data/natural/minimal-hebrew.lino"),
    ),
    (
        "minimal-hindi.lino",
        include_str!("../../../data/natural/minimal-hindi.lino"),
    ),
    (
        "minimal-indonesian.lino",
        include_str!("../../../data/natural/minimal-indonesian.lino"),
    ),
    (
        "minimal-italian.lino",
        include_str!("../../../data/natural/minimal-italian.lino"),
    ),
    (
        "minimal-japanese.lino",
        include_str!("../../../data/natural/minimal-japanese.lino"),
    ),
    (
        "minimal-korean.lino",
        include_str!("../../../data/natural/minimal-korean.lino"),
    ),
    (
        "minimal-marathi.lino",
        include_str!("../../../data/natural/minimal-marathi.lino"),
    ),
    (
        "minimal-persian.lino",
        include_str!("../../../data/natural/minimal-persian.lino"),
    ),
    (
        "minimal-polish.lino",
        include_str!("../../../data/natural/minimal-polish.lino"),
    ),
    (
        "minimal-portuguese.lino",
        include_str!("../../../data/natural/minimal-portuguese.lino"),
    ),
    (
        "minimal-punjabi.lino",
        include_str!("../../../data/natural/minimal-punjabi.lino"),
    ),
    (
        "minimal-russian.lino",
        include_str!("../../../data/natural/minimal-russian.lino"),
    ),
    (
        "minimal-spanish.lino",
        include_str!("../../../data/natural/minimal-spanish.lino"),
    ),
    (
        "minimal-swahili.lino",
        include_str!("../../../data/natural/minimal-swahili.lino"),
    ),
    (
        "minimal-tagalog.lino",
        include_str!("../../../data/natural/minimal-tagalog.lino"),
    ),
    (
        "minimal-tamil.lino",
        include_str!("../../../data/natural/minimal-tamil.lino"),
    ),
    (
        "minimal-telugu.lino",
        include_str!("../../../data/natural/minimal-telugu.lino"),
    ),
    (
        "minimal-thai.lino",
        include_str!("../../../data/natural/minimal-thai.lino"),
    ),
    (
        "minimal-turkish.lino",
        include_str!("../../../data/natural/minimal-turkish.lino"),
    ),
    (
        "minimal-ukrainian.lino",
        include_str!("../../../data/natural/minimal-ukrainian.lino"),
    ),
    (
        "minimal-urdu.lino",
        include_str!("../../../data/natural/minimal-urdu.lino"),
    ),
    (
        "minimal-vietnamese.lino",
        include_str!("../../../data/natural/minimal-vietnamese.lino"),
    ),
    (
        "persian.lino",
        include_str!("../../../data/natural/persian.lino"),
    ),
    (
        "polish.lino",
        include_str!("../../../data/natural/polish.lino"),
    ),
    (
        "portuguese.lino",
        include_str!("../../../data/natural/portuguese.lino"),
    ),
    (
        "punjabi.lino",
        include_str!("../../../data/natural/punjabi.lino"),
    ),
    (
        "russian.lino",
        include_str!("../../../data/natural/russian.lino"),
    ),
    (
        "semantic-primes.lino",
        include_str!("../../../data/natural/semantic-primes.lino"),
    ),
    (
        "spanish.lino",
        include_str!("../../../data/natural/spanish.lino"),
    ),
    (
        "swahili.lino",
        include_str!("../../../data/natural/swahili.lino"),
    ),
    (
        "tagalog.lino",
        include_str!("../../../data/natural/tagalog.lino"),
    ),
    (
        "tamil.lino",
        include_str!("../../../data/natural/tamil.lino"),
    ),
    (
        "telugu.lino",
        include_str!("../../../data/natural/telugu.lino"),
    ),
    ("thai.lino", include_str!("../../../data/natural/thai.lino")),
    (
        "turkish.lino",
        include_str!("../../../data/natural/turkish.lino"),
    ),
    (
        "ukrainian.lino",
        include_str!("../../../data/natural/ukrainian.lino"),
    ),
    ("urdu.lino", include_str!("../../../data/natural/urdu.lino")),
    (
        "vietnamese.lino",
        include_str!("../../../data/natural/vietnamese.lino"),
    ),
    (
        "vocabulary.lino",
        include_str!("../../../data/natural/vocabulary.lino"),
    ),
    (
        "grammar.lino",
        include_str!("../../../data/natural/grammar.lino"),
    ),
];

/// The file of the semantic primes, which describes no language.
pub const PRIMES_FILE: &str = "semantic-primes.lino";

/// The file of the everyday vocabulary of free translation.
pub const VOCABULARY_FILE: &str = "vocabulary.lino";

/// The file of the grammar of free translation.
pub const GRAMMAR_FILE: &str = "grammar.lino";

/// Every statement and expression form a language must describe.
pub const TEMPLATE_KEYS: [&str; 38] = [
    "function",
    "function-without-parameters",
    "declare",
    "assign",
    "print-line",
    "print",
    "return-value",
    "return",
    "evaluate",
    "nothing",
    "if",
    "else-if",
    "else",
    "while",
    "for",
    "call",
    "call-without-arguments",
    "array",
    "new-array",
    "element",
    "length",
    "set-element",
    "join",
    "or",
    "and",
    "not",
    "negate",
    "equal",
    "not-equal",
    "less",
    "less-or-equal",
    "greater",
    "greater-or-equal",
    "add",
    "subtract",
    "multiply",
    "divide",
    "remainder",
];

/// Templates a language may leave out: a loop over an array is then written
/// as the counting loop it lowers to, and increase and decrease (everyday
/// wordings of an assignment that adds to or subtracts from the variable)
/// are written as the assignment.
pub const OPTIONAL_TEMPLATE_KEYS: [&str; 23] = [
    "power",
    "real-divide",
    "note",
    "answer-query",
    "question-query",
    "answer-deferred-query",
    "question-deferred-query",
    "for-each",
    "increase",
    "decrease",
    "break-loop",
    "continue-loop",
    "print-error",
    "print-error-line",
    "documentation",
    "answer-type",
    "question-type",
    "answer-documentation",
    "question-documentation",
    "answer-source",
    "question-source",
    "answer-details",
    "question-details",
];

/// Everyday wordings a profile with its own rules does not inherit: a
/// controlled standard keeps to its vocabulary, and the assignment still
/// says what they say.
const EVERYDAY_TEMPLATE_KEYS: [&str; 2] = ["increase", "decrease"];

const SCALAR_FIELDS: [&str; 16] = [
    "id",
    "label",
    "native-label",
    "extends",
    "profile",
    "family",
    "sentence-end",
    "block-end",
    "list-separator",
    "list-and",
    "name-joiner",
    "true",
    "false",
    "note",
    "speakers",
    "source",
];

/// Entries in the order a description lists them; a later entry with the
/// same key replaces an earlier one in place, as JavaScript objects do.
#[derive(Clone, Debug, Default)]
pub struct Ordered<T> {
    pub entries: Vec<(String, T)>,
}

impl<T: Clone> Ordered<T> {
    pub fn get(&self, key: &str) -> Option<&T> {
        self.entries
            .iter()
            .find(|(name, _)| name == key)
            .map(|(_, value)| value)
    }

    pub fn insert(&mut self, key: &str, value: T) {
        match self.entries.iter_mut().find(|(name, _)| name == key) {
            Some(entry) => entry.1 = value,
            None => self.entries.push((key.to_owned(), value)),
        }
    }

    fn merged(&self, other: &Ordered<T>) -> Ordered<T> {
        let mut result = self.clone();
        for (key, value) in &other.entries {
            result.insert(key, value.clone());
        }
        result
    }
}

#[derive(Clone, Debug, Default)]
struct Description {
    scalars: BTreeMap<String, String>,
    quotes: Option<Vec<String>>,
    template_fields: Vec<Link>,
    templates: Ordered<Vec<String>>,
    grammar_bindings: super::grammar::Bindings,
    definition_bindings: super::definitions::Bindings,
    definition_roots: HashMap<String, String>,
    words: Ordered<String>,
    rules: Ordered<Vec<String>>,
    base: Option<String>,
}

/// A compiled controlled natural language.
#[derive(Clone, Debug)]
pub struct Language {
    pub id: String,
    pub label: String,
    /// The language a profile extends, through every level.
    pub base: Option<String>,
    pub profile: Option<String>,
    pub sentence_end: String,
    pub block_end: String,
    pub list_separator: String,
    pub list_and: Option<String>,
    pub name_joiner: String,
    pub true_word: String,
    pub false_word: String,
    pub note: String,
    pub quotes: (String, String),
    /// Preserve counting-loop output when only a technical reading is available.
    pub(crate) explicit_for_each: bool,
    pub templates: Ordered<Vec<String>>,
    pub compiled: HashMap<String, Vec<Vec<Token>>>,
    pub(crate) recursive_definitions: Vec<(String, super::definitions::Grammar)>,
    pub rules: Ordered<Vec<String>>,
    /// Neutral word -> the language's word, in listing order.
    pub lexicon: Ordered<String>,
    pub reverse_lexicon: HashMap<String, String>,
    /// Words that appear literally in templates.
    pub reserved: HashSet<String>,
}

impl Language {
    pub fn spelling(&self) -> Spelling<'_> {
        Spelling {
            quotes: (&self.quotes.0, &self.quotes.1),
            list_separator: &self.list_separator,
            name_joiner: &self.name_joiner,
        }
    }

    /// The tokens of a sentence in this language.
    pub fn tokenize(&self, text: &str) -> Result<Vec<Token>, String> {
        tokenize(text, &self.spelling(), false)
    }

    /// The compiled variants of a template (empty when it has none).
    pub fn variants(&self, key: &str) -> &[Vec<Token>] {
        self.compiled
            .get(key)
            .map(Vec::as_slice)
            .unwrap_or_default()
    }

    /// A rule's values (empty when the language does not state it).
    pub fn rule(&self, name: &str) -> &[String] {
        self.rules.get(name).map(Vec::as_slice).unwrap_or_default()
    }
}

pub(crate) fn plain(values: &[Link]) -> Vec<String> {
    values
        .iter()
        .map(|value| label_of(value).to_owned())
        .collect()
}

fn read_description(source: &str) -> Result<Description, String> {
    let root = parse_root(source)?;
    if label_of(&root) != "natural" {
        return Err("A natural language description starts with \"natural:\"".into());
    }
    let mut description = Description::default();
    for field in values_of(&root) {
        let id = label_of(field);
        let values = values_of(field);
        if id == "note"
            && values
                .first()
                .is_some_and(|value| !values_of(value).is_empty())
        {
            let production = Link::Link {
                id: Some("productions".into()),
                values: vec![field.clone()],
            };
            let compiled = super::definitions::compile(&[production], &Default::default())?;
            description.scalars.insert(
                "note".into(),
                compiled.projections.get("note").expect("note projection")[0].clone(),
            );
        } else if SCALAR_FIELDS.contains(&id) {
            description
                .scalars
                .insert(id.to_owned(), plain(values).join(" "));
        } else if id == "quotes" {
            description.quotes = Some(plain(values));
        } else if matches!(id, "templates" | "grammar" | "definitions") {
            description.template_fields.push(field.clone());
        } else if id == "words" {
            for entry in values {
                description
                    .words
                    .insert(label_of(entry), plain(values_of(entry)).join(" "));
            }
        } else if id == "rules" {
            for entry in values {
                description
                    .rules
                    .insert(label_of(entry), plain(values_of(entry)));
            }
        } else {
            return Err(format!("Unknown natural language field \"{id}\""));
        }
    }
    Ok(description)
}

fn resolve_template_fields(
    fields: &[Link],
    bindings: &mut super::grammar::Bindings,
    definition_bindings: &mut super::definitions::Bindings,
    definition_roots: &mut HashMap<String, String>,
) -> Result<Ordered<Vec<String>>, String> {
    let mut templates = Ordered::default();
    for field in fields {
        let values = values_of(field);
        if label_of(field) == "templates" {
            for entry in values {
                templates.insert(label_of(entry), plain(values_of(entry)));
                definition_roots.remove(label_of(entry));
            }
        } else if label_of(field) == "definitions" {
            let definitions = super::definitions::compile(values, definition_bindings)?;
            for (key, variants) in &definitions.projections.entries {
                super::grammar::define(bindings, key, variants.clone());
            }
            for (key, root) in definitions.roots {
                templates.insert(
                    &key,
                    definitions
                        .projections
                        .get(&key)
                        .cloned()
                        .unwrap_or_default(),
                );
                definition_roots.insert(key, root);
            }
            *definition_bindings = definitions.bindings;
        } else {
            for (key, variants) in super::grammar::productions(values, bindings)?.entries {
                templates.insert(&key, variants);
                definition_roots.remove(&key);
            }
        }
    }
    Ok(templates)
}

/// A profile inherits everything it does not state from the language it
/// extends; its own rules replace the inherited rules.
fn resolve(
    descriptions: &BTreeMap<String, Description>,
    id: &str,
    seen: &mut HashSet<String>,
) -> Result<Description, String> {
    let description = descriptions
        .get(id)
        .ok_or_else(|| format!("No natural language \"{id}\""))?;
    if !seen.insert(id.to_owned()) {
        return Err(format!("Natural language \"{id}\" extends itself"));
    }
    let mut base = description
        .scalars
        .get("extends")
        .map(|extends| resolve(descriptions, extends, seen))
        .transpose()?;
    let mut grammar_bindings = base.as_mut().map_or_else(Default::default, |base| {
        std::mem::take(&mut base.grammar_bindings)
    });
    let mut definition_bindings = base
        .as_ref()
        .map(|base| base.definition_bindings.clone())
        .unwrap_or_default();
    let mut definition_roots = base
        .as_ref()
        .map(|base| base.definition_roots.clone())
        .unwrap_or_default();
    let templates = resolve_template_fields(
        &description.template_fields,
        &mut grammar_bindings,
        &mut definition_bindings,
        &mut definition_roots,
    )?;
    let mut resolved = Description {
        scalars: description.scalars.clone(),
        quotes: description.quotes.clone(),
        templates,
        grammar_bindings,
        definition_bindings,
        definition_roots,
        words: description.words.clone(),
        rules: description.rules.clone(),
        ..Default::default()
    };
    if let Some(base) = base {
        resolved.templates = inherited_templates(&base, &resolved);
        resolved.base = base.base.or_else(|| base.scalars.get("id").cloned());
        resolved.words = base.words.merged(&resolved.words);
        resolved.quotes = resolved.quotes.or(base.quotes);
        let mut scalars = base.scalars;
        scalars.extend(resolved.scalars);
        resolved.scalars = scalars;
    }
    Ok(resolved)
}

fn inherited_templates(base: &Description, description: &Description) -> Ordered<Vec<String>> {
    let mut templates = base.templates.clone();
    if !description.rules.entries.is_empty() {
        templates
            .entries
            .retain(|(key, _)| !EVERYDAY_TEMPLATE_KEYS.contains(&key.as_str()));
    }
    reflection_templates(base, description, &mut templates);
    templates.merged(&description.templates)
}

// Quoted operation names are technical data. Restricted standards reuse their
// own instruction syntax instead of inheriting words outside their vocabulary.
fn reflection_templates(
    base: &Description,
    description: &Description,
    templates: &mut Ordered<Vec<String>>,
) {
    let constrained = ["vocabulary", "primes", "forbidden-words", "sentence-starts"]
        .iter()
        .any(|key| {
            description
                .rules
                .get(key)
                .is_some_and(|words| !words.is_empty())
        });
    if !constrained {
        return;
    }
    templates
        .entries
        .retain(|(key, _)| !crate::meta::queries::KEYS.contains(&key.as_str()));
    let quotes = description.quotes.as_ref().or(base.quotes.as_ref());
    let open = quotes
        .and_then(|pair| pair.first())
        .map_or("\"", String::as_str);
    let close = quotes
        .and_then(|pair| pair.get(1))
        .map_or("\"", String::as_str);
    let instruction = description
        .templates
        .get("evaluate")
        .or_else(|| templates.get("evaluate"))
        .and_then(|variants| variants.first())
        .cloned()
        .unwrap_or_default();
    let operation = |name: &str, slot: &str| super::schema::technical((open, close), name, &[slot]);
    for aspect in QUESTION_ASPECTS {
        let answer = operation(aspect, "subject");
        templates.insert(&answer_key(aspect), vec![answer.clone()]);
        templates.insert(
            &question_key(aspect),
            vec![instruction.replace("{expression}", &answer)],
        );
    }
    templates.insert(
        "documentation",
        vec![instruction.replace("{expression}", &operation("__doc__", "value"))],
    );
}

fn contextual_template(key: &str) -> bool {
    matches!(
        key,
        "documentation"
            | "for-stepped"
            | "break-loop"
            | "continue-loop"
            | "print-error"
            | "print-error-line"
    ) || key.starts_with("question-")
        || key.starts_with("answer-")
}

/// Use the profile's evaluation sentence when it has no dedicated wording.
fn derive_evaluation_templates(language: &mut Language) {
    for (key, name, captures) in super::schema::evaluations() {
        if language.templates.get(key).is_some() {
            continue;
        }
        let operation =
            super::schema::technical((&language.quotes.0, &language.quotes.1), name, &captures);
        let variants = language
            .templates
            .get("evaluate")
            .into_iter()
            .flatten()
            .map(|sentence| sentence.replace("{expression}", &operation))
            .collect();
        language.templates.insert(key, variants);
    }
}

/// Templates become token lists once, with slot tokens for the holes.
fn compile(description: Description) -> Result<Language, String> {
    let scalar = |key: &str| description.scalars.get(key).cloned();
    let id = scalar("id").unwrap_or_default();
    let missing: Vec<&str> = TEMPLATE_KEYS
        .iter()
        .copied()
        .filter(|key| description.templates.get(key).is_none())
        .collect();
    if !missing.is_empty() {
        return Err(format!("{id} has no {} template", missing.join(", ")));
    }
    let quotes = description
        .quotes
        .clone()
        .unwrap_or_else(|| vec!["\"".into(), "\"".into()]);
    let mut language = Language {
        label: scalar("label").unwrap_or_default(),
        base: description.base.clone(),
        profile: scalar("profile"),
        sentence_end: scalar("sentence-end").unwrap_or_else(|| ".".into()),
        block_end: scalar("block-end").unwrap_or_else(|| ":".into()),
        list_separator: scalar("list-separator").unwrap_or_else(|| ",".into()),
        list_and: scalar("list-and"),
        name_joiner: scalar("name-joiner").unwrap_or_else(|| "-".into()),
        true_word: scalar("true").unwrap_or_default(),
        false_word: scalar("false").unwrap_or_default(),
        note: scalar("note").unwrap_or_default(),
        quotes: (
            quotes.first().cloned().unwrap_or_default(),
            quotes.get(1).cloned().unwrap_or_default(),
        ),
        explicit_for_each: description
            .templates
            .get("for-each")
            .is_some_and(|v| !v.is_empty()),
        templates: description.templates.clone(),
        compiled: HashMap::new(),
        recursive_definitions: Vec::new(),
        rules: description.rules.clone(),
        lexicon: description.words.clone(),
        reverse_lexicon: HashMap::new(),
        reserved: HashSet::new(),
        id,
    };
    super::query_templates::derive(&mut language);
    super::collection_templates::derive(&mut language);
    derive_evaluation_templates(&mut language);
    for (key, derivation) in [
        ("power", "infix-power"),
        ("real-divide", "infix-real-divide"),
    ] {
        if language.templates.get(key).is_none() {
            language
                .templates
                .insert(key, vec![super::schema::derive(derivation, &[])]);
        }
    }
    if language.templates.get("for-stepped").is_none() {
        // Keep the profile's loop wording and use the shared quoted operation
        // for the counting range, including its exclusive bound and stride.
        let range = super::schema::technical(
            (&language.quotes.0, &language.quotes.1),
            "range",
            &["start", "end", "step"],
        );
        let variants = language
            .templates
            .get("for")
            .into_iter()
            .flatten()
            .filter_map(|text| {
                let (prefix, bounds) = text.split_once("{start}")?;
                let (middle, suffix) = bounds.split_once("{last}")?;
                (!middle.contains(['{', '}'])).then(|| format!("{prefix}{range}{suffix}"))
            })
            .collect();
        language.templates.insert("for-stepped", variants);
    }
    for (key, texts) in &language.templates.entries {
        let variants = texts
            .iter()
            .map(|text| tokenize(text, &language.spelling(), true))
            .collect::<Result<Vec<_>, _>>()?;
        language.compiled.insert(key.clone(), variants);
    }
    language.recursive_definitions = super::definitions::recursive_grammars(
        &description.definition_bindings,
        &description.definition_roots,
        &language,
    )?;
    // Reflection phrases use contextual words so existing names stay stable.
    let mut reserved: HashSet<String> = language
        .compiled
        .iter()
        .filter(|(key, _)| !contextual_template(key))
        .flat_map(|(_, variants)| variants)
        .flatten()
        .filter(|token| token.kind == super::tokens::Kind::Word)
        .map(|token| fold(&token.folded))
        .collect();
    for (key, grammar) in &language.recursive_definitions {
        if !contextual_template(key) {
            reserved.extend(
                grammar
                    .literal_tokens()
                    .iter()
                    .filter(|token| token.kind == super::tokens::Kind::Word)
                    .map(|token| fold(&token.folded)),
            );
        }
    }
    for word in [
        Some(&language.true_word),
        Some(&language.false_word),
        language.list_and.as_ref(),
    ]
    .into_iter()
    .flatten()
    .filter(|word| !word.is_empty())
    {
        reserved.insert(fold(word));
    }
    language.reserved = reserved;
    language.reverse_lexicon = language
        .lexicon
        .entries
        .iter()
        .map(|(neutral, word)| (fold(word), neutral.clone()))
        .collect();
    Ok(language)
}

struct Catalog {
    ids: Vec<String>,
    languages: HashMap<String, Language>,
}

fn load() -> Result<Catalog, String> {
    let mut descriptions = BTreeMap::new();
    let mut ids = Vec::new();
    let mut sources: Vec<&(&str, &str)> = SOURCES.iter().collect();
    sources.sort_by_key(|(file, _)| *file);
    for (file, source) in sources {
        if [PRIMES_FILE, VOCABULARY_FILE, GRAMMAR_FILE].contains(file) {
            continue;
        }
        let description = read_description(source).map_err(|error| format!("{file}: {error}"))?;
        let id = description.scalars.get("id").cloned().unwrap_or_default();
        if format!("{id}.lino") != *file {
            return Err(format!("{file} describes \"{id}\""));
        }
        ids.push(id.clone());
        descriptions.insert(id, description);
    }
    let mut languages = HashMap::new();
    for id in &ids {
        let resolved = resolve(&descriptions, id, &mut HashSet::new())?;
        languages.insert(id.clone(), compile(resolved)?);
    }
    Ok(Catalog { ids, languages })
}

static CATALOG: LazyLock<Result<Catalog, String>> = LazyLock::new(load);

fn catalog() -> Result<&'static Catalog, String> {
    CATALOG.as_ref().map_err(Clone::clone)
}

/// The compiled description of a controlled natural language.
pub fn natural_language(id: &str) -> Result<&'static Language, String> {
    catalog()?
        .languages
        .get(id)
        .ok_or_else(|| format!("No controlled natural language \"{id}\""))
}

/// Whether `id` names a controlled natural language (or profile).
pub fn is_natural_language(id: &str) -> bool {
    catalog().is_ok_and(|catalog| catalog.languages.contains_key(id))
}

/// Ids of every controlled natural language and profile, in file order.
pub fn natural_language_ids() -> Vec<&'static str> {
    catalog()
        .map(|catalog| catalog.ids.iter().map(String::as_str).collect())
        .unwrap_or_default()
}

/// Compile a link-defined profile against the shipped language catalog.
/// The returned language is independent; no global registration is needed.
pub fn compile_natural_language(source: &str) -> Result<Language, String> {
    let mut descriptions = BTreeMap::new();
    for (_, text) in SOURCES {
        if !text.trim_start().starts_with("natural:") {
            continue;
        }
        let description = read_description(text)?;
        descriptions.insert(description.scalars["id"].clone(), description);
    }
    let description = read_description(source)?;
    let id = description.scalars.get("id").cloned().unwrap_or_default();
    if descriptions.contains_key(&id) {
        return Err(format!("{id} is a built-in natural language"));
    }
    descriptions.insert(id.clone(), description);
    compile(resolve(&descriptions, &id, &mut HashSet::new())?)
}

/// A language that also reads the given template variants (key -> list of
/// templates). The written form of every key stays the language's own.
pub fn with_templates(id: &str, templates: &[(String, Vec<String>)]) -> Result<Language, String> {
    let mut language = natural_language(id)?.clone();
    for (key, variants) in templates {
        if !super::schema::has_production(key) {
            return Err(format!("No template \"{key}\" in natural languages"));
        }
        let mut merged = language.templates.get(key).cloned().unwrap_or_default();
        for text in variants {
            if !merged.contains(text) {
                merged.push(text.clone());
            }
        }
        let compiled = merged
            .iter()
            .map(|text| tokenize(text, &language.spelling(), true))
            .collect::<Result<Vec<_>, _>>()?;
        for token in compiled.iter().flatten() {
            if token.kind == super::tokens::Kind::Word && !contextual_template(key) {
                language.reserved.insert(fold(&token.folded));
            }
        }
        language.compiled.insert(key.clone(), compiled);
        language.templates.insert(key, merged);
    }
    Ok(language)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profiles_reference_ancestor_rules_and_shadow_terms_locally() {
        let definitions = [
            (
                "base",
                "  grammar:\n    terms:\n      voice: 'Announce {value}'\n      aloud: aloud\n    productions:\n      print-line: '@voice @aloud'",
            ),
            (
                "middle",
                "  extends: base\n  grammar:\n    terms:\n      voice: 'Report {value}'\n    productions:\n      print: '@voice @aloud'",
            ),
            (
                "child",
                "  extends: middle\n  grammar:\n    productions:\n      return-value: '@print-line again'",
            ),
        ];
        let descriptions = definitions
            .into_iter()
            .map(|(id, body)| {
                let source = format!("natural:\n  id: {id}\n{body}\n");
                (id.to_owned(), read_description(&source).unwrap())
            })
            .collect();
        let resolved = resolve(&descriptions, "child", &mut HashSet::new()).unwrap();
        for (key, expected) in [
            ("print", "Report {value} aloud"),
            ("print-line", "Announce {value} aloud"),
            ("return-value", "Announce {value} aloud again"),
        ] {
            assert_eq!(resolved.templates.get(key).unwrap(), &[expected]);
        }
    }
}
