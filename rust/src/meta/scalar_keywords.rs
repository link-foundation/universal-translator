//! Pinned lexer keywords shared by identifier spelling and projection validation.
pub(crate) const SCALAR_KEYWORDS: &[(&str, &str)] = &[
    (
        "agda",
        include_str!("../../../data/grammars/scalar/agda.keywords"),
    ),
    (
        "blood",
        include_str!("../../../data/grammars/scalar/blood.keywords"),
    ),
    (
        "crystal",
        include_str!("../../../data/grammars/scalar/crystal.keywords"),
    ),
    (
        "elixir",
        include_str!("../../../data/grammars/scalar/elixir.keywords"),
    ),
    (
        "kova",
        include_str!("../../../data/grammars/scalar/kova.keywords"),
    ),
    (
        "rattle",
        include_str!("../../../data/grammars/scalar/rattle.keywords"),
    ),
];

pub(crate) fn is_reserved(name: &str, language: &str) -> bool {
    SCALAR_KEYWORDS.iter().any(|(id, words)| {
        *id == language
            && words
                .split_whitespace()
                .any(|word| word.eq_ignore_ascii_case(name))
    })
}
