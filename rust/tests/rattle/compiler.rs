//! Round trips for constructs in the pinned Rattle compiler.
use super::stable;

#[test]
fn emits_generic_calls_on_qualified_trait_methods() {
    stable(
        r##"pub fn read<T, U>() { <T as Right>::with::<U>(); }"##,
        &["<T as Right>::with::<U>()"],
    );
}

#[test]
fn emits_const_arguments_after_qualified_array_methods() {
    stable(
        r##"pub fn size() -> usize { <[u8; 3] as Measure>::width::<7>() }"##,
        &["<[u8; 3] as Measure>::width::<7>()"],
    );
}
