#[path = "support/machine_examples.rs"]
mod machine_examples;
use machine_examples::{golden, source, tasks};

use universal_translator::formal::lowering::{Instruction, LoweredProgram};
use universal_translator::formal::machine_reader::{read_cil, read_jvm, read_nasm};
use universal_translator::formal::machine_reader_assembly::{read_arm64, read_gas};
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;
use universal_translator::formal::machine_reader_llvm::read_llvm;
use universal_translator::formal::machine_reader_wasm::read_wat;
use universal_translator::formal::machine_reader_wasm_binary::read_wasm_binary;
use universal_translator::translator::{
    Translator, languages, machine_target_ids, meaning_difference,
};
use universal_translator::{
    GrammarError, Mode, Options, check_binary_equivalence, check_equivalence, translate_fragment,
};

/// A reader of one machine dialect.
type Reader = fn(&str) -> Result<LoweredProgram, GrammarError>;

/// The dialects added after NASM, CIL and JVM bytecode.
const DIALECTS: [&str; 4] = ["gas", "arm64", "llvm", "wat"];
const WASM_FIXTURE: &[u8] = include_bytes!("../../examples/programs/binary/wasm-stack.wasm");
const WASM_INTEGER_WIDTHS: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-integer-widths.wasm");
const WASM_STRUCTURED_CONTROL: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-structured-control.wasm");
const WASM_I32_ADD: &[u8] = include_bytes!("../../examples/programs/binary/wasm-i32-add.wasm");
const WASM_I32_ARITHMETIC: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-i32-arithmetic.wasm");
const WASM_I32_COMPARISONS: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-i32-comparisons.wasm");
const WASM_I32_MEMORY: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-i32-memory.wasm");
const WASM_NUMERIC_SIGNATURES: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-numeric-signatures.wasm");
const WASM_GLOBALS: &[u8] = include_bytes!("../../examples/programs/binary/wasm-globals.wasm");
const WASM_MEMORY_COPY: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-memory-copy.wasm");

#[test]
fn anchors_trailing_conditional_labels_inside_managed_methods() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/272.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for (target, ending) in [
        ("cil", ":\n        ldnull\n        throw"),
        ("jvm", ":\n    aconst_null\n    athrow"),
    ] {
        let code = translate(source, "javascript", target);
        assert!(code.contains(ending), "{code}");
        assert_eq!(
            translate(&code, target, "javascript"),
            translate(source, "javascript", "javascript")
        );
    }
}

#[test]
fn requires_matching_aarch64_page_and_offset_symbols_for_printed_text() {
    let arm = Translator::new()
        .translate(
            "console.log('first'); console.log('second');",
            "javascript",
            "arm64",
            Mode::default(),
        )
        .unwrap();
    assert!(read_arm64(&arm).is_ok());
    let mismatched = arm.replace(":lo12:text_0", ":lo12:text_1");
    assert_ne!(mismatched, arm);
    let error = read_arm64(&mismatched).unwrap_err();
    assert!(error.to_string().contains("same text symbol"), "{error}");
}

#[test]
fn preserves_stack_arguments_and_surrounding_operands() {
    let append: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/7796.json")).unwrap();
    let nested = r#"function combine(a, b, c, d, e, f, g, h, i, j) {
  return a + b + c + d + e + f + g * 10 + h * 100 + i * 1000 + j * 10000;
}
console.log(3 + combine(1, 2, 3, 4, 5, 6, 7, 8, 9, combine(1, 2, 3, 4, 5, 6, 7, 8, 9, 0)));"#;
    let translator = Translator::new();
    for target in ["nasm", "gas", "arm64"] {
        for source in [append["source"].as_str().unwrap(), nested] {
            let report = check_equivalence(
                &translator,
                (source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(report.equivalent, "{target}: {:?}", report.differences);
        }
    }
}

#[test]
fn loads_llvm_local_stack_addr_separately_from_numbered_spills() {
    let source = "let stack = 2; stack = stack + 3; console.log(stack);";
    let report = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "llvm"),
        Options::default(),
    )
    .unwrap();
    assert!(report.translation.contains("ptr %stack.addr"));
    assert!(report.equivalent, "{:?}", report.differences);
}

#[test]
fn keeps_a_loop_counter_copied_into_a_mutable_local() {
    let source = r#"for (let index = 1; index < 4; index++) {
  let rest = index;
  rest--;
  console.log(rest);
}"#;
    let translator = Translator::new();
    for target in machine_target_ids() {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{target}: {:?}", report.differences);
    }
}

#[test]
fn round_trips_signed_literal_ranges_with_a_separate_iteration_variable() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/machine-stepped-range.py");
    for target in machine_target_ids() {
        let report = check_equivalence(
            &translator,
            (source, "python"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{target}: {:?}", report.differences);
        for invalid in [
            source.replace("7, -1, -2", "7, -1, 0"),
            source.replace("7, -1, -2", "7, machineRangeCursor2, -2"),
            format!("{source}\nprint(term)\n"),
        ] {
            let error = translator
                .translate(&invalid, "python", target, Mode::default())
                .unwrap_err();
            assert!(error.to_string().contains("stepped ranges"), "{error}");
        }
    }
}

#[test]
fn requires_store_on_every_path_reaching_jasmin_local_load() {
    let source = ".class public Search
.super java/lang/Object
.method public static main([Ljava/lang/String;)V
.limit locals 3
.limit stack 4
lconst_1
lconst_0
lcmp
ifeq skip
lconst_1
lstore 1
skip:
lload 1
pop2
return
.end method";
    let error = read_jvm(source).unwrap_err();
    assert!(error.to_string().contains("uninitialized local"));
    let initialized = source.replacen("lconst_1", "lconst_0\nlstore 1\nlconst_1", 1);
    read_jvm(&initialized).unwrap();
    read_jvm(&source.replace("skip:", "skip:\nreturn")).unwrap();
    read_jvm(&source.replace("skip:", "skip:\ngoto skip")).unwrap();
}

#[test]
fn keeps_a_discarded_host_effect_inside_its_branch() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-99/GuardedDirectory.j");
    let expected = r#"import { makeDirectory } from './common-library.mjs';
if (1 > 0) { makeDirectory("folder"); }"#;
    assert_eq!(
        translator
            .translate(source, "jvm", "javascript", Mode::default())
            .unwrap(),
        translator
            .translate(expected, "javascript", "javascript", Mode::default())
            .unwrap()
    );
}

#[test]
fn lifts_a_machine_conditional_whose_first_arm_returns_directly() {
    let translator = Translator::new();
    let jasmin = include_str!("../../experiments/issue-57-session/JasminReturnGuard.j");
    let expected = "function clamp(value, maximum) { if (value > maximum) { return maximum; } return value; }\n\nconsole.log(clamp(47, 11));";
    assert_eq!(
        translator
            .translate(jasmin, "jvm", "javascript", Mode::default())
            .unwrap(),
        translator
            .translate(expected, "javascript", "javascript", Mode::default())
            .unwrap()
    );
    let assigned = jasmin.replace("    lreturn\nwithin_limit:", "    lstore 0\nwithin_limit:");
    assert_eq!(
        translator
            .translate(&assigned, "jvm", "javascript", Mode::default())
            .unwrap(),
        translator
            .translate(
                &expected.replace("return maximum;", "value = maximum;"),
                "javascript",
                "javascript",
                Mode::default()
            )
            .unwrap()
    );
    let falls_through = jasmin.replace("    lreturn\nwithin_limit:", "    pop2\nwithin_limit:");
    let error = translator
        .translate(&falls_through, "jvm", "javascript", Mode::default())
        .unwrap_err();
    assert!(error.to_string().contains("has no jump to its end"));
}

#[test]
fn preserves_a_stacked_value_across_a_store_to_one_of_its_operands() {
    let gas = include_str!("../../experiments/issue-57-session/gas-stacked-value.s");
    let expected = r#"
function step(value, machineSavedValue1) {
  const machineSavedValue2 = value + machineSavedValue1;
  value = 100;
  return machineSavedValue2;
}

console.log(step(40, 2));"#;
    assert_eq!(
        translate(gas, "gas", "javascript"),
        translate(expected, "javascript", "javascript")
    );
    let translator = Translator::new();
    let report = check_equivalence(
        &translator,
        (gas, "gas"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
}

#[test]
fn round_trips_machine_file_byte_arrays() {
    let source = r#"import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const contents = readFileBytes("input.bin");
contents[0] = 255;
writeFileBytes("output.bin", contents);
"#;
    let translator = Translator::new();
    for target in ["nasm", "gas", "arm64", "llvm", "cil", "jvm"] {
        let written = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap_or_else(|e| panic!("{target}: {e}"));
        assert!(written.contains("read_file_bytes") && written.contains("write_file_bytes"));
        assert_eq!(
            translator
                .translate(&written, target, "javascript", Mode::default())
                .unwrap(),
            translator
                .translate(source, "javascript", "javascript", Mode::default())
                .unwrap(),
            "{target}"
        );
    }
    for (target, correct, malformed) in [
        (
            "llvm",
            "declare ptr @ut_host_read_file_bytes",
            "declare i64 @ut_host_read_file_bytes",
        ),
        (
            "llvm",
            "call i64 @ut_host_write_file_bytes(i64",
            "call i64 @ut_host_write_file_bytes(ptr",
        ),
        (
            "llvm",
            "call ptr @ut_host_read_file_bytes",
            "call i64 @ut_host_read_file_bytes",
        ),
        ("jvm", "read_file_bytes(J)[J", "read_file_bytes(J)J"),
        (
            "cil",
            "write_file_bytes(int64, int64[])",
            "write_file_bytes(int64, int64)",
        ),
    ] {
        let written = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(written.contains(correct));
        assert!(
            translator
                .translate(
                    &written.replace(correct, malformed),
                    target,
                    "javascript",
                    Mode::default()
                )
                .is_err()
        );
    }
    let wat = translator
        .translate(source, "javascript", "wat", Mode::default())
        .unwrap();
    assert!(wat.contains(r#"(export "allocate_array" (func $new_array))"#));
    assert!(wat.contains(r#""read_file_bytes_into_array""#));
    assert!(wat.contains(r#""write_file_bytes_from_array""#));
    assert_eq!(
        translator
            .translate(&wat, "wat", "javascript", Mode::default())
            .unwrap(),
        translator
            .translate(source, "javascript", "javascript", Mode::default())
            .unwrap()
    );
    let independent = include_str!("../../examples/rosetta/file-input-output/copy.wat");
    let code = read_wat(independent).unwrap().main.code;
    for name in ["read_file_bytes", "write_file_bytes"] {
        assert!(code.iter().any(
            |instruction| matches!(instruction, Instruction::HostIo(op) if op.name() == name)
        ));
    }
    let malformed = wat.replacen("(param i64) (result i64)", "(param i32) (result i64)", 1);
    let error = read_wat(&malformed).unwrap_err();
    assert!(error.to_string().contains("unknown instruction"), "{error}");
}

#[test]
fn decodes_managed_line_escapes_once() {
    let literal = r#"A\nB\tC\rD\\nE\"F"#;
    let cil = include_str!("../../examples/rosetta/hello-world/Greeting.il")
        .replace("Hello world!", literal);
    let jvm = include_str!("../../examples/rosetta/hello-world/Greeting.j")
        .replace("Hello world!", literal);
    for program in [read_cil(&cil).unwrap(), read_jvm(&jvm).unwrap()] {
        assert_eq!(
            program.main.code,
            [
                Instruction::PrintText("A\nB\tC\rD\\nE\"F".to_owned()),
                Instruction::PrintNewline,
                Instruction::ReturnNothing,
            ]
        );
    }
}

#[test]
fn lifts_cil_string_write_line_and_its_newline() {
    let hello = include_str!("../../examples/rosetta/hello-world/Greeting.il");
    let empty = include_str!("../../examples/rosetta/empty/Empty.il");
    assert_eq!(
        read_cil(empty).unwrap().main.code,
        [Instruction::ReturnNothing]
    );
    let unicode = hello.replace(
        "\"Hello world!\"",
        "bytearray (63 00 61 00 66 00 e9 00 20 00 3c d8 0d df)",
    );
    assert_eq!(
        read_cil(&unicode).unwrap().main.code,
        [
            Instruction::PrintText("café 🌍".to_owned()),
            Instruction::PrintNewline,
            Instruction::ReturnNothing,
        ]
    );
    let error = read_cil(&hello.replace("WriteLine(string)", "WriteLine(object)")).unwrap_err();
    assert!(error.to_string().contains("unknown instruction"));
    assert_eq!(
        Translator::new()
            .translate(hello, "cil", "javascript", Mode::default())
            .unwrap(),
        "console.log(\"Hello world!\");\n"
    );
}

#[test]
fn lifts_jasmin_string_println_and_wide_string_constants() {
    let hello = include_str!("../../examples/rosetta/hello-world/Greeting.j");
    let empty = include_str!("../../examples/rosetta/empty/Empty.j");
    let unicode = include_str!("../../experiments/issue-57-session/JasminUnicode.j");
    assert_eq!(
        read_jvm(empty).unwrap().main.code,
        [Instruction::ReturnNothing]
    );
    assert_eq!(
        Translator::new()
            .translate(hello, "jvm", "javascript", Mode::default())
            .unwrap(),
        "console.log(\"Hello world!\");\n"
    );
    assert_eq!(
        read_jvm(unicode).unwrap().main.code,
        [
            Instruction::PrintText("café 🌍".to_owned()),
            Instruction::PrintNewline,
            Instruction::ReturnNothing,
        ]
    );
    assert_eq!(
        read_jvm(&unicode.replace("/println(", "/print("))
            .unwrap()
            .main
            .code,
        [
            Instruction::PrintText("café 🌍".to_owned()),
            Instruction::ReturnNothing,
        ]
    );
    let error = read_jvm(&hello.replace(".end method", ""))
        .unwrap_err()
        .to_string();
    assert!(error.contains("no .end method for the function"), "{error}");
}

#[test]
fn lifts_direct_jasmin_local_loads_for_integer_print_and_println() {
    let source = include_str!("../../examples/rosetta/loops-for-step/Progressions.j");
    for (method, newline) in [("print", false), ("println", true)] {
        let instructions = read_jvm(&source.replace("/println(J)", &format!("/{method}(J)")))
            .unwrap()
            .main
            .code;
        let output = instructions
            .iter()
            .position(|instruction| *instruction == Instruction::PrintInteger)
            .unwrap();
        assert_eq!(instructions[output - 1], Instruction::Load(0));
        assert_eq!(
            instructions[output + 1] == Instruction::PrintNewline,
            newline
        );
    }
}

#[test]
fn lifts_static_webassembly_text_after_ordered_data_initialization() {
    let input = include_bytes!("../../examples/rosetta/hello-world/hello.wasm");
    let program = read_wasm_binary(input).unwrap();
    assert_eq!(
        program.main.code,
        [
            Instruction::PrintText("Hello world!".to_owned()),
            Instruction::PrintNewline,
            Instruction::ReturnNothing,
        ]
    );
    let output = Translator::new()
        .translate_wasm(input, "javascript", Options::default())
        .unwrap();
    assert_eq!(output, "console.log(\"Hello world!\");\n");

    let mut invalid = input.to_vec();
    let address = input
        .windows(4)
        .position(|bytes| bytes == [0x41, 16, 0x41, 12])
        .unwrap();
    invalid[address + 1] = 0x7f; // Signed i32 constant -1.
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(
        error.contains("print_text range is outside exported memory"),
        "{error}"
    );
}

#[test]
fn lifts_webassembly_text_handles_and_orders_file_io() {
    let input = include_bytes!("../../examples/programs/binary/wasm-host-io.wasm");
    let program = read_wasm_binary(input).unwrap();
    assert!(
        program
            .main
            .code
            .contains(&Instruction::TextValue("input.txt".into()))
    );
    let translator = Translator::new();
    assert!(translator.to_meta_wasm(input).unwrap().is("Program"));
    let output = translator
        .translate_wasm(input, "javascript", Options::default())
        .unwrap();
    assert!(
        output.find("writeFile(\"output.txt\",").unwrap()
            < output.find("readFile(\"output.txt\")").unwrap()
    );
}

#[test]
fn lifts_webassembly_binary_file_handles_and_rejects_reversed_operands() {
    let input = include_bytes!("../../examples/programs/binary/wasm-file-bytes.wasm");
    let translator = Translator::new();
    assert!(translator.to_meta_wasm(input).unwrap().is("Program"));
    let output = translator
        .translate_wasm(input, "javascript", Options::default())
        .unwrap();
    assert!(output.contains("readFileBytes(\"input.bin\")"));
    assert!(output.contains("writeFileBytes("));
    let program = read_wasm_binary(input).unwrap();
    assert!(program.main.code.windows(3).any(|code| {
        matches!(&code[0], Instruction::HostIo(operation) if operation.name() == "write_file_bytes")
            && code[1] == Instruction::Pop
            && code[2] == Instruction::Push(0.0)
    }));

    let call = [0x20, 1, 0x20, 0, 0x10, 2, 0x10, 3];
    let offset = input
        .windows(call.len())
        .position(|code| code == call)
        .unwrap();
    let mut reversed = input.to_vec();
    reversed.swap(offset + 1, offset + 3);
    let error = read_wasm_binary(&reversed).unwrap_err().to_string();
    assert!(error.contains("expected text and file bytes"), "{error}");
}

#[test]
fn rejects_unknown_text_handles_and_out_of_bounds_webassembly_text() {
    let input = include_bytes!("../../examples/programs/binary/wasm-host-io.wasm");
    let call = [0x41, 16, 0x41, 9, 0x10, 0, 0x10, 1];
    let offset = input
        .windows(call.len())
        .position(|bytes| bytes == call)
        .unwrap();
    for (position, value, message) in [
        (1, 0x7f, "text_value range is outside exported memory"),
        (7, 5, "expected integer operands on the instruction stack"),
        (5, 1, "expected text operands on the instruction stack"),
    ] {
        let mut source = input.to_vec();
        source[offset + position] = value;
        let error = read_wasm_binary(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }

    let show = [0x42, 0x7d, 0x10, 5];
    let offset = input
        .windows(show.len())
        .position(|bytes| bytes == show)
        .unwrap();
    let mut source = input.to_vec();
    source[offset + 3] = 1;
    let error = read_wasm_binary(&source).unwrap_err().to_string();
    assert!(
        error.contains("expected text operands on the instruction stack"),
        "{error}"
    );
}

#[test]
fn lifts_typed_webassembly_integer_locals_and_host_prints() {
    let code = read_wasm_binary(WASM_INTEGER_WIDTHS).unwrap().main.code;
    assert_eq!(
        code[..4],
        [
            Instruction::Push(0.0),
            Instruction::Store(0),
            Instruction::Push(0.0),
            Instruction::Store(1),
        ]
    );
    for instruction in [
        Instruction::Push(-2_147_483_648.0),
        Instruction::Push(2_147_483_647.0),
        Instruction::Push(1_099_511_627_776.0),
        Instruction::PrintText("text".into()),
    ] {
        assert!(code.contains(&instruction), "missing {instruction:?}");
    }

    assert!(code.windows(5).any(|window| matches!(
        window,
        [Instruction::Push(17.0), Instruction::Store(0), Instruction::Load(0),
        Instruction::Store(saved), Instruction::Load(reloaded)] if saved == reloaded
    )));
    let tee = [0x41, 17, 0x22, 0];
    let offset = WASM_INTEGER_WIDTHS
        .windows(tee.len())
        .position(|bytes| bytes == tee)
        .unwrap();
    let mut invalid = WASM_INTEGER_WIDTHS.to_vec();
    invalid[offset + 3] = 1;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("unsupported reinterpretation of a local value"));

    for (slot, call, message) in [
        (0, 1, "expected integer operands"),
        (1, 0, "expected i32 integer operands"),
    ] {
        let load = [0x20, slot, 0x10, slot];
        let offset = WASM_INTEGER_WIDTHS
            .windows(load.len())
            .position(|bytes| bytes == load)
            .unwrap();
        let mut invalid = WASM_INTEGER_WIDTHS.to_vec();
        invalid[offset + 3] = call;
        let error = read_wasm_binary(&invalid).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_webassembly_i32_subtract_multiply_and_bitwise_and() {
    let machine = read_wasm_binary(WASM_I32_ARITHMETIC).unwrap();
    let names = machine.functions[1..].iter().map(|item| item.name.as_str());
    assert!(names.eq([
        "wasm_i32_add",
        "wasm_i32_sub",
        "wasm_i32_mul",
        "wasm_i32_and"
    ]));
    assert_eq!(machine.main.code.iter().filter(|instruction| matches!(instruction, Instruction::Call(name, 2) if name == "wasm_i32_mul")).count(), 7);

    let prefix = [
        0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0, 7, 8, 1, 4, b'm', b'a',
        b'i', b'n', 0, 0,
    ];
    for opcode in [0x6b, 0x6c, 0x71] {
        let body = [10, 10, 1, 8, 0, 0x42, 0, 0x41, 0, opcode, 0x1a, 0x0b];
        let error = read_wasm_binary(&[&prefix[..], &body].concat())
            .unwrap_err()
            .to_string();
        assert!(error.contains("expected i32 integer operands"), "{error}");
    }
}

#[test]
fn lifts_mixed_webassembly_function_parameters_and_integer_results() {
    let machine = read_wasm_binary(WASM_NUMERIC_SIGNATURES).unwrap();
    let narrow = &machine.functions[0];
    let wide = &machine.functions[1];
    assert_eq!((narrow.parameter_count, wide.parameter_count), (3, 2));
    assert!(narrow.returns && wide.returns);
    let calls = machine.main.code.iter().filter_map(|instruction| {
        if let Instruction::Call(name, count) = instruction {
            Some((name.as_str(), *count))
        } else {
            None
        }
    });
    assert!(calls.eq([
        (wide.name.as_str(), 2),
        (narrow.name.as_str(), 3),
        (wide.name.as_str(), 2)
    ]));

    for (encoding, position, replacement, message) in [
        (
            [0x41, 17, 0x42].as_slice(),
            0,
            0x42,
            "operand types do not match function parameters",
        ),
        (
            [0x60, 3, 0x7f, 0x7e, 0x7f, 1, 0x7f].as_slice(),
            6,
            0x7e,
            "unexpected values on the function stack",
        ),
    ] {
        let mut source = WASM_NUMERIC_SIGNATURES.to_vec();
        let offset = source
            .windows(encoding.len())
            .position(|bytes| bytes == encoding)
            .unwrap();
        source[offset + position] = replacement;
        let error = read_wasm_binary(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_webassembly_dispatched_signed_range_and_default_zero() {
    let source = include_bytes!("../../examples/programs/binary/wasm-dispatched-range.wasm");
    let translator = Translator::new();
    let program = translator.to_meta_wasm(source).unwrap();
    let main = program.node("main").unwrap().node_list("statements");
    assert!(main.iter().any(|statement| statement.is("CountingLoop")));
    let report = check_binary_equivalence(
        &translator,
        (source, "wasm"),
        (None, "python"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);

    let machine = read_wasm_binary(source).unwrap();
    assert_eq!(
        &machine.main.code[..2],
        &[Instruction::Push(0.0), Instruction::Store(2)]
    );
    let table = source
        .windows(6)
        .position(|bytes| bytes == [0x0e, 3, 0, 1, 2, 0])
        .unwrap();
    let mut other_table = *source;
    other_table[table + 3] = 0;
    let error = read_wasm_binary(&other_table).unwrap_err().to_string();
    assert!(
        error.contains("unsupported dispatcher table target"),
        "{error}"
    );
}

#[test]
fn lifts_webassembly_structured_control_to_recursive_ontology() {
    let translator = Translator::new();
    let program = translator.to_meta_wasm(WASM_STRUCTURED_CONTROL).unwrap();
    let main = program.node("main").unwrap().node_list("statements");
    let outer = main.iter().find(|statement| statement.is("While")).unwrap();
    let body = outer.node("body").unwrap().node_list("statements");
    assert!(body.iter().any(|statement| statement.is("While")));
    assert!(body.iter().any(|statement| statement.is("If")));
    for target in ["javascript", "python"] {
        let report = check_binary_equivalence(
            &translator,
            (WASM_STRUCTURED_CONTROL, "wasm"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{target}: {:?}", report.differences);
    }

    let branch = WASM_STRUCTURED_CONTROL
        .windows(4)
        .position(|bytes| bytes == [0x41, 0, 0x0d, 0])
        .unwrap();
    let mut invalid = WASM_STRUCTURED_CONTROL.to_vec();
    invalid[branch + 3] = 1;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("innermost block or loop"), "{error}");
}

#[test]
fn lifts_webassembly_i32_add_with_a_collision_free_helper() {
    let machine = read_wasm_binary(WASM_I32_ADD).unwrap();
    let names = machine
        .functions
        .iter()
        .map(|item| item.name.as_str())
        .collect::<Vec<_>>();
    assert_eq!(names, ["wasm_i32_add", "wasm_i32_add_private"]);
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|instruction| matches!(
                instruction, Instruction::Call(name, 2) if name == "wasm_i32_add_private"
            ))
            .count(),
        6
    );
}

#[test]
fn lifts_webassembly_i32_comparisons_as_numeric_results() {
    let machine = read_wasm_binary(WASM_I32_COMPARISONS).unwrap();
    assert_eq!(
        machine
            .functions
            .iter()
            .map(|helper| helper.parameter_count)
            .collect::<Vec<_>>(),
        [1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2]
    );
    assert_eq!(
        machine.main.code[..5],
        [
            Instruction::Push(0.0),
            Instruction::Call("wasm_i32_eqz".into(), 1),
            Instruction::Store(0),
            Instruction::Load(0),
            Instruction::PrintInteger,
        ]
    );
    let mut invalid = WASM_I32_COMPARISONS.to_vec();
    let offset = invalid
        .windows(3)
        .position(|code| code == [0x41, 0, 0x45])
        .unwrap();
    invalid[offset] = 0x42;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("expected i32 integer operands"), "{error}");
}

#[test]
fn lifts_fixed_webassembly_word_memory_with_byte_initialization_and_traps() {
    let machine = read_wasm_binary(WASM_I32_MEMORY).unwrap();
    assert_eq!(
        machine.main.code[..4],
        [
            Instruction::Push(65536.0),
            Instruction::Push(0.0),
            Instruction::NewArray,
            Instruction::Store(0),
        ]
    );
    assert_eq!(machine.main.slot_types[0], "array");
    let guard = &machine.functions[0];
    assert_eq!(guard.name, "wasm_memory_address");
    assert_eq!(
        guard
            .code
            .iter()
            .filter(|op| **op == Instruction::Trap)
            .count(),
        3
    );
    assert!(
        machine.functions[1]
            .code
            .contains(&Instruction::LoadElement)
    );
    assert!(
        machine.functions[2]
            .code
            .contains(&Instruction::StoreElement)
    );

    let mut invalid = WASM_I32_MEMORY.to_vec();
    let at = invalid
        .windows(3)
        .position(|code| code == [0x28, 2, 0])
        .unwrap();
    invalid[at + 1] = 3;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("invalid alignment"), "{error}");
}

#[test]
fn lifts_signed_i32_collection_elements_as_i64() {
    let bytes = include_bytes!("../../examples/rosetta/loops-foreach/loops-foreach.wasm");
    let report = check_binary_equivalence(
        &Translator::new(),
        (bytes, "wasm"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);

    let mut invalid = bytes.to_vec();
    let load = invalid
        .windows(4)
        .position(|instructions| instructions == [0x28, 2, 0, 0xac])
        .unwrap();
    // Drop the address and push an i64 in place of i32.load.
    invalid[load..load + 3].copy_from_slice(&[0x1a, 0x42, 0]);
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("i64.extend_i32_s requires an i32 operand"));
}

#[test]
fn lifts_webassembly_memory_copy_and_checks_all_operands() {
    let machine = read_wasm_binary(WASM_MEMORY_COPY).unwrap();
    let helper = machine
        .functions
        .iter()
        .find(|helper| helper.name == "wasm_memory_copy")
        .unwrap();
    assert_eq!(helper.parameter_count, 4);
    assert_eq!(helper.slot_types[3], "array");
    let write = helper
        .code
        .iter()
        .position(|operation| *operation == Instruction::StoreElement)
        .unwrap();
    assert_eq!(
        helper.code[..write]
            .iter()
            .filter(|operation| **operation == Instruction::Trap)
            .count(),
        6
    );
    let copy = WASM_MEMORY_COPY
        .windows(10)
        .position(|code| code == [0x41, 18, 0x41, 16, 0x41, 6, 0xfc, 10, 0, 0])
        .unwrap();
    for (offset, value, message) in [
        (4, 0x42, "expected i32 integer operands"),
        (8, 1, "memory index 0"),
        (9, 1, "memory index 0"),
    ] {
        let mut invalid = WASM_MEMORY_COPY.to_vec();
        invalid[copy + offset] = value;
        let error = read_wasm_binary(&invalid).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn reads_and_translates_a_webassembly_binary() {
    let machine = read_wasm_binary(WASM_FIXTURE).unwrap();
    assert_eq!(machine.functions[0].parameter_count, 2);
    assert_eq!(machine.functions[1].parameter_count, 0);
    assert!(machine.main.code.contains(&Instruction::Push(-130.0)));
    let translator = Translator::new();
    assert!(translator.to_meta_wasm(WASM_FIXTURE).unwrap().is("Program"));
    let javascript = translator
        .translate_wasm(WASM_FIXTURE, "javascript", Options::default())
        .unwrap();
    assert!(
        javascript
            .find("const wasmValue7 = wasmInternal0(")
            .unwrap()
            < javascript.find("wasmInternal1();").unwrap()
    );
    assert!(javascript.contains("Math.trunc(-1 / 2) + 0"));
}

#[test]
fn accepts_a_private_unused_webassembly_function_table() {
    let prefix = [
        0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0,
    ];
    let export = [7, 8, 1, 4, b'm', b'a', b'i', b'n', 0, 0];
    let table = [4, 5, 1, 0x70, 1, 1, 1];
    let body = [10, 7, 1, 5, 0, 0x42, 42, 0x1a, 0x0b];
    let module = [&prefix[..], &table, &export, &body].concat();
    let no_table = [&prefix[..], &export, &body].concat();
    assert_eq!(
        read_wasm_binary(&module).unwrap().main.code,
        read_wasm_binary(&no_table).unwrap().main.code
    );

    let table_size = [10, 8, 1, 6, 0, 0xfc, 16, 0, 0x1a, 0x0b];
    let observable = [&prefix[..], &table, &export, &table_size].concat();
    let error = read_wasm_binary(&observable).unwrap_err().to_string();
    assert!(error.contains("unsupported opcode 0xfc"), "{error}");

    let invalid_limits = [4, 5, 1, 0x70, 1, 2, 1];
    let invalid = [&prefix[..], &invalid_limits, &export, &body].concat();
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("invalid table limits"), "{error}");
}

#[test]
fn lifts_private_immutable_integer_webassembly_globals() {
    let prefix = [
        0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 4, 1, 0x60, 0, 0, 3, 2, 1, 0,
    ];
    let globals = [6, 11, 2, 0x7f, 0, 0x41, 0, 0x0b, 0x7e, 0, 0x42, 0x7f, 0x0b];
    let export = [7, 8, 1, 4, b'm', b'a', b'i', b'n', 0, 0];
    let mut body = [10, 10, 1, 8, 0, 0x23, 0, 0x1a, 0x23, 1, 0x1a, 0x0b];
    let module = [&prefix[..], &globals, &export, &body].concat();
    assert_eq!(
        read_wasm_binary(&module).unwrap().main.code,
        [
            Instruction::Push(0.0),
            Instruction::Pop,
            Instruction::Push(-1.0),
            Instruction::Pop,
            Instruction::ReturnNothing
        ]
    );

    body[6] = 2;
    let module = [&prefix[..], &globals, &export, &body].concat();
    let error = read_wasm_binary(&module).unwrap_err().to_string();
    assert!(error.contains("unknown global index"), "{error}");
}

#[test]
fn shares_mutable_webassembly_globals_between_defined_functions() {
    let machine = read_wasm_binary(WASM_GLOBALS).unwrap();
    assert_eq!(machine.main.slot_names[0], "wasm_globals");
    assert!(machine.main.slot_arrays[0]);
    let update = &machine.functions[0];
    let bump = &machine.functions[1];
    assert_eq!(update.parameter_count, 3);
    assert_eq!(
        update.slot_names[..4],
        ["wasm_local0", "wasm_local1", "wasm_globals", "wasm_local3"]
    );
    assert!(update.slot_arrays[2]);
    assert!(bump.slot_arrays[0]);
    assert!(
        bump.code
            .contains(&Instruction::Call(update.name.clone(), 3))
    );

    for (encoding, position, replacement, message) in [
        ([0x20, 1, 0x24, 2], 1, 0, "expected integer operands"),
        ([0x22, 2, 0x24, 0], 3, 1, "cannot write an immutable global"),
    ] {
        let mut source = WASM_GLOBALS.to_vec();
        let offset = source
            .windows(encoding.len())
            .position(|bytes| bytes == encoding)
            .unwrap();
        source[offset + position] = replacement;
        let error = read_wasm_binary(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn rejects_invalid_webassembly_binary() {
    let wrong_version = [0, 0x61, 0x73, 0x6d, 2, 0, 0, 0];
    let invalid_size = [
        0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, 1, 0x80, 0x80, 0x80, 0x80, 0x10,
    ];
    for (input, message) in [
        (&wrong_version[..], "expected WebAssembly binary version 1"),
        (
            &WASM_FIXTURE[..WASM_FIXTURE.len() - 1],
            "truncated length-delimited field",
        ),
        (&invalid_size[..], "invalid unsigned LEB128 integer"),
    ] {
        let error = read_wasm_binary(input).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

const JVM_FIXTURE: &[u8] = include_bytes!("../../examples/programs/binary/StackArithmetic.class");
const JVM_STACK_FRAMES: &[u8] = include_bytes!("../../examples/programs/binary/StackFrames.class");
const JVM_PRIMITIVE_ARRAYS: &[u8] =
    include_bytes!("../../examples/programs/binary/PrimitiveArrays.class");
const JVM_LOCAL_INCREMENT: &[u8] =
    include_bytes!("../../examples/programs/binary/LocalIncrement.class");
const JVM_INTEGER_BRANCHES: &[u8] =
    include_bytes!("../../examples/programs/binary/IntegerBranches.class");
// The final method attribute contains 35 frame bytes before the class attributes.
const JVM_FRAME_TABLE: usize = JVM_STACK_FRAMES.len() - 2 - 35;

fn replace_bytes(original: &[u8], replacement: &[u8]) -> Vec<u8> {
    replace_jvm_bytes(JVM_FIXTURE, original, replacement)
}

fn replace_jvm_bytes(input: &[u8], original: &[u8], replacement: &[u8]) -> Vec<u8> {
    let mut source = input.to_vec();
    let offset = input
        .windows(original.len())
        .position(|window| window == original)
        .unwrap();
    source[offset..offset + replacement.len()].copy_from_slice(replacement);
    source
}

#[test]
fn lifts_jvm_class_instructions_into_the_translation_pipeline() {
    let machine = read_jvm_class(JVM_FIXTURE).unwrap();
    for instruction in [
        Instruction::Push(-130.0),
        Instruction::Arithmetic("divide"),
        Instruction::Arithmetic("remainder"),
        Instruction::PrintText("Café 😀 ".into()),
    ] {
        assert!(machine.main.code.contains(&instruction));
    }
    let translator = Translator::new();
    assert!(
        translator
            .to_meta_jvm_class(JVM_FIXTURE)
            .unwrap()
            .is("Program")
    );
    let javascript = translator
        .translate_jvm_class(JVM_FIXTURE, "javascript", Options::default())
        .unwrap();
    assert!(javascript.contains("Math.trunc("));
    assert!(javascript.contains("Café 😀 "));
}

#[test]
fn lifts_jasmin_long_output_from_a_version_46_class() {
    let source = include_bytes!("../../examples/programs/binary/JasminLongOutput.class");
    assert_eq!(&source[4..8], [0, 0, 0, 46]);
    let translator = Translator::new();
    let python = translator
        .translate_jvm_class(source, "python", Options::default())
        .unwrap();
    assert_eq!(python.trim(), "print(-17)");
    let code = [0, 0, 0, 12, 0x14];
    for (input, message) in [
        (
            replace_jvm_bytes(source, &[0, 4, 0, 1, 0, 0, 0, 12], &[0, 3]),
            "instruction stack exceeds max_stack",
        ),
        (
            replace_jvm_bytes(source, &code, &[0, 0, 0, 12, 0x11, 0xff, 0xef]),
            "expected long on the instruction stack",
        ),
    ] {
        let error = read_jvm_class(&input).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_known_jvm_long_arithmetic_within_the_portable_integer_range() {
    let source = include_bytes!("../../examples/programs/binary/JasminSafeLongOperations.class");
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(source).unwrap();
    let python = translator
        .translate_jvm_class(source, "python", Options::default())
        .unwrap();
    let read_back = translator.to_meta(&python, "python").unwrap();
    assert!(meaning_difference(&meta, &read_back).is_none());
    assert!(python.contains("9007199254740990 + 1"));
    assert!(python.contains("3000000 * 3000000000"));

    let long_constant = |value: i64| {
        let mut bytes = [5; 9];
        bytes[1..].copy_from_slice(&value.to_be_bytes());
        bytes
    };
    for value in [9_007_199_254_740_990, 3_000_000] {
        let input = replace_jvm_bytes(
            source,
            &long_constant(value),
            &long_constant(9_007_199_254_740_991),
        );
        let error = read_jvm_class(&input).unwrap_err().to_string();
        assert!(
            error.contains("integer result exceeds the portable signed range"),
            "{error}"
        );
    }
}

#[test]
fn lifts_long_comparisons_used_directly_by_jvm_branches() {
    let source = include_bytes!("../../examples/programs/binary/LongBranches.class");
    let machine = read_jvm_class(source).unwrap();
    for relation in ["greaterOrEqual", "notEqual", "less"] {
        assert!(machine.main.code.iter().any(|instruction| {
            matches!(instruction, Instruction::CompareJump(actual, _) if *actual == relation)
        }));
    }

    let branch = [0x1f, 0x21, 0x94, 0x9c];
    for (replacement, message) in [
        (
            &[0x1f, 0x21, 0x94, 0x57][..],
            "lcmp requires an immediate comparison with zero",
        ),
        (&[0x1f, 0x03], "expected long on the instruction stack"),
    ] {
        let input = replace_jvm_bytes(source, &branch, replacement);
        let error = read_jvm_class(&input).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn infers_matching_local_types_for_legacy_jvm_loops() {
    let source = include_bytes!("../../examples/programs/binary/JasminIntegerLoops.class");
    let machine = read_jvm_class(source).unwrap();
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|instruction| {
                matches!(instruction, Instruction::Label(name) if name.starts_with("jvm_loop_top"))
            })
            .count(),
        3
    );
    let mut modern = source.to_vec();
    modern[7] = 52;
    for (input, message) in [
        (modern, "loop must stay in its region and have a stack map"),
        (
            replace_jvm_bytes(source, &[0x1b, 0x03, 0xa1], &[0x1d]),
            "load before local initialization",
        ),
    ] {
        let error = read_jvm_class(&input).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn retains_an_unwritten_jvm_long_local_across_loop_iterations() {
    let source = include_bytes!("../../examples/programs/binary/JasminLoopInvariant.class");
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(source).unwrap();
    let python = translator
        .translate_jvm_class(source, "python", Options::default())
        .unwrap();
    let read_back = translator.to_meta(&python, "python").unwrap();
    assert!(meaning_difference(&meta, &read_back).is_none());
    assert!(python.contains("4000000000"));

    let changed = replace_jvm_bytes(source, &[0x84, 1, 0], &[0x09, 0x37, 2]);
    let error = read_jvm_class(&changed).unwrap_err().to_string();
    assert!(
        error.contains("arithmetic with variable integers is unsupported"),
        "{error}"
    );
}

#[test]
fn lifts_private_signed_long_ranges_from_legacy_jvm_classes() {
    let source = include_bytes!("../../examples/programs/binary/JasminLongRanges.class");
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(source).unwrap();
    let python = translator
        .translate_jvm_class(source, "python", Options::default())
        .unwrap();
    assert_eq!(python.matches(" in range(").count(), 3);
    let read_back = translator.to_meta(&python, "python").unwrap();
    assert!(meaning_difference(&meta, &read_back).is_none());

    for invalid in [
        replace_jvm_bytes(source, &[0x94, 0x9e, 0, 21], &[0x94, 0x9c]),
        replace_jvm_bytes(source, &[0x21, 0xb6, 0, 26], &[0x1f]),
    ] {
        let error = read_jvm_class(&invalid).unwrap_err().to_string();
        assert!(
            error.contains("arithmetic with variable integers is unsupported"),
            "{error}"
        );
    }
    let overflow = replace_jvm_bytes(
        source,
        &[0x16, 11, 0x14, 0, 21, 0x61],
        &[0x16, 11, 0x14, 0, 14],
    );
    let error = read_jvm_class(&overflow).unwrap_err().to_string();
    assert!(
        error.contains("integer result exceeds the portable signed range"),
        "{error}"
    );
}

#[test]
fn lifts_jvm_methods_with_checked_exception_declarations() {
    let source = include_bytes!("../../examples/programs/binary/DeclaredExceptions.class");
    let javascript = Translator::new()
        .translate_jvm_class(source, "javascript", Options::default())
        .unwrap();
    assert!(javascript.contains("Ready."));

    let mut invalid = source.to_vec();
    invalid[source.len() - 4] = 0xff;
    let error = read_jvm_class(&invalid).unwrap_err().to_string();
    assert!(error.contains("invalid constant pool reference"), "{error}");
}

#[test]
fn lifts_jvm_conditional_void_integer_long_and_text_returns() {
    let bytes = include_bytes!("../../examples/programs/binary/EarlyReturns.class");
    let machine = read_jvm_class(bytes).unwrap();
    let mut return_counts: Vec<_> = machine
        .functions
        .iter()
        .map(|procedure| {
            procedure
                .code
                .iter()
                .filter(|op| matches!(op, Instruction::Return | Instruction::ReturnNothing))
                .count()
        })
        .collect();
    return_counts.sort_unstable();
    assert_eq!(return_counts, [2, 2, 2, 3]);
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(bytes).unwrap();
    for language in ["javascript", "python"] {
        let written = translator
            .translate_jvm_class(bytes, language, Options::default())
            .unwrap();
        let read_back = translator.to_meta(&written, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }

    let negative = [0x9c, 0, 5, 0x02, 0xac];
    for (original, replacement, message) in [
        (
            &negative[..],
            &[0x9c, 0, 5, 0x02, 0xb1][..],
            "return does not match",
        ),
        (
            &negative[..],
            &[0x9c, 0, 5, 0xac, 0xac][..],
            "return must end the current region",
        ),
        (
            &[0x14, 0, 23, 0xad][..],
            &[0x11, 0xff, 0xc0, 0xad][..],
            "expected long on the instruction stack",
        ),
    ] {
        let invalid = replace_jvm_bytes(bytes, original, replacement);
        let error = read_jvm_class(&invalid).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_jvm_primitive_arrays_with_zero_fill_aliasing_and_ordered_mutation() {
    let source = JVM_PRIMITIVE_ARRAYS;
    let code = read_jvm_class(source).unwrap().main.code;
    assert_eq!(
        code.iter()
            .filter(|op| **op == Instruction::NewArray)
            .count(),
        3
    );
    assert!(code.contains(&Instruction::StoreElement));
    assert!(code.contains(&Instruction::LoadElement));
    assert!(code.contains(&Instruction::ArrayLength));
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(source).unwrap();
    let text = translator
        .translate_jvm_class(source, "javascript", Options::default())
        .unwrap();
    let read_back = translator.to_meta(&text, "javascript").unwrap();
    assert!(meaning_difference(&meta, &read_back).is_none());
}

#[test]
fn lifts_narrow_and_wide_jvm_increments_with_signed_wraparound() {
    let machine = read_jvm_class(JVM_LOCAL_INCREMENT).unwrap();
    assert_eq!(machine.functions.len(), 1);
    assert_eq!(machine.functions[0].name, "jvm_i32_add");
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|op| matches!(op, Instruction::Call(..)))
            .count(),
        6
    );
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(JVM_LOCAL_INCREMENT).unwrap();
    for language in ["javascript", "python"] {
        let text = translator
            .translate_jvm_class(JVM_LOCAL_INCREMENT, language, Options::default())
            .unwrap();
        let read_back = translator.to_meta(&text, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }
}

#[test]
fn rejects_invalid_jvm_increment_locals_and_unsupported_wide_instructions() {
    let narrow = &[0x84, 0x01, 0x01][..];
    let wide = &[0xc4, 0x84, 0, 1, 0x7f, 0xff][..];
    for (original, replacement, message) in [
        (narrow, &[0x84, 0x00][..], "initialized int local"),
        (narrow, &[0x84, 0xff][..], "initialized int local"),
        (wide, &[0xc4, 0x15][..], "wide prefix"),
        (wide, &[0xc4, 0x84, 1, 1][..], "initialized int local"),
    ] {
        let source = replace_jvm_bytes(JVM_LOCAL_INCREMENT, original, replacement);
        let error = read_jvm_class(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_jvm_forward_integer_branches_and_joins_initialized_locals() {
    let machine = read_jvm_class(JVM_INTEGER_BRANCHES).unwrap();
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|op| matches!(op, Instruction::CompareJump(..)))
            .count(),
        4
    );
    assert_eq!(
        machine.main.code[0..2],
        [Instruction::Push(0.0), Instruction::Store(2)]
    );
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(JVM_INTEGER_BRANCHES).unwrap();
    for language in ["javascript", "python"] {
        let text = translator
            .translate_jvm_class(JVM_INTEGER_BRANCHES, language, Options::default())
            .unwrap();
        let read_back = translator.to_meta(&text, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }
}

#[test]
fn rejects_invalid_jvm_forward_branch_targets() {
    for (bytes, message) in [
        ([0x9b, 0, 9], "branch target has no stack map frame"),
        (
            [0x9b, 0xff, 0xff],
            "branch outside the enclosing forward region",
        ),
        (
            [0x9b, 0x7f, 0xff],
            "branch outside the enclosing forward region",
        ),
    ] {
        let source = replace_jvm_bytes(JVM_INTEGER_BRANCHES, &[0x9b, 0, 8], &bytes);
        let error = read_jvm_class(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_nested_jvm_backedges_for_pretested_loops() {
    let bytes = include_bytes!("../../examples/programs/binary/IntegerLoops.class");
    let machine = read_jvm_class(bytes).unwrap();
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|op| {
                matches!(op, Instruction::Label(label) if label.starts_with("jvm_loop_top"))
            })
            .count(),
        3
    );
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(bytes).unwrap();
    for language in ["javascript", "python"] {
        let text = translator
            .translate_jvm_class(bytes, language, Options::default())
            .unwrap();
        let read_back = translator.to_meta(&text, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }
}

#[test]
fn lifts_wrapping_jvm_integer_addition_and_subtraction() {
    let bytes = include_bytes!("../../examples/programs/binary/IntegerWrap.class");
    let machine = read_jvm_class(bytes).unwrap();
    assert_eq!(machine.functions.len(), 2);
    assert_eq!(machine.functions[0].name, "jvm_i32_add");
    assert_eq!(machine.functions[1].name, "jvm_i32_subtract");
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|op| { matches!(op, Instruction::Call(name, 2) if name == "jvm_i32_subtract") })
            .count(),
        3
    );
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(bytes).unwrap();
    for language in ["javascript", "python"] {
        let text = translator
            .translate_jvm_class(bytes, language, Options::default())
            .unwrap();
        let read_back = translator.to_meta(&text, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }
}

#[test]
fn lifts_wrapping_jvm_integer_negation() {
    let bytes = include_bytes!("../../examples/programs/binary/IntegerNegate.class");
    let machine = read_jvm_class(bytes).unwrap();
    assert!(machine.functions.iter().any(|procedure| {
        procedure.code.windows(3).any(|instructions| {
            matches!(
                instructions,
                [Instruction::Push(0.0), Instruction::Load(_), Instruction::Call(name, 2)]
                if name == "jvm_i32_subtract"
            )
        })
    }));
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(bytes).unwrap();
    let js = translator
        .translate_jvm_class(bytes, "javascript", Options::default())
        .unwrap();
    let read_back = translator.to_meta(&js, "javascript").unwrap();
    assert!(meaning_difference(&meta, &read_back).is_none());
}

#[test]
fn lifts_dynamic_jvm_array_indices_with_bounds_checks() {
    let bytes = include_bytes!("../../examples/programs/binary/ArrayBounds.class");
    let machine = read_jvm_class(bytes).unwrap();
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|op| matches!(op, Instruction::Call(name, 2) if name == "jvm_array_index"))
            .count(),
        2
    );
    let bounds = machine
        .functions
        .iter()
        .find(|function| function.name == "jvm_array_index")
        .unwrap();
    assert_eq!(
        bounds
            .code
            .iter()
            .filter(|op| matches!(op, Instruction::Trap))
            .count(),
        2
    );
    let translator = Translator::new();
    let meta = translator.to_meta_jvm_class(bytes).unwrap();
    for language in ["javascript", "python"] {
        let text = translator
            .translate_jvm_class(bytes, language, Options::default())
            .unwrap();
        let read_back = translator.to_meta(&text, language).unwrap();
        assert!(meaning_difference(&meta, &read_back).is_none());
    }
}

#[test]
fn lifts_jvm_conditionals_with_an_operand_prefix() {
    let bytes = include_bytes!("../../examples/programs/binary/BranchValues.class");
    let machine = read_jvm_class(bytes).unwrap();
    assert_eq!(
        machine
            .main
            .slot_names
            .iter()
            .filter(|name| name.starts_with("jvm_branch_value"))
            .count(),
        5
    );
    let translator = Translator::new();
    for language in ["javascript", "python"] {
        let report = check_binary_equivalence(
            &translator,
            (bytes, "jvm-class"),
            (None, language),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
    }
}

#[test]
fn rejects_an_invalid_conditional_join_frame() {
    let bytes = include_bytes!("../../examples/programs/binary/BranchValues.class");
    let frame = [0xff, 0, 0, 0, 2, 7, 0, 25, 7, 0, 27, 0, 3, 7, 0, 27, 1, 1];
    let offset = bytes
        .windows(frame.len())
        .position(|value| value == frame)
        .unwrap();
    let mut invalid = bytes.to_vec();
    invalid[offset + frame.len() - 1] = 2;
    let error = read_jvm_class(&invalid).unwrap_err().to_string();
    assert!(
        error.contains("stack map operand stack does not match the incoming frame"),
        "{error}"
    );
}

#[test]
fn rejects_unsupported_primitive_array_types_and_invalid_operands() {
    let allocation = &[0x07, 0xbc, 0x0a, 0x4c][..];
    for (original, replacement, message) in [
        (
            allocation,
            &[0x07, 0xbc, 8][..],
            "unsupported primitive array type 8",
        ),
        (allocation, &[0x02], "negative array length"),
        (
            allocation,
            &[0x04],
            "array index is outside the supported bounds",
        ),
        (
            &[0x2b, 0x03, 0x2e],
            &[0x2b, 0x03, 0x33],
            "array element opcode does not match",
        ),
    ] {
        let source = replace_jvm_bytes(JVM_PRIMITIVE_ARRAYS, original, replacement);
        let error = read_jvm_class(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn lifts_jvm_bytecode_with_compressed_and_full_stack_map_frames() {
    let machine = read_jvm_class(JVM_STACK_FRAMES).unwrap();
    assert!(machine.main.code.contains(&Instruction::PrintInteger));
    assert!(
        Translator::new()
            .to_meta_jvm_class(JVM_STACK_FRAMES)
            .unwrap()
            .is("Program")
    );

    let mut same_frame_extended = JVM_STACK_FRAMES.to_vec();
    same_frame_extended[JVM_FRAME_TABLE + 32] = 251;
    assert_eq!(
        read_jvm_class(&same_frame_extended).unwrap().main.code,
        machine.main.code
    );
}

#[test]
fn rejects_malformed_or_inconsistent_jvm_stack_map_frames() {
    for (offset, byte, message) in [
        (1, 0xff, "too many stack map frames"),
        (2, 128, "reserved stack map frame tag"),
        (
            4,
            4,
            "stack map operand stack does not match the incoming frame",
        ),
        (4, 9, "invalid verification type tag"),
        (8, 2, "stack map locals do not match the incoming frame"),
        (19, 1, "stack map frame is not at an instruction boundary"),
        (19, 0x40, "stack map frame offset is outside the code"),
        (24, 21, "invalid constant pool reference"),
        (25, 0, "load before local initialization"),
        (25, 4, "stack map frame exceeds max_locals or max_stack"),
    ] {
        let mut source = JVM_STACK_FRAMES.to_vec();
        source[JVM_FRAME_TABLE + offset] = byte;
        let error = read_jvm_class(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn rejects_unsupported_and_malformed_jvm_classes() {
    let mut invalid_version = JVM_FIXTURE.to_vec();
    invalid_version[7] = 66;
    for (source, message) in [
        (invalid_version, "unsupported class file version 66.0"),
        (
            JVM_FIXTURE[..JVM_FIXTURE.len() - 1].to_vec(),
            "truncated field",
        ),
        (
            replace_bytes(&[0x11, 0xff, 0x7e, 0x3c], &[0xff]),
            "unsupported opcode 0xff",
        ),
        (
            replace_bytes(&[0x11, 0xff, 0x7e, 0x3c], &[0x75]),
            "expected long on the instruction stack",
        ),
        (
            replace_bytes(
                &[5, 0, 0, 0, 0, 0, 0, 0, 17],
                &[5, 0, 0x20, 0, 0, 0, 0, 0, 0],
            ),
            "exceeds the portable signed range",
        ),
        (
            replace_bytes(&[0xc3, 0xa9, 0x20, 0xed], &[0xc0, 0x80]),
            "printed string contains an unsupported control character",
        ),
    ] {
        let error = read_jvm_class(&source).unwrap_err().to_string();
        assert!(error.contains(message), "{error}");
    }
}

#[test]
fn assembly_labels_stay_local_to_their_procedure() {
    for (dialect, read) in [("gas", read_gas as Reader), ("arm64", read_arm64 as Reader)] {
        let source = golden("factorial", dialect);
        let renamed = source.replace("factorial", "f_é");
        let machine = read(&renamed).unwrap();
        assert_eq!(machine.functions[0].name, "f_é");
        assert!(
            machine.functions[0]
                .code
                .contains(&Instruction::Label("L1".into()))
        );
        for suffix in ["foreign_L1", "f_é_"] {
            let invalid = renamed.replace(".Lf_é_L1", &format!(".L{suffix}"));
            assert!(read(&invalid).is_err(), "{dialect}: {suffix}");
        }
    }
}

fn translate(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate(source, from, to, Mode::ContextDependent)
        .unwrap_or_else(|error| panic!("{from} -> {to}: {error}"))
}

#[test]
fn escapes_nasm_directives_in_definitions_and_calls() {
    for name in ["common", "section", "times", "align"] {
        let source =
            format!("function {name}(n) {{\n  return n + 1;\n}}\n\nconsole.log({name}(41));");
        let code = translate(&source, "javascript", "nasm");
        assert!(code.contains(&format!("\n{name}_:")));
        assert!(code.contains(&format!("call {name}_\n")));
        assert_eq!(
            translate(&code, "nasm", "javascript"),
            translate(&source, "javascript", "javascript")
        );
    }
}

/// A program without its comments, which name the language they are
/// written in.
fn without_comments(text: &str) -> String {
    text.lines()
        .filter(|line| {
            let line = line.trim_start();
            !(line.starts_with("//") || line.starts_with(';') || line.starts_with('#'))
        })
        .collect::<Vec<_>>()
        .join("\n")
}

#[test]
fn lists_every_dialect_after_the_grammar_languages_flagged_as_machine() {
    let listing = languages();
    let machine: Vec<&str> = listing
        .iter()
        .filter(|language| language.machine)
        .map(|language| language.id)
        .collect();
    assert_eq!(machine, machine_target_ids());
    assert_eq!(
        machine,
        ["nasm", "gas", "arm64", "cil", "jvm", "llvm", "wat"]
    );
    let tail: Vec<&str> = listing[listing.len() - machine.len()..]
        .iter()
        .map(|language| language.id)
        .collect();
    assert_eq!(tail, machine);
    assert_eq!(
        listing
            .iter()
            .filter(|language| !language.machine && !language.query && !language.scalar)
            .count(),
        33
    );
    for language in listing.iter().filter(|language| language.machine) {
        assert!(language.versions.is_empty(), "{}", language.id);
    }
}

#[test]
fn labels_the_dialects() {
    let label = |id: &str| {
        languages()
            .into_iter()
            .find(|language| language.id == id)
            .unwrap_or_else(|| panic!("{id} is listed"))
            .label
    };
    assert_eq!(label("nasm"), "x86-64 assembly (NASM)");
    assert_eq!(label("gas"), "x86-64 assembly (GNU as, AT&T)");
    assert_eq!(label("arm64"), "ARM64 assembly");
    assert_eq!(label("llvm"), "LLVM IR");
    assert_eq!(label("wat"), "WebAssembly text");
}

#[test]
fn writes_every_task_in_every_dialect_as_the_committed_translation() {
    let mut mismatches = Vec::new();
    for task in tasks() {
        let (code, language) = source(&task);
        for target in machine_target_ids() {
            if translate(&code, &language, target) != golden(&task, target) {
                mismatches.push(format!("{task} -> {target}"));
            }
        }
    }
    assert!(mismatches.is_empty(), "{mismatches:#?}");
}

#[test]
fn spells_each_dialect_in_its_own_syntax() {
    let (gcd, language) = source("greatest-common-divisor");
    let gas = translate(&gcd, &language, "gas");
    assert!(gas.contains("# Greatest common divisor in x86-64 assembly"));
    assert!(gas.contains(".type greatest_common_divisor, @function"));
    assert!(gas.contains("call greatest_common_divisor"));
    let arm64 = translate(&gcd, &language, "arm64");
    assert!(arm64.contains("// Greatest common divisor in ARM64 assembly"));
    assert!(arm64.contains("stp x29, x30, [sp, #-16]!"));
    assert!(arm64.contains("bl greatest_common_divisor"));
    let llvm = translate(&gcd, &language, "llvm");
    assert!(llvm.contains("; Greatest common divisor in LLVM IR"));
    assert!(llvm.contains("define i64 @greatest_common_divisor("));
    let wat = translate(&gcd, &language, "wat");
    assert!(wat.contains(";; Greatest common divisor in WebAssembly text"));
    assert!(wat.contains("(func $greatest_common_divisor"));
    assert!(wat.contains("(export \"main\")"));
}

#[test]
fn refuses_statements_on_their_own_for_the_new_dialects() {
    for target in DIALECTS {
        let error = translate_fragment("x = x + 1;", "javascript", target, Options::default())
            .unwrap_err()
            .to_string();
        assert!(
            error.contains("Machine targets hold whole programs only"),
            "{error}"
        );
    }
}

#[test]
fn lifts_every_task_from_every_dialect_to_the_program_lifted_from_nasm() {
    for task in tasks() {
        let expected = without_comments(&translate(&golden(&task, "nasm"), "nasm", "javascript"));
        for target in DIALECTS {
            let lifted = translate(&golden(&task, target), target, "javascript");
            assert_eq!(without_comments(&lifted), expected, "{task}: {target}");
        }
    }
}

#[test]
fn writes_every_task_again_from_its_own_lifted_program_in_every_dialect() {
    for task in tasks() {
        for target in DIALECTS {
            let lifted = translate(&golden(&task, target), target, "javascript");
            assert_eq!(
                translate(&lifted, "javascript", target),
                golden(&task, target),
                "{task}: {target}"
            );
        }
    }
}

#[test]
fn translates_between_every_pair_of_dialects() {
    let task = "greatest-common-divisor";
    for from in machine_target_ids() {
        for to in machine_target_ids() {
            assert_eq!(
                translate(&golden(task, from), from, to),
                golden(task, to),
                "{from} -> {to}"
            );
        }
    }
}

#[test]
fn reads_procedures_slots_and_text() {
    let readers: [(&str, Reader); 4] = [
        ("gas", read_gas),
        ("arm64", read_arm64),
        ("llvm", read_llvm),
        ("wat", read_wat),
    ];
    for (target, read_program) in readers {
        let program = read_program(&golden("greatest-common-divisor", target)).unwrap();
        assert_eq!(program.comments.len(), 1, "{target}");
        assert_eq!(program.functions[0].name, "greatest_common_divisor");
        assert_eq!(
            program.functions[0].slot_names,
            ["first", "second", "remainder"]
        );
        assert_eq!(program.functions[0].parameter_count, 2);
        assert!(
            program.main.code.contains(&Instruction::PrintText(
                "The greatest common divisor of 1071 and 462 is ".into()
            )),
            "{target}"
        );
    }
}

#[test]
fn decodes_text_that_is_not_plain_ascii() {
    let text = "console.log(\"Привет, мир! ✓ \\\"quoted\\\"\");\n";
    for target in DIALECTS {
        let machine = translate(text, "javascript", target);
        let lifted = translate(&machine, target, "javascript");
        assert!(lifted.contains("Привет, мир! ✓ \\\"quoted\\\""), "{target}");
    }
}

#[test]
fn preserves_both_llvm_successors_when_the_true_block_appears_first() {
    let source = include_str!("../../experiments/issue-57-session/llvm-branch-layout.ll");
    let program = read_llvm(source).unwrap();
    assert!(
        program.functions[0]
            .code
            .contains(&Instruction::CompareJump(
                "greaterOrEqual",
                "take_nonnegative".into(),
            ))
    );
    assert!(
        !program.functions[0]
            .code
            .contains(&Instruction::Label("take_negative".into()))
    );
    assert!(
        program.functions[1]
            .code
            .contains(&Instruction::CompareRealJump(
                "less",
                "take_other".into(),
                false,
            ))
    );
    assert!(translate(source, "llvm", "javascript").contains("if (value < 0)"));
    let unsupported = source.replacen(
        "take_negative:",
        "unrelated:\n  unreachable\ntake_negative:",
        1,
    );
    let error = read_llvm(&unsupported).unwrap_err();
    assert!(
        error.to_string().contains("neither branch target"),
        "{error}"
    );
}

#[test]
fn lifts_llvm_printf_formats_from_their_private_constant_bytes() {
    let source = include_str!("../../experiments/issue-57-session/llvm-printf-formats.ll");
    assert_eq!(
        read_llvm(source).unwrap().main.code,
        [
            Instruction::Push(-12.0),
            Instruction::PrintInteger,
            Instruction::PrintNewline,
            Instruction::PrintText("café".into()),
            Instruction::PrintText(" ".into()),
            Instruction::PrintText("café".into()),
            Instruction::PrintNewline,
            Instruction::ReturnNothing,
        ]
    );
    for (needle, replacement) in [
        ("%lld", "%02d"),
        ("i64 -12", "i32 -12"),
        ("i64 -12", "i64 -12, i64 0"),
        ("ptr @word)", "ptr @missing)"),
        ("[9 x i8]", "[8 x i8]"),
        (r#"c" \00""#, r#"c" x""#),
        ("declare i32 @printf(ptr, ...)", ""),
    ] {
        let error = read_llvm(&source.replacen(needle, replacement, 1)).unwrap_err();
        assert!(
            error
                .to_string()
                .contains("unsupported printf format or arguments"),
            "{error}"
        );
    }
}

#[test]
fn preserves_byte_counted_llvm_standard_error_writes() {
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    let source = contract["sources"]["llvm"].as_str().unwrap();
    assert_eq!(
        read_llvm(source).unwrap().main.code,
        [
            Instruction::PrintErrorText("Goodbye, World!\n".into()),
            Instruction::ReturnNothing,
        ]
    );
    let mixed = "console.log(\"out\");\nprocess.stderr.write(\"café\\0!\");\n";
    let result = check_equivalence(
        &Translator::new(),
        (mixed, "javascript"),
        (None, "llvm"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    for (needle, value) in [
        ("i64 16)", "i64 17)"),
        ("i64 16)", "i32 16)"),
        ("ptr @farewell", "ptr @unknown"),
        ("Goodbye", "\\FFoodbye"),
        ("declare void @ut_host_print_error_text(ptr, i64)", ""),
    ] {
        let error = read_llvm(&source.replace(needle, value)).unwrap_err();
        assert!(
            error
                .to_string()
                .contains("invalid standard error byte range or host declaration"),
            "{error}"
        );
    }
}

#[test]
fn preserves_byte_counted_native_assembly_standard_error_writes() {
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    let mixed = "console.log(\"out\");\nprocess.stderr.write(\"café\\0!\");\n";
    for (target, read, count, invalid) in [
        ("nasm", read_nasm as Reader, "mov rsi, 16", "mov rsi, 18"),
        ("gas", read_gas as Reader, "movq $16", "movq $18"),
        ("arm64", read_arm64 as Reader, "mov x1, #16", "mov x1, #18"),
    ] {
        let source = contract["sources"][target].as_str().unwrap();
        assert_eq!(
            read(source).unwrap().main.code,
            [
                Instruction::PrintErrorText("Goodbye, World!\n".into()),
                Instruction::ReturnNothing,
            ],
            "{target}"
        );
        let result = check_equivalence(
            &Translator::new(),
            (mixed, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{target}: {:?}", result.differences);
        let error = read(&source.replace(count, invalid)).unwrap_err();
        assert!(
            error
                .to_string()
                .contains("invalid standard error byte range"),
            "{error}"
        );
        if target == "arm64" {
            let error = read(&source.replace(":lo12:farewell", ":lo12:other")).unwrap_err();
            assert!(
                error
                    .to_string()
                    .contains("invalid standard error byte range"),
                "{error}"
            );
        } else {
            let generated = translate(mixed, "javascript", target);
            let align = if target == "nasm" {
                "and rsp, -16"
            } else {
                "andq $-16, %rsp"
            };
            assert!(
                read(&generated.replacen(align, "nop", 1)).is_err(),
                "{target}"
            );
        }
    }
}

#[test]
fn lifts_independent_llvm_entry_points_and_utf8_puts_calls() {
    let hello = include_str!("../../examples/rosetta/hello-world/hello.ll");
    let puts = include_str!("../../experiments/issue-57-session/llvm-puts-unicode.ll");
    let empty: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/96.json")).unwrap();
    assert_eq!(
        translate(hello, "llvm", "javascript"),
        "console.log(\"Hello world!\");\n"
    );
    assert_eq!(
        translate(puts, "llvm", "javascript"),
        "console.log(\"café\");\n"
    );
    assert_eq!(
        read_llvm(empty["sources"]["llvm"].as_str().unwrap())
            .unwrap()
            .main
            .code,
        [Instruction::ReturnNothing]
    );
    for (needle, replacement) in [
        ("private constant", "private global"),
        ("[13 x i8]", "[12 x i8]"),
        (r"\00", " "),
        (r"\C3", r"\FF"),
        ("declare i32 @puts(ptr)", ""),
        ("call i32 @puts", "%result = call i32 @puts"),
    ] {
        let error = read_llvm(&puts.replacen(needle, replacement, 1)).unwrap_err();
        assert!(
            error.to_string().contains("Cannot read llvm line"),
            "{error}"
        );
    }
}

#[test]
fn lifts_an_independent_gnu_assembly_puts_call_from_read_only_utf8_data() {
    let hello = include_str!("../../examples/rosetta/hello-world/hello.s");
    let puts = include_str!("../../experiments/issue-57-session/gas-puts-unicode.s");
    let empty: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/96.json")).unwrap();
    assert_eq!(
        translate(hello, "gas", "javascript"),
        "console.log(\"Hello world!\");\n"
    );
    assert_eq!(
        translate(puts, "gas", "javascript"),
        "console.log(\"café\");\n"
    );
    assert_eq!(
        read_gas(empty["sources"]["gas"].as_str().unwrap())
            .unwrap()
            .main
            .code,
        [Instruction::ReturnNothing]
    );
    for (needle, replacement) in [
        (".section .rodata", ".data"),
        ("café", r"caf\377"),
        ("greeting(%rip)", "missing(%rip)"),
        ("main:", "unrelated:"),
        (".size main, .-main", ""),
    ] {
        let error = read_gas(&puts.replacen(needle, replacement, 1)).unwrap_err();
        assert!(
            error.to_string().contains("Cannot read gas line"),
            "{error}"
        );
    }
}

#[test]
fn lifts_native_framed_arm64_puts_calls_and_a_leaf_main() {
    let hello = include_str!("../../examples/rosetta/hello-world/hello.arm64");
    let leaf = include_str!("../../examples/rosetta/empty/empty.arm64");
    let puts = include_str!("../../experiments/issue-57-session/arm64-puts.arm64");
    assert_eq!(
        read_arm64(leaf).unwrap().main.code,
        [Instruction::ReturnNothing]
    );
    assert_eq!(
        translate(hello, "arm64", "javascript"),
        "console.log(\"Hello world!\");\n"
    );
    assert_eq!(
        translate(puts, "arm64", "javascript"),
        "console.log(\"café 🌍\");\nconsole.log(\"again\");\n"
    );
    for (needle, replacement) in [
        (":lo12:greeting", ":lo12:suffix"),
        (".section .rodata", ".data"),
        (r"\303\251", r"\377"),
        (".text", ".text\n.set puts, main"),
        ("ldp x29, x30, [sp], #16", ""),
        ("mov w0, #0", "mov w0, #1"),
        (
            "    ret\n",
            "    ret\n    mov w0, #0\n    ldp x29, x30, [sp], #16\n    ret\n",
        ),
    ] {
        let error = read_arm64(&puts.replacen(needle, replacement, 1)).unwrap_err();
        assert!(
            error.to_string().contains("Cannot read arm64 line"),
            "{error}"
        );
    }
}

#[test]
fn lifts_a_macro_free_nasm_entry_point_and_direct_puts_calls() {
    let hello = include_str!("../../examples/rosetta/hello-world/hello.asm");
    let puts = include_str!("../../experiments/issue-57-session/nasm-puts-unicode.asm");
    let empty = include_str!("../../examples/rosetta/empty/empty.asm");
    assert_eq!(
        translate(hello, "nasm", "javascript"),
        "console.log(\"Hello world!\");\n"
    );
    assert_eq!(
        translate(puts, "nasm", "javascript"),
        "console.log(\"café, world\");\n"
    );
    assert_eq!(
        read_nasm(empty).unwrap().main.code,
        [Instruction::ReturnNothing]
    );
    for (needle, replacement) in [
        ("section .rodata", "section .data"),
        ("'café,'", "0xff"),
        ("0x00", "256"),
        ("0x00", "1"),
        ("rel message", "rel missing"),
        ("extern puts", ""),
        ("    ret", ""),
    ] {
        let error = read_nasm(&puts.replacen(needle, replacement, 1)).unwrap_err();
        assert!(
            error.to_string().contains("Cannot read nasm line"),
            "{error}"
        );
    }
    let generated = translate("console.log(5);", "javascript", "nasm");
    let error = read_nasm(&generated.replacen("%pop", "", 1)).unwrap_err();
    assert!(
        error.to_string().contains("no %pop for the function"),
        "{error}"
    );
}

#[test]
fn lifts_an_implicit_wat_function_result() {
    let source = r#"(module
  (func $increment (param $value i64) (result i64)
    local.get $value
    i64.const 1
    i64.add
  )
  (func (export "main")
  )
)"#;
    let program = read_wat(source).unwrap();
    assert_eq!(program.functions[0].code.last(), Some(&Instruction::Return));
    assert!(translate(source, "wat", "javascript").contains("return value + 1;"));
}

#[test]
fn lifts_an_independent_wat_export_and_overlays_initial_data() {
    let hello = include_str!("../../examples/rosetta/hello-world/hello.wat");
    let text = include_str!("../../experiments/issue-57-session/wat-static-memory.wat");
    let empty = include_str!("../../examples/rosetta/empty/empty.wat");
    assert_eq!(
        translate(hello, "wat", "javascript"),
        "console.log(\"Hello world!\");\n"
    );
    assert_eq!(
        read_wat(text).unwrap().main.code,
        [
            Instruction::PrintText("café\0!🌍".into()),
            Instruction::PrintNewline,
        ]
    );
    assert!(read_wat(empty).unwrap().main.code.is_empty());
    for (needle, replacement, message) in [
        ("1 1)", "65537)", "unsupported memory declaration"),
        ("const 22)", "const 65535)", "data segment is outside"),
        ("const 11", "const 65536", "static text range is outside"),
        ("(export \"memory\") 1", "1", "static text range is outside"),
        ("i32 i32", "i64 i64", "unknown instruction"),
        (r"\00?", r"\gg?", "invalid or unsupported string escape"),
        ("call $finish", "unreachable", "unknown instruction"),
        ("  )\n)", "", "the function or module is not closed"),
    ] {
        let error = read_wat(&text.replacen(needle, replacement, 1)).unwrap_err();
        assert!(error.to_string().contains(message), "{error}");
    }
    let large_text = text
        .replace("1 1)", "100)")
        .replace("const 11", "const 4194305");
    assert!(
        read_wat(&large_text)
            .unwrap_err()
            .to_string()
            .contains("static text exceeds the supported total size")
    );
}

#[test]
fn reports_code_it_does_not_recognize() {
    let translator = Translator::new();
    for target in DIALECTS {
        assert!(
            translator
                .translate("nonsense", target, "c", Mode::ContextDependent)
                .is_err(),
            "{target}"
        );
    }
    let broken = golden("factorial", "gas").replacen("imulq", "mulqq", 1);
    let error = translator
        .translate(&broken, "gas", "c", Mode::ContextDependent)
        .unwrap_err();
    assert!(
        error.to_string().contains("Cannot read gas line"),
        "{error}"
    );
}

#[test]
fn nested_joins_at_the_advance_of_a_counted_machine_loop() {
    let source = include_str!("../../experiments/issue-57-session/JasminGuardedRange.j");
    let expected = "for (let n = 0; n < 4; n++) { if (n > 0) { if (n < 3) { console.log(n); } } }";
    assert_eq!(
        translate(source, "jvm", "javascript"),
        translate(expected, "javascript", "javascript")
    );
    assert!(
        Translator::new()
            .translate(
                &source.replace("ifle advance", "ifle done"),
                "jvm",
                "javascript",
                Mode::default()
            )
            .is_err()
    );
}

#[test]
fn resolves_wat_text_imports_by_field_and_signature_under_local_aliases() {
    let source = include_str!("../../experiments/issue-57-session/wat-text-aliases.wat");
    let code = read_wat(source).unwrap().main.code;
    assert_eq!(code[0], Instruction::TextValue("hi".into()));
    assert_eq!(code[1], Instruction::TextValue("!".into()));
    assert!(matches!(code[2], Instruction::HostIo(op) if op.name() == "join_text"));
    assert_eq!(code[3], Instruction::PrintTextValue);
    assert_eq!(code[4], Instruction::PrintNewline);
    for (before, after) in [
        ("(param i64 i64)", "(param i64 i32)"),
        ("(param i32 i32)", "(param i32 i64)"),
        ("\"print_text_value\"", "\"unknown\""),
        ("$write", "$join"),
        ("call $join", "call $ut.join_text"),
    ] {
        assert!(read_wat(&source.replacen(before, after, 1)).is_err());
    }
}

#[test]
fn wraps_portable_i64_operands_to_signed_low_words() {
    let source = include_bytes!("../../examples/programs/binary/wasm-wrap.wasm");
    let result = check_binary_equivalence(
        &Translator::new(),
        (source, "wasm"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let mut invalid = source.to_vec();
    let at = invalid
        .windows(3)
        .position(|code| code == [0x42, 0, 0xa7])
        .unwrap();
    invalid[at] = 0x41;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .to_string()
            .contains("expected")
    );
}

#[test]
fn escapes_jasmin_keywords_in_local_variable_declarations() {
    let translator = Translator::new();
    for name in ["offset", "stack", "locals", "bridge", "visible", "offsets"] {
        let source = format!("const {name} = 7;\nconsole.log({name});\n");
        let jvm = translator
            .translate(&source, "javascript", "jvm", Mode::default())
            .unwrap();
        let suffix = if name == "offsets" { "" } else { "_" };
        assert!(
            jvm.contains(&format!(".var 1 is {name}{suffix} J")),
            "{jvm}"
        );
        let recovered = translator
            .translate(&jvm, "jvm", "javascript", Mode::default())
            .unwrap();
        assert_eq!(recovered, source);
    }
}

#[test]
fn quotes_ilasm_keywords_and_opcodes_without_changing_program_names() {
    let translator = Translator::new();
    for name in ["variant", "value", "bytearray", "nop", "brnull", "variants"] {
        let source = format!("const {name} = 7;\nconsole.log({name});\n");
        let cil = translator
            .translate(&source, "javascript", "cil", Mode::default())
            .unwrap();
        let slot = if name == "variants" {
            name.to_owned()
        } else {
            format!("'{name}'")
        };
        assert!(
            cil.contains(&format!(".locals init (int64 {slot})")),
            "{cil}"
        );
        let recovered = translator
            .translate(&cil, "cil", "javascript", Mode::default())
            .unwrap();
        assert_eq!(recovered, source);
    }
    let source = "function add(variant) {\n    return variant + 1;\n}\n\nconsole.log(add(4));\n";
    let cil = translator
        .translate(source, "javascript", "cil", Mode::default())
        .unwrap();
    assert!(cil.contains("static int64 Add(int64 'variant')"), "{cil}");
    assert!(cil.contains("call int64 Program::Add(int64)"), "{cil}");
    let quoted = cil.replace("Add(", "'add'(");
    let recovered = translator
        .translate(&quoted, "cil", "javascript", Mode::default())
        .unwrap();
    assert_eq!(recovered, source);
    let recovered = translator
        .translate(&cil, "cil", "javascript", Mode::default())
        .unwrap();
    assert_eq!(recovered, source);
}

#[test]
fn lifts_only_checked_binary_worker_dispatchers() {
    let mut input = include_bytes!("../../examples/programs/binary/wasm-workers.wasm").to_vec();
    let translator = Translator::new();
    let output = translator
        .translate_wasm(&input, "wat", Options::default())
        .unwrap();
    assert!(output.contains("ut_worker_dispatch"));
    let tag = input
        .windows(5)
        .position(|part| part == [0x20, 0, 0x42, 1, 0x52])
        .unwrap();
    input[tag + 3] = 0;
    assert!(translator.to_meta_wasm(&input).is_err());
}

#[path = "machine_dialects/power.rs"]
mod power;

#[path = "machine_dialects/booleans.rs"]
mod booleans;

#[path = "machine_dialects/random.rs"]
mod random;
