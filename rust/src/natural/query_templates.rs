//! Standards compose their existing loop, condition and return vocabulary.
use super::catalog::Language;
use crate::meta::queries::KEYS;

pub(super) fn derive(language: &mut Language) {
    let first = |key: &str| {
        language
            .templates
            .get(key)
            .and_then(|v| v.first())
            .cloned()
            .unwrap_or_default()
    };
    let loop_phrase = first("for-each");
    let instruction = first("evaluate");
    let condition = first("if");
    let result = first("return-value");
    for key in KEYS {
        if language.templates.get(key).is_some() {
            continue;
        }
        let phrase = if loop_phrase.is_empty() {
            let operation = if key.contains("deferred") {
                "deferred-query"
            } else {
                "query"
            };
            let expression = super::schema::technical(
                (&language.quotes.0, &language.quotes.1),
                operation,
                &["source", "variable", "condition", "projection"],
            );
            if key.starts_with("question-") {
                instruction.replace("{expression}", &expression)
            } else {
                expression
            }
        } else {
            let phrase = super::schema::derive(
                "query-loop",
                &[
                    ("for-each", loop_phrase.clone()),
                    ("if", condition.clone()),
                    ("return-value", result.clone()),
                ],
            );
            if key.contains("deferred") {
                super::schema::derive(
                    "deferred",
                    &[
                        ("quote-open", language.quotes.0.clone()),
                        ("quote-close", language.quotes.1.clone()),
                        ("query-body", phrase),
                    ],
                )
            } else {
                phrase
            }
        };
        language.templates.insert(key, vec![phrase]);
    }
}
