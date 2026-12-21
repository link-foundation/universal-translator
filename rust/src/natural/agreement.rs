//! Template-slot cases preserve the neutral identity of names and constants.
use super::catalog::Language;
use super::tokens::{Kind, LITERAL_NAME_PREFIX, Token};
use super::vocabulary::grammar_of;

fn base(language: &Language) -> &str {
    language.base.as_deref().unwrap_or(&language.id)
}

/// The case governed by the longest declared phrase that ends right before
/// the slot named `slot` in a compiled template; a slot follows no phrase at
/// the start of a template or after another slot.
pub(super) fn slot_case(language: &Language, template: &[Token], slot: &str) -> Option<String> {
    let index = template
        .iter()
        .position(|token| token.kind == Kind::Slot && token.value == slot)?;
    let words: Vec<String> = template[..index]
        .iter()
        .rev()
        .take_while(|token| token.kind == Kind::Word)
        .map(|token| token.value.to_lowercase())
        .collect::<Vec<_>>()
        .into_iter()
        .rev()
        .collect();
    let governs = grammar_of(base(language)).governs;
    (0..words.len()).find_map(|from| {
        let phrase = words[from..].join(" ");
        governs
            .iter()
            .find(|(governing, _)| *governing == phrase)
            .map(|(_, case)| case.clone())
    })
}

fn inflect(word: &str, language: &Language, case: &str) -> String {
    let grammar = grammar_of(base(language));
    let table = |tables: Vec<(String, Vec<(String, String)>)>| {
        tables
            .into_iter()
            .find(|(name, _)| name == case)
            .map(|(_, pairs)| pairs)
            .unwrap_or_default()
    };
    let forms = table(grammar.case_forms);
    let mut endings = table(grammar.case_endings);
    if let Some((_, form)) = forms.iter().find(|(lemma, _)| lemma == word) {
        return form.clone();
    }
    endings.sort_by_key(|(ending, _)| std::cmp::Reverse(ending.chars().count()));
    for (from, to) in endings {
        if let Some(stem) = word.strip_suffix(&from) {
            return format!("{stem}{to}");
        }
    }
    word.to_owned()
}

pub(super) fn agree(tokens: &[Token], language: &Language, case: Option<String>) -> Vec<Token> {
    let case = case.unwrap_or_else(|| "nominative".to_owned());
    tokens
        .iter()
        .map(|token| {
            let mut result = token.clone();
            if token.reference && token.grammatical_case.is_none() {
                // A name joined from several words keeps its spelling: without
                // the part of speech of each word, inflecting every part would
                // garble verbs such as the first part of "является-простое".
                if !token.value.contains(&language.name_joiner)
                    && !token.value.starts_with(LITERAL_NAME_PREFIX)
                {
                    result.value = inflect(&token.value, language, &case);
                }
                result.folded = result.value.to_lowercase();
                result.grammatical_case = Some(case.clone());
            }
            result
        })
        .collect()
}

pub(super) fn normalize(tokens: &[Token], language: &Language, case: &str) -> Vec<Token> {
    let candidates = [&language.true_word, &language.false_word]
        .into_iter()
        .chain(language.lexicon.entries.iter().map(|(_, value)| value))
        .collect::<Vec<_>>();
    tokens
        .iter()
        .map(|token| {
            if token.kind != Kind::Word
                || token.value.contains(&language.name_joiner)
                || token.value.starts_with(LITERAL_NAME_PREFIX)
            {
                return token.clone();
            }
            let folded = token.value.to_lowercase();
            let value = candidates
                .iter()
                .find(|candidate| {
                    candidate.as_str() != folded && inflect(candidate, language, case) == folded
                })
                .map_or(folded, |candidate| (*candidate).clone());
            Token::word(value)
        })
        .collect()
}
