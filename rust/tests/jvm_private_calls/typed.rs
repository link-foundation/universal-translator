use super::{Instruction, altered_bytes, read_jvm_class};

// Assembled Jasmin output for the corresponding Rosetta Code page IDs.
const TEXT: &[u8] = include_bytes!("../fixtures/jvm/423.class");
const ARRAY: &[u8] = include_bytes!("../fixtures/jvm/10805.class");
const REAL: &[u8] = include_bytes!("../fixtures/jvm/2257.class");

#[test]
fn checks_double_arrays_and_keeps_the_two_word_operands_distinct_from_longs() {
    let program = read_jvm_class(REAL).unwrap();
    assert!(
        program
            .functions
            .iter()
            .any(|f| f.code.contains(&Instruction::LoadRealElement))
    );
    assert!(program.main.code.contains(&Instruction::NewRealArray));
    assert!(program.main.code.contains(&Instruction::StoreRealElement));
    for (pattern, offset, byte, message) in [
        (&[0x88, 0x31][..], 1, 0x2f, "typed operand stack mismatch"),
        (&[0x59, 0x18, 2, 0xb8], 1, 0x16, "wrong typed local slot"),
        (&[0xbc, 7, 0x59], 1, 11, "typed operand stack mismatch"),
    ] {
        let invalid = altered_bytes(REAL, pattern, offset, byte);
        let error = read_jvm_class(&invalid).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_text_helpers_with_unicode_literals_and_loop_branches() {
    let program = read_jvm_class(TEXT).unwrap();
    assert_eq!(program.functions.len(), 1);
    let helper = &program.functions[0];
    assert_eq!(helper.name, "var0");
    assert_eq!(helper.parameter_count, 1);
    assert_eq!(helper.return_type, "text");
    assert_eq!(helper.slot_names, ["var1", "var2", "var3"]);
    assert_eq!(&helper.slot_types[..2], ["text", "text"]);
    assert!(
        helper
            .code
            .iter()
            .any(|op| matches!(op, Instruction::CompareJump(..)))
    );
    assert!(program.main.code.windows(2).any(|pair| matches!(
        pair, [Instruction::TextValue(text), Instruction::Call(name, 1)]
            if text == "🍏 and 🍊" && name == "var0"
    )));
}

#[test]
fn lifts_array_initialization_without_exposing_the_allocator() {
    let program = read_jvm_class(ARRAY).unwrap();
    assert!(program.functions.is_empty());
    assert_eq!(program.main.slot_types, ["array<text>"]);
    let code = program.main.code;
    assert!(code.contains(&Instruction::NewArray));
    assert!(code.contains(&Instruction::ArrayLength));
    assert_eq!(
        code.iter()
            .filter(|op| matches!(op, Instruction::StoreElement))
            .count(),
        2
    );
}

#[test]
fn validates_the_type_marker_and_packed_slot_table() {
    for (original, offset, byte, expected) in [
        (
            &[0x12, 28, 0x57][..],
            2,
            0x59,
            "expected discarded type marker",
        ),
        (b"array<text>", 0, b'x', "invalid slot layout or type hint"),
        (&[0, 0, 0, 55, 0, 33], 3, 54, "partial typed local scope"),
        (&[0x3a, 1, 0x19, 1], 3, 2, "wrong typed local slot"),
        (
            &[0, 128, 0, 2, 0, 0, 0, 55],
            1,
            3,
            "typed stack limit exceeded",
        ),
        // Loading the length as the fill value is stack-correct but changes semantics.
        (
            &[0x59, 0x16, 2, 0xb8],
            2,
            0,
            "invalid typed array allocator",
        ),
    ] {
        let input = altered_bytes(ARRAY, original, offset, byte);
        let error = read_jvm_class(&input).unwrap_err().to_string();
        assert!(error.contains(expected), "{error}");
    }
}

#[test]
fn verifies_branch_boundaries_stack_effects_and_returns() {
    for (original, offset, byte, expected) in [
        (
            &[0x94, 0x9c, 0, 28][..],
            3,
            29,
            "jump outside instruction boundaries",
        ),
        (
            &[0x94, 0x9c, 0, 28],
            3,
            30,
            "nonempty operand stack at typed branch target",
        ),
        (
            &[0x94, 0x9c, 0, 28],
            0,
            0x61,
            "typed operand stack mismatch",
        ),
        (&[0x16, 2, 0xad], 2, 0xb0, "incorrect typed return"),
        (&[0xb8, 0, 34], 0, 0xb6, "wrong invocation kind"),
    ] {
        let input = altered_bytes(TEXT, original, offset, byte);
        let error = read_jvm_class(&input).unwrap_err().to_string();
        assert!(error.contains(expected), "{error}");
    }
}
