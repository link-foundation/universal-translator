//! Machine targets: x86-64 assembly (NASM, System V, libc printf), CIL
//! (ILAsm for .NET) and JVM bytecode (Jasmin); the GNU as, ARM64, LLVM IR and
//! WebAssembly text writers live in modules of their own. Each writer spells the stack
//! machine code from the lowering; the target descriptions live with the
//! language descriptions, where the context rules read them.

use crate::emission_map::{SourceLines, active_instruction};
use std::collections::HashMap;

use super::lowering::{
    Instruction, LoweredProgram, Procedure, lower_for_target, require_platform_io,
};
use super::machine_assembly::{write_arm64, write_gas};
use super::machine_llvm::write_llvm;
use super::machine_managed_io::{CIL_ERROR_STREAM, ManagedAbi, cil_write_error};
use super::machine_native_io::{self, NativeAbi};
use super::machine_reals::{
    floating_operator, managed_runtime, native_runtime, opposite, real_bits, real_literal,
    type_comment, uses, x86_jump,
};
use super::machine_shared::{comments, creates_arrays};
use super::machine_stack_arguments::REGISTERS;
use super::machine_wasm::write_wat;
use crate::meta::GrammarError;
use crate::meta::{Node, format_number};

type Result<T> = std::result::Result<T, GrammarError>;

fn is_label(line: &str) -> bool {
    line.strip_suffix(':').is_some_and(|name| {
        !name.is_empty() && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
    })
}

// ---------------------------------------------------------------------------
// x86-64 NASM, Linux System V calling convention.
// ---------------------------------------------------------------------------

/// Printable ASCII runs stay readable; other bytes are written as numbers.
fn nasm_text(text: &str) -> String {
    let mut parts: Vec<String> = Vec::new();
    let mut last_is_text = false;
    for byte in text.bytes() {
        let printable = (0x20..0x7f).contains(&byte) && byte != b'"';
        if printable && last_is_text {
            if let Some(last) = parts.last_mut() {
                last.insert(last.len() - 1, byte as char);
            }
        } else if printable {
            parts.push(format!("\"{}\"", byte as char));
        } else {
            parts.push(byte.to_string());
        }
        last_is_text = printable;
    }
    parts.join(", ")
}

fn nasm_jump(relation: &str) -> &'static str {
    match relation {
        "equal" => "je",
        "notEqual" => "jne",
        "less" => "jl",
        "lessOrEqual" => "jle",
        "greater" => "jg",
        _ => "jge",
    }
}

fn nasm_arithmetic(operation: &str) -> &'static [&'static str] {
    match operation {
        "add" => &["add rax, rcx"],
        "subtract" => &["sub rax, rcx"],
        "multiply" => &["imul rax, rcx"],
        "divide" => &["cqo", "idiv rcx"],
        _ => &["cqo", "idiv rcx", "mov rax, rdx"],
    }
}

fn nasm_procedure(
    item: &Procedure,
    calls: &HashMap<String, bool>,
    texts: &mut Vec<String>,
    initialize_arguments: bool,
) -> Result<SourceLines> {
    // Each procedure names its stack slots with context-local macros, such
    // as "%$remainder", so the names cannot clash with labels or procedures.
    let offset = |slot: usize| format!("%${}", item.slot_names[slot]);
    let frame = item.slot_count.div_ceil(2) * 16;
    let mut lines: SourceLines = comments(";", &item.comments, "");
    lines.push(format!("{}:", item.name));
    let mut body: SourceLines = vec![format!("%push {}", item.name)].into();
    body.extend(
        item.slot_names
            .iter()
            .enumerate()
            .map(|(slot, name)| format!("%define %${name} qword [rbp - {}]", 8 * (slot + 1))),
    );
    body.extend(["push rbp", "mov rbp, rsp"].map(String::from));
    if frame != 0 {
        body.push(format!("sub rsp, {frame}"));
    }
    for (index, register) in REGISTERS.iter().enumerate().take(item.parameter_count) {
        body.push(format!("mov {}, {register}", offset(index)));
    }
    for (index, name) in item
        .slot_names
        .iter()
        .enumerate()
        .take(item.parameter_count)
        .skip(REGISTERS.len())
    {
        body.extend(NativeAbi::Nasm.stack_parameter(index, name, frame));
    }
    if item.name == "main" && initialize_arguments {
        body.push(NativeAbi::Nasm.entry());
    }
    body.extend(type_comment(item, ";", false));
    for instruction in &item.code {
        let _origin = active_instruction(instruction);
        match instruction {
            Instruction::PrintTextValue
            | Instruction::TextValue(_)
            | Instruction::HostIo(_)
            | Instruction::PrintErrorText(_) => {
                body.extend(NativeAbi::Nasm.emit(instruction, texts));
            }
            Instruction::Comment(text) => {
                body.extend(comments(";", std::slice::from_ref(text), ""))
            }
            Instruction::Push(value) => {
                if value.abs() < 2f64.powi(31) {
                    body.push(format!("push {}", format_number(*value)));
                } else {
                    body.push(format!("mov rax, {}", format_number(*value)));
                    body.push("push rax".into());
                }
            }
            Instruction::PushReal(value) => {
                body.extend([format!("mov rax, {}", real_bits(*value)), "push rax".into()])
            }
            Instruction::ToReal => body.extend(
                [
                    "pop rax",
                    "cvtsi2sd xmm0, rax",
                    "movq rax, xmm0",
                    "push rax",
                ]
                .map(String::from),
            ),
            Instruction::RealArithmetic(operation) => {
                body.extend(
                    ["pop rcx", "pop rax", "movq xmm0, rax", "movq xmm1, rcx"].map(String::from),
                );
                if *operation == "remainder" {
                    body.extend(
                        [
                            "mov r11, rsp",
                            "and rsp, -16",
                            "push r11",
                            "sub rsp, 8",
                            "call ut_real_remainder",
                            "mov rsp, [rsp + 8]",
                        ]
                        .map(String::from),
                    );
                } else {
                    body.push(format!("{}sd xmm0, xmm1", floating_operator(operation)));
                }
                body.extend(["movq rax, xmm0", "push rax"].map(String::from));
            }
            Instruction::RealNegate => body.push("btc qword [rsp], 63".into()),
            Instruction::CompareRealJump(relation, label, when) => {
                body.extend(
                    [
                        "pop rcx",
                        "pop rax",
                        "movq xmm0, rax",
                        "movq xmm1, rcx",
                        "ucomisd xmm0, xmm1",
                    ]
                    .map(String::from),
                );
                body.extend(x86_jump(relation, &format!(".{label}"), *when, false));
            }
            Instruction::PrintReal => {
                body.extend(["pop rax", "movq xmm0, rax", "call ut_print_real"].map(String::from))
            }
            Instruction::Load(slot) => body.push(format!("push {}", offset(*slot))),
            Instruction::Store(slot) => {
                body.push("pop rax".into());
                body.push(format!("mov {}, rax", offset(*slot)));
            }
            Instruction::Pop | Instruction::PopArray => body.push("add rsp, 8".into()),
            Instruction::Arithmetic(operation) => {
                body.push("pop rcx".into());
                body.push("pop rax".into());
                body.extend(
                    nasm_arithmetic(operation)
                        .iter()
                        .map(|line| (*line).to_owned()),
                );
                body.push("push rax".into());
            }
            Instruction::Negate => body.push("neg qword [rsp]".into()),
            Instruction::Label(name) => body.push(format!(".{name}:")),
            Instruction::Jump(name) => body.push(format!("jmp .{name}")),
            Instruction::CompareJump(relation, name) => {
                body.push("pop rcx".into());
                body.push("pop rax".into());
                body.push("cmp rax, rcx".into());
                body.push(format!("{} .{name}", nasm_jump(relation)));
            }
            Instruction::Call(name, count) => {
                if *count > REGISTERS.len() {
                    body.extend(NativeAbi::Nasm.stack_call(name, *count));
                } else {
                    for register in REGISTERS.iter().take(*count).rev() {
                        body.push(format!("pop {register}"));
                    }
                    body.push(format!("call {name}"));
                }
                if calls.get(name).copied().unwrap_or(false) {
                    body.push("push rax".into());
                }
            }
            Instruction::Return => {
                body.extend(["pop rax", "leave", "ret"].map(String::from));
            }
            Instruction::Trap => body.push("ud2".into()),
            Instruction::ReturnNothing => {
                if item.name == "main" {
                    body.push("xor eax, eax".into());
                }
                body.extend(["leave", "ret"].map(String::from));
            }
            Instruction::PrintInteger => {
                body.extend(["pop rdi", "call print_integer"].map(String::from));
            }
            Instruction::PrintText(text) => {
                let index = match texts.iter().position(|known| known == text) {
                    Some(index) => index,
                    None => {
                        texts.push(text.clone());
                        texts.len() - 1
                    }
                };
                body.push(format!("lea rdi, [text_{index}]"));
                body.push("call print_text".into());
            }
            Instruction::PrintNewline => body.push("call print_newline".into()),
            // An array is a pointer to its first element, with its length
            // stored in the eight bytes before it.
            Instruction::NewArray | Instruction::NewRealArray => {
                body.extend(["pop rsi", "pop rdi", "call new_array", "push rax"].map(String::from))
            }
            Instruction::Dup => body.push("push qword [rsp]".into()),
            Instruction::ElementIndex => {}
            Instruction::LoadElement | Instruction::LoadRealElement => {
                body.extend(["pop rcx", "pop rax", "push qword [rax + rcx * 8]"].map(String::from))
            }
            Instruction::StoreElement | Instruction::StoreRealElement => body.extend(
                ["pop rdx", "pop rcx", "pop rax", "mov [rax + rcx * 8], rdx"].map(String::from),
            ),
            Instruction::ArrayLength => {
                body.extend(["pop rax", "push qword [rax - 8]"].map(String::from))
            }
        }
    }
    body.push("%pop".into());
    lines.extend(body.map_text(|line| {
        if line.starts_with('.') || line.starts_with(';') {
            line
        } else {
            format!("    {line}")
        }
    }));
    Ok(lines)
}

fn nasm_helper(name: &str, format: &str, load: &[&str]) -> Vec<String> {
    let mut lines = vec![
        format!("{name}:"),
        "    push rbp".into(),
        "    mov rbp, rsp".into(),
        "    and rsp, -16".into(),
    ];
    lines.extend(load.iter().map(|line| format!("    {line}")));
    lines.extend([
        format!("    lea rdi, [{format}]"),
        "    xor eax, eax".into(),
        "    call printf wrt ..plt".into(),
        "    leave".into(),
        "    ret".into(),
    ]);
    lines
}

/// new_array(length, fill): malloc room for the length and the elements,
/// then fill them. The memory lives until the program ends.
const NASM_NEW_ARRAY: [&str; 22] = [
    "new_array:",
    "    push rbp",
    "    mov rbp, rsp",
    "    and rsp, -16",
    "    push rdi",
    "    push rsi",
    "    lea rdi, [rdi * 8 + 8]",
    "    call malloc wrt ..plt",
    "    pop rsi",
    "    pop rdi",
    "    mov [rax], rdi",
    "    add rax, 8",
    "    xor ecx, ecx",
    ".fill:",
    "    cmp rcx, rdi",
    "    jge .done",
    "    mov [rax + rcx * 8], rsi",
    "    inc rcx",
    "    jmp .fill",
    ".done:",
    "    leave",
    "    ret",
];

fn write_nasm(program: &LoweredProgram) -> Result<String> {
    let arrays = creates_arrays(program);
    let mut texts = Vec::new();
    let returns: HashMap<String, bool> = program
        .functions
        .iter()
        .map(|item| (item.name.clone(), item.returns))
        .collect();
    let mut procedures = Vec::new();
    let host = machine_native_io::calls(program, "nasm");
    for item in program.functions.iter().chain([&program.main]) {
        procedures.push(nasm_procedure(
            item,
            &returns,
            &mut texts,
            host.contains("start"),
        )?);
    }
    let mut lines: SourceLines = comments(";", &program.comments, "");
    if !program.comments.is_empty() {
        lines.push(String::new());
    }
    lines.push("default rel".into());
    lines.push("extern printf".into());
    lines.extend(
        host.iter()
            .map(|name| format!("extern {}", machine_native_io::symbol(name))),
    );
    if arrays {
        lines.push("extern malloc".into());
    }
    lines.extend(
        [
            "global main",
            "",
            if host.contains("print_error_text") {
                "section .rodata"
            } else {
                "section .data"
            },
            "integer_format: db \"%lld\", 0",
            "text_format: db \"%s\", 0",
            "newline_format: db 10, 0",
        ]
        .map(String::from),
    );
    for (index, text) in texts.iter().enumerate() {
        let bytes = if text.is_empty() {
            r#""""#.to_owned()
        } else {
            nasm_text(text)
        };
        lines.push(format!("text_{index}: db {bytes}, 0"));
    }
    lines.push(String::new());
    lines.push("section .text".into());
    for procedure in procedures {
        lines.extend(procedure);
        lines.push(String::new());
    }
    if arrays {
        lines.extend(NASM_NEW_ARRAY.map(String::from));
        lines.push(String::new());
    }
    lines.extend(NativeAbi::Nasm.bridges(&host));
    lines.extend(nasm_helper(
        "print_integer",
        "integer_format",
        &["mov rsi, rdi"],
    ));
    lines.push(String::new());
    lines.extend(nasm_helper("print_text", "text_format", &["mov rsi, rdi"]));
    lines.push(String::new());
    lines.extend(nasm_helper("print_newline", "newline_format", &[]));
    lines.push(String::new());
    lines.extend(native_runtime(program, "nasm"));
    lines.push("section .note.GNU-stack noalloc noexec nowrite progbits".into());
    lines.push(String::new());
    Ok(lines.render_ending("nasm", ""))
}

// ---------------------------------------------------------------------------
// CIL as ILAsm source for .NET.
// ---------------------------------------------------------------------------

fn cil_jump(relation: &str) -> &'static str {
    match relation {
        "equal" => "beq",
        "notEqual" => "bne.un",
        "less" => "blt",
        "lessOrEqual" => "ble",
        "greater" => "bgt",
        _ => "bge",
    }
}

fn cil_arithmetic(operation: &str) -> &'static str {
    match operation {
        "add" => "add",
        "subtract" => "sub",
        "multiply" => "mul",
        "divide" => "div",
        _ => "rem",
    }
}

fn cil_text(text: &str) -> String {
    if text.chars().all(|c| (' '..='~').contains(&c)) {
        return format!("\"{}\"", text.replace('\\', "\\\\").replace('"', "\\\""));
    }
    let hex: Vec<String> = text
        .encode_utf16()
        .flat_map(|unit| [unit & 0xff, unit >> 8])
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!("bytearray ({})", hex.join(" "))
}

fn cil_type(kind: &str) -> &'static str {
    match kind {
        "real" => "float64",
        "array" | "array<text>" => "int64[]",
        "array<real>" => "float64[]",
        _ => "int64",
    }
}

fn jvm_type(kind: &str) -> &'static str {
    match kind {
        "real" => "D",
        "array" | "array<text>" => "[J",
        "array<real>" => "[D",
        _ => "J",
    }
}

// JVM method arguments use one local slot for a reference and two for J or D.
pub(crate) fn jvm_parameter_layout<'a>(
    descriptors: impl IntoIterator<Item = &'a str>,
    base: usize,
) -> (Vec<usize>, usize) {
    let mut locals_base = base;
    let slots = descriptors
        .into_iter()
        .map(|kind| {
            let index = locals_base;
            locals_base += if kind.starts_with('[') { 1 } else { 2 };
            index
        })
        .collect();
    (slots, locals_base)
}

fn cil_result(item: &Procedure) -> &'static str {
    if item.returns {
        cil_type(&item.return_type)
    } else {
        "void"
    }
}

fn cil_real_jump(relation: &str, label: &str, when: bool) -> String {
    let opcode = cil_jump(if when { relation } else { opposite(relation) });
    let suffix = if !when && matches!(opcode, "blt" | "ble" | "bgt" | "bge") {
        ".un"
    } else {
        ""
    };
    format!("{opcode}{suffix} {label}")
}

fn cil_name(name: &str) -> String {
    static WORDS: std::sync::LazyLock<Vec<&str>> = std::sync::LazyLock::new(|| {
        serde_json::from_str(include_str!("../../../data/runtime/cil-words.json"))
            .expect("pinned ILAsm vocabulary")
    });
    if WORDS.binary_search(&name).is_ok() {
        format!("'{name}'")
    } else {
        name.to_owned()
    }
}

pub(super) const CIL_EXIT: [&str; 3] = [
    "conv.i4",
    "call void [System.Runtime]System.Environment::Exit(int32)",
    "ret",
];

pub(super) const JVM_EXIT: [&str; 3] = ["l2i", "invokestatic java/lang/System/exit(I)V", "return"];

fn cil_method(
    item: &Procedure,
    signatures: &HashMap<String, String>,
    initialize_arguments: bool,
) -> SourceLines {
    let is_main = item.name == "main";
    let name = if is_main {
        "Main".to_owned()
    } else {
        cil_name(&item.name)
    };
    let host_entry = is_main && initialize_arguments;
    let slots: Vec<String> = item
        .slot_names
        .iter()
        .enumerate()
        .map(|(slot, name)| {
            let name = cil_name(name);
            format!("{} {name}", cil_type(&item.slot_types[slot]))
        })
        .collect();
    let locals = &slots[item.parameter_count..];
    let access = |slot: usize, argument: &str, local: &str| {
        if slot < item.parameter_count {
            format!("{argument} {slot}")
        } else {
            format!("{local} {}", slot - item.parameter_count)
        }
    };
    let mut body = SourceLines::default();
    if is_main {
        body.push(".entrypoint".into());
    }
    let minimum_depth = if item
        .code
        .iter()
        .any(|instruction| matches!(instruction, Instruction::PrintErrorText(_)))
    {
        2
    } else {
        1
    };
    body.push(format!(".maxstack {}", item.max_depth.max(minimum_depth)));
    if !locals.is_empty() {
        body.push(format!(".locals init ({})", locals.join(", ")));
    }
    body.extend(type_comment(item, "//", true));
    if host_entry {
        body.extend(ManagedAbi::Cil.entry());
    }
    for instruction in &item.code {
        let _origin = active_instruction(instruction);
        match instruction {
            Instruction::TextValue(text) => body.extend([
                format!("ldstr {}", cil_text(text)),
                ManagedAbi::Cil.call("text_value"),
            ]),
            Instruction::PrintTextValue => body.push(ManagedAbi::Cil.call("print_text_value")),
            Instruction::PrintErrorText(text) => body.extend([
                CIL_ERROR_STREAM.into(),
                format!("ldstr {}", cil_text(text)),
                cil_write_error("Write"),
            ]),
            Instruction::HostIo(operation) => body.push(ManagedAbi::Cil.call(operation.name())),
            Instruction::Trap => body.extend(["ldnull", "throw"].map(String::from)),
            Instruction::Comment(text) => {
                body.extend(comments("//", std::slice::from_ref(text), ""))
            }
            Instruction::Push(value) => body.push(format!("ldc.i8 {}", format_number(*value))),
            Instruction::PushReal(value) => body.push(format!("ldc.r8 {}", real_literal(*value))),
            Instruction::ToReal => body.push("conv.r8".into()),
            Instruction::RealArithmetic(operation) => body.push(cil_arithmetic(operation).into()),
            Instruction::RealNegate => body.push("neg".into()),
            Instruction::CompareRealJump(relation, label, when) => {
                body.push(cil_real_jump(relation, label, *when))
            }
            Instruction::PrintReal => body.push("call void Program::PrintReal(float64)".into()),
            Instruction::NewRealArray => {
                body.push("call float64[] Program::NewRealArray(int64, float64)".into())
            }
            Instruction::LoadRealElement => body.push("ldelem.r8".into()),
            Instruction::StoreRealElement => body.push("stelem.r8".into()),
            Instruction::Load(slot) => body.push(access(*slot, "ldarg", "ldloc")),
            Instruction::Store(slot) => body.push(access(*slot, "starg", "stloc")),
            Instruction::Pop | Instruction::PopArray => body.push("pop".into()),
            Instruction::Arithmetic(operation) => body.push(cil_arithmetic(operation).into()),
            Instruction::Negate => body.push("neg".into()),
            Instruction::Label(label) => body.push(format!("{label}:")),
            Instruction::Jump(label) => body.push(format!("br {label}")),
            Instruction::CompareJump(relation, label) => {
                body.push(format!("{} {label}", cil_jump(relation)));
            }
            Instruction::Call(callee, _) => body.push(format!(
                "call {}",
                signatures.get(callee).map_or("undefined", String::as_str)
            )),
            Instruction::Return if is_main && !item.returns => {
                body.extend(CIL_EXIT.map(String::from))
            }
            Instruction::Return | Instruction::ReturnNothing => body.push("ret".into()),
            Instruction::PrintInteger => {
                body.push("call void [System.Console]System.Console::Write(int64)".into());
            }
            Instruction::PrintText(text) => {
                body.push(format!("ldstr {}", cil_text(text)));
                body.push("call void [System.Console]System.Console::Write(string)".into());
            }
            Instruction::PrintNewline => {
                body.push("call void [System.Console]System.Console::WriteLine()".into());
            }
            Instruction::NewArray => {
                body.push(format!(
                    "call int64[] Program::{CIL_NEW_ARRAY}(int64, int64)"
                ));
            }
            Instruction::Dup => body.push("dup".into()),
            Instruction::ElementIndex => body.push("conv.ovf.i".into()),
            Instruction::LoadElement => body.push("ldelem.i8".into()),
            Instruction::StoreElement => body.push("stelem.i8".into()),
            Instruction::ArrayLength => body.extend(["ldlen", "conv.i8"].map(String::from)),
        }
    }
    // Even unreachable branches must target an instruction inside the method.
    if matches!(item.code.last(), Some(Instruction::Label(_))) {
        body.extend(["ldnull", "throw", "// @join-trap"].map(String::from));
    }
    let mut lines: SourceLines = comments("//", &item.comments, "    ");
    lines.push(format!(
        "    .method public static {} {name}({}) cil managed",
        cil_result(item),
        if host_entry {
            "string[] args".into()
        } else {
            slots[..item.parameter_count].join(", ")
        }
    ));
    lines.push("    {".into());
    lines.extend(body.map_text(|line| {
        if is_label(&line) {
            format!("      {line}")
        } else {
            format!("        {line}")
        }
    }));
    lines.push("    }".into());
    lines
}

const FRAMEWORK_KEY: &str = "(B0 3F 5F 7F 11 D5 0A 3A)";

/// NewArray(length, fill): a new array filled by Array.Fill.
const CIL_NEW_ARRAY: &str = "NewArray";

fn cil_new_array_method() -> Vec<String> {
    let mut lines = vec![
        String::new(),
        format!(
            "    .method private static int64[] {CIL_NEW_ARRAY}(int64 length, int64 fill) cil managed"
        ),
    ];
    lines.extend(
        [
            "    {",
            "        .maxstack 3",
            "        ldarg 0",
            "        conv.ovf.i",
            "        newarr [System.Runtime]System.Int64",
            "        dup",
            "        ldarg 1",
            "        call void [System.Runtime]System.Array::Fill<int64>(!!0[], !!0)",
            "        ret",
            "    }",
        ]
        .map(String::from),
    );
    lines
}

fn write_cil(program: &LoweredProgram) -> String {
    let host = machine_native_io::calls(program, "cil");
    let signatures: HashMap<String, String> = program
        .functions
        .iter()
        .map(|item| {
            let signature = format!(
                "{} Program::{}({})",
                cil_result(item),
                cil_name(&item.name),
                item.slot_types
                    .iter()
                    .take(item.parameter_count)
                    .map(|kind| cil_type(kind))
                    .collect::<Vec<_>>()
                    .join(", ")
            );
            (item.name.clone(), signature)
        })
        .collect();
    let mut lines: SourceLines = comments("//", &program.comments, "");
    if !program.comments.is_empty() {
        lines.push(String::new());
    }
    lines.push(format!(
        ".assembly extern System.Runtime {{ .publickeytoken = {FRAMEWORK_KEY} .ver 4:0:0:0 }}"
    ));
    lines.push(format!(
        ".assembly extern System.Console {{ .publickeytoken = {FRAMEWORK_KEY} .ver 4:0:0:0 }}"
    ));
    if !host.is_empty() {
        lines.push(".assembly extern MachineHostIO { }".into());
    }
    lines.extend(
        [
            ".assembly Program { }",
            "",
            ".class public abstract sealed auto ansi Program",
            "  extends [System.Runtime]System.Object",
            "{",
        ]
        .map(String::from),
    );
    for (index, item) in program.functions.iter().chain([&program.main]).enumerate() {
        if index != 0 {
            lines.push(String::new());
        }
        lines.extend(cil_method(item, &signatures, host.contains("start")));
    }
    if uses(program, &Instruction::NewArray) {
        lines.extend(cil_new_array_method());
    }
    if uses(program, &Instruction::NewRealArray) {
        lines.extend(cil_new_array_method().into_iter().map(|line| {
            line.replace(
                "int64[] NewArray(int64 length, int64 fill)",
                "float64[] NewRealArray(int64 length, float64 fill)",
            )
            .replace("System.Int64", "System.Double")
            .replace("Fill<int64>", "Fill<float64>")
        }));
    }
    if uses(program, &Instruction::PrintReal) {
        lines.push(String::new());
        lines.extend(managed_runtime("cil"));
    }
    lines.push("}".into());
    lines.push(String::new());
    lines.render_ending("cil", "")
}

// ---------------------------------------------------------------------------
// JVM bytecode as Jasmin source. Longs take two local slots.
// ---------------------------------------------------------------------------

fn jvm_jump(relation: &str) -> &'static str {
    match relation {
        "equal" => "ifeq",
        "notEqual" => "ifne",
        "less" => "iflt",
        "lessOrEqual" => "ifle",
        "greater" => "ifgt",
        _ => "ifge",
    }
}

fn jvm_arithmetic(operation: &str) -> &'static str {
    match operation {
        "add" => "ladd",
        "subtract" => "lsub",
        "multiply" => "lmul",
        "divide" => "ldiv",
        _ => "lrem",
    }
}

const PRINT_STREAM: &str = "java/lang/System/out Ljava/io/PrintStream;";

fn jvm_text(text: &str) -> String {
    let mut out = String::from("\"");
    for character in text.chars() {
        if character == '"' || character == '\\' {
            out.push('\\');
            out.push(character);
        } else if (' '..='~').contains(&character) {
            out.push(character);
        } else {
            let mut units = [0u16; 2];
            for unit in character.encode_utf16(&mut units) {
                out.push_str(&format!("\\u{unit:04x}"));
            }
        }
    }
    out.push('"');
    out
}

/// Jasmin reads these words as instructions or keywords, so a variable named
/// like one (swap, pop, new) is written with a trailing underscore, which the
/// reader removes again.
const JASMIN_WORDS: &str = "
    aaload aastore abstract aconst_null aload aload_0 aload_1 aload_2 aload_3 anewarray
    annotation areturn arraylength astore astore_0 astore_1 astore_2 astore_3 athrow baload
    bastore bipush breakpoint caload castore checkcast d2f d2i d2l dadd daload dastore dcmpg
    dcmpl dconst_0 dconst_1 ddiv default dload dload_0 dload_1 dload_2 dload_3 dmul dneg drem
    dreturn dstore dstore_0 dstore_1 dstore_2 dstore_3 dsub dup dup2 dup2_x1 dup2_x2 dup_x1
    dup_x2 enum f2d f2i f2l fadd faload fastore fcmpg fcmpl fconst_0 fconst_1 fconst_2 fdiv
    final fload fload_0 fload_1 fload_2 fload_3 fmul fneg frem freturn from fstore fstore_0
    fstore_1 fstore_2 fstore_3 fsub getfield getstatic goto goto_w i2b i2c i2d i2f i2l i2s iadd
    iaload iand iastore iconst_0 iconst_1 iconst_2 iconst_3 iconst_4 iconst_5 iconst_m1 idiv
    if_acmpeq if_acmpne if_icmpeq if_icmpge if_icmpgt if_icmple if_icmplt if_icmpne ifeq ifge
    ifgt ifle iflt ifne ifnonnull ifnull iinc iload iload_0 iload_1 iload_2 iload_3 imul ineg
    instanceof int2byte int2char int2short interface invokedynamic invokeinterface
    invokenonvirtual invokespecial invokestatic invokevirtual ior irem ireturn is ishl ishr
    istore istore_0 istore_1 istore_2 istore_3 isub iushr ixor jsr jsr_w l2d l2f l2i ladd
    laload land lastore lcmp lconst_0 lconst_1 ldc ldc2_w ldc_w ldiv lload lload_0 lload_1
    lload_2 lload_3 lmul lneg lookupswitch lor lrem lreturn lshl lshr lstore lstore_0 lstore_1
    lstore_2 lstore_3 lsub lushr lxor method monitorenter monitorexit multianewarray native new
    newarray nop pop pop2 private public putfield putstatic ret ret_w return saload sastore
    sipush static strictfp swap synchronized tableswitch to using volatile wide
    aload_w astore_w bridge class dload_w dstore_w field fload_w fpstrict
    fstore_w iinc_w iload_w inner invisible invisibleparam istore_w lload_w
    locals lstore_w offset outer protected signature stack synthetic transient
    use varargs visible visibleparam
";

fn is_jasmin_word(name: &str) -> bool {
    JASMIN_WORDS.split_whitespace().any(|word| word == name)
}

fn jasmin_name(name: &str) -> String {
    if is_jasmin_word(name) {
        format!("{name}_")
    } else {
        name.to_owned()
    }
}

pub(crate) fn jasmin_variable(name: &str) -> &str {
    match name.strip_suffix('_') {
        Some(word) if is_jasmin_word(word) => word,
        _ => name,
    }
}

fn jvm_method(
    item: &Procedure,
    descriptors: &HashMap<String, String>,
    initialize_arguments: bool,
) -> SourceLines {
    let is_main = item.name == "main";
    let (slots, locals_base) = jvm_parameter_layout(
        item.slot_types
            .iter()
            .take(item.parameter_count)
            .map(|kind| jvm_type(kind)),
        usize::from(is_main),
    );
    let slot = |index: usize| {
        slots
            .get(index)
            .copied()
            .unwrap_or_else(|| locals_base + 2 * (index - item.parameter_count))
    };
    // Arrays are references, loaded with aload; integers are longs.
    let prefix = |index: usize| match jvm_type(&item.slot_types[index]) {
        "D" => "d",
        "J" => "l",
        _ => "a",
    };
    let mut body: SourceLines = vec![
        format!(".limit stack {}", 2 * item.max_depth + 3),
        format!(".limit locals {}", slot(item.slot_count)),
    ]
    .into();
    body.extend(item.slot_names.iter().enumerate().map(|(index, name)| {
        let kind = jvm_type(&item.slot_types[index]);
        format!(".var {} is {} {kind}", slot(index), jasmin_name(name))
    }));
    body.extend(type_comment(item, ";", true));
    let descriptor = |callee: &str| {
        descriptors
            .get(callee)
            .map_or("undefined", String::as_str)
            .to_owned()
    };
    if is_main && initialize_arguments {
        body.extend(ManagedAbi::Jvm.entry());
    }
    for instruction in &item.code {
        let _origin = active_instruction(instruction);
        match instruction {
            Instruction::TextValue(text) => body.extend([
                format!("ldc {}", jvm_text(text)),
                ManagedAbi::Jvm.call("text_value"),
            ]),
            Instruction::PrintTextValue => body.push(ManagedAbi::Jvm.call("print_text_value")),
            Instruction::HostIo(operation) => body.push(ManagedAbi::Jvm.call(operation.name())),
            Instruction::Trap => body.extend(["aconst_null", "athrow"].map(String::from)),
            Instruction::Comment(text) => {
                body.extend(comments(";", std::slice::from_ref(text), ""))
            }
            Instruction::Push(value) => body.push(format!("ldc2_w {}", format_number(*value))),
            Instruction::PushReal(value) => body.push(format!("ldc2_w {}", real_literal(*value))),
            Instruction::ToReal => body.push("l2d".into()),
            Instruction::RealArithmetic(operation) => {
                body.push(format!("d{}", floating_operator(operation)))
            }
            Instruction::RealNegate => body.push("dneg".into()),
            Instruction::CompareRealJump(relation, label, when) => {
                let compare = if matches!(*relation, "less" | "lessOrEqual") {
                    "dcmpg"
                } else {
                    "dcmpl"
                };
                body.push(compare.into());
                body.push(format!(
                    "{} {label}",
                    jvm_jump(if *when { relation } else { opposite(relation) })
                ));
            }
            Instruction::PrintReal => body.push("invokestatic Program/printReal(D)V".into()),
            Instruction::NewRealArray => {
                body.push("invokestatic Program/newRealArray(JD)[D".into())
            }
            Instruction::LoadRealElement => body.push("daload".into()),
            Instruction::StoreRealElement => body.push("dastore".into()),
            Instruction::Load(index) => {
                body.push(format!("{}load {}", prefix(*index), slot(*index)));
            }
            Instruction::Store(index) => {
                body.push(format!("{}store {}", prefix(*index), slot(*index)));
            }
            Instruction::Pop => body.push("pop2".into()),
            Instruction::PopArray => body.push("pop".into()),
            Instruction::Arithmetic(operation) => body.push(jvm_arithmetic(operation).into()),
            Instruction::Negate => body.push("lneg".into()),
            Instruction::Label(label) => body.push(format!("{label}:")),
            Instruction::Jump(label) => body.push(format!("goto {label}")),
            Instruction::CompareJump(relation, label) => {
                body.push("lcmp".into());
                body.push(format!("{} {label}", jvm_jump(relation)));
            }
            Instruction::Call(callee, _) => {
                body.push(format!("invokestatic Program/{}", descriptor(callee)));
            }
            Instruction::Return if is_main => body.extend(JVM_EXIT.map(String::from)),
            Instruction::Return => body.push(
                if jvm_type(&item.return_type).starts_with('[') {
                    "areturn"
                } else if item.return_type == "real" {
                    "dreturn"
                } else {
                    "lreturn"
                }
                .into(),
            ),
            Instruction::ReturnNothing => body.push("return".into()),
            Instruction::PrintInteger => body.extend([
                format!("getstatic {PRINT_STREAM}"),
                "dup_x2".into(),
                "pop".into(),
                "invokevirtual java/io/PrintStream/print(J)V".into(),
            ]),
            Instruction::PrintText(text) => body.extend([
                format!("getstatic {PRINT_STREAM}"),
                format!("ldc {}", jvm_text(text)),
                "invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V".into(),
            ]),
            Instruction::PrintErrorText(text) => body.extend([
                "getstatic java/lang/System/err Ljava/io/PrintStream;".into(),
                format!("ldc {}", jvm_text(text)),
                "invokevirtual java/io/PrintStream/print(Ljava/lang/String;)V".into(),
            ]),
            Instruction::PrintNewline => body.extend([
                format!("getstatic {PRINT_STREAM}"),
                "invokevirtual java/io/PrintStream/println()V".into(),
            ]),
            Instruction::NewArray => body.push("invokestatic Program/newArray(JJ)[J".into()),
            Instruction::Dup => body.push("dup".into()),
            Instruction::ElementIndex => body.push("l2i".into()),
            Instruction::LoadElement => body.push("laload".into()),
            Instruction::StoreElement => body.push("lastore".into()),
            Instruction::ArrayLength => body.extend(["arraylength", "i2l"].map(String::from)),
        }
    }
    // Even unreachable branches must target an instruction inside the method.
    if matches!(item.code.last(), Some(Instruction::Label(_))) {
        body.extend(["aconst_null", "athrow", "; @join-trap"].map(String::from));
    }
    let mut lines: SourceLines = comments(";", &item.comments, "");
    lines.push(format!(
        ".method public static {}",
        if is_main {
            "main([Ljava/lang/String;)V".to_owned()
        } else {
            descriptor(&item.name)
        }
    ));
    lines.extend(body.map_text(|line| {
        if is_label(&line) {
            line
        } else {
            format!("    {line}")
        }
    }));
    lines.push(".end method".into());
    lines
}

/// newArray(length, fill): a new array filled by Arrays.fill.
const JVM_NEW_ARRAY_METHOD: [&str; 12] = [
    ".method private static newArray(JJ)[J",
    "    .limit stack 5",
    "    .limit locals 4",
    "    lload 0",
    "    l2i",
    "    newarray long",
    "    dup",
    "    lload 2",
    "    invokestatic java/util/Arrays/fill([JJ)V",
    "    areturn",
    ".end method",
    "",
];

fn write_jvm(program: &LoweredProgram) -> String {
    let initialize_arguments = machine_native_io::calls(program, "jvm").contains("start");
    let descriptors: HashMap<String, String> = program
        .functions
        .iter()
        .map(|item| {
            let descriptor = format!(
                "{}({}){}",
                item.name,
                item.slot_types
                    .iter()
                    .take(item.parameter_count)
                    .map(|kind| jvm_type(kind))
                    .collect::<String>(),
                if item.returns {
                    jvm_type(&item.return_type)
                } else {
                    "V"
                }
            );
            (item.name.clone(), descriptor)
        })
        .collect();
    let mut lines: SourceLines = comments(";", &program.comments, "");
    if !program.comments.is_empty() {
        lines.push(String::new());
    }
    lines.extend([".class public Program", ".super java/lang/Object", ""].map(String::from));
    for item in program.functions.iter().chain([&program.main]) {
        lines.extend(jvm_method(item, &descriptors, initialize_arguments));
        lines.push(String::new());
    }
    if uses(program, &Instruction::NewArray) {
        lines.extend(JVM_NEW_ARRAY_METHOD.map(String::from));
    }
    if uses(program, &Instruction::NewRealArray) {
        lines.extend(JVM_NEW_ARRAY_METHOD.iter().map(|line| {
            line.replace("newArray(JJ)[J", "newRealArray(JD)[D")
                .replace("newarray long", "newarray double")
                .replace("lload 2", "dload 2")
                .replace("fill([JJ)V", "fill([DD)V")
        }));
    }
    if uses(program, &Instruction::PrintReal) {
        lines.extend(managed_runtime("jvm"));
        lines.push(String::new());
    }
    lines.render_ending("jvm", "")
}

/// Write lowered stack machine code for a machine target.
pub fn write_machine(program: &LoweredProgram, target: &str) -> Result<String> {
    require_platform_io(program, target)?;
    match target {
        "nasm" => write_nasm(program),
        "gas" => write_gas(program),
        "arm64" => write_arm64(program),
        "cil" => Ok(write_cil(program)),
        "jvm" => Ok(write_jvm(program)),
        "llvm" => write_llvm(program),
        "wat" => write_wat(program),
        other => Err(GrammarError::new(format!(
            "The grammar translator does not describe \"{other}\""
        ))),
    }
}

/// Lower an adapted meta program and write it for a machine target.
pub fn emit_machine(program: &Node, target: &str) -> Result<String> {
    if let Some(selection) = crate::meta::scalar_selections::plan(program, target) {
        return Ok(selection);
    }
    write_machine(&lower_for_target(program, target)?, target)
}
