/// An introspection question has an aspect and an ordinary subject expression.
pub(crate) use super::questions::ASPECTS as QUESTION_ASPECTS;

pub(crate) fn question_key(aspect: &str) -> String {
    format!("question-{aspect}")
}

pub(crate) fn answer_key(aspect: &str) -> String {
    format!("answer-{aspect}")
}
