//! A source reading can lose information that a translation cannot recover.
//! The imprecision field describes the loss. For prose, ambiguous means
//! several readings and untranslated means no known reading. Alternatives
//! counts those readings and probability gives the weight of the chosen one.
//! For numbers typed as integers, truncated marks a fractional or nonfinite
//! value and rounded marks an integer outside the safe range of binary64.
//! Exact integers represented as decimal text need neither mark.
//! Emitters ignore these annotations. A later pass keeps an existing text tag.

use super::tree::{MAX_SAFE_INTEGER, Node, rewrite};

/// What a number typed as an integer loses, if anything.
fn number_imprecision(node: &Node) -> Option<&'static str> {
    if node.str("type") != Some("integer") {
        return None;
    }
    let value = node.number("value")?;
    if !value.is_finite() || value.fract() != 0.0 {
        return Some("truncated");
    }
    (value.abs() > MAX_SAFE_INTEGER).then_some("rounded")
}

/// Record numeric losses throughout a program.
pub fn mark_imprecision(meta: Node) -> Node {
    rewrite(meta, |current| {
        if !current.is("Number") || current.str("imprecision").is_some() {
            return current;
        }
        match number_imprecision(&current) {
            Some(imprecision) => current.with("imprecision", imprecision),
            None => current,
        }
    })
}
