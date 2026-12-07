//! Reader for a bounded numeric, control flow and static text WebAssembly subset.

use std::cell::{Cell, RefCell};
use std::collections::HashSet;

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_io::HostIo;
use super::machine_reader_i32 as i32_operations;
use super::machine_reader_shared::{
    MAX_WASM_STATIC_TEXT_BYTES, Result, WASM_PAGE_BYTES, i32_add_procedure, i32_subtract_procedure,
    integer, procedure, program, signed_remainder_procedure, wasm_memory_text,
};
use crate::meta::GrammarError;

#[path = "machine_reader_wasm_memory.rs"]
mod memory_operations;
use memory_operations::{
    WordMemory, mark_array, memory_initializers, read_copy_immediates, validate_memory,
};

const MAX_ITEMS: usize = 256;
const MAX_INSTRUCTIONS: usize = 512;
const MAX_CONTROL_DEPTH: usize = 64;
const MAX_BYTES: usize = 4 * 1024 * 1024;
const MAX_MEMORY_PAGES: u64 = 65_536;

#[derive(Clone, Copy)]
struct Reader<'a> {
    source: &'a [u8],
    offset: usize,
    end: usize,
}

impl<'a> Reader<'a> {
    fn error(&self, message: impl AsRef<str>) -> GrammarError {
        GrammarError::new(format!(
            "Cannot read WebAssembly at byte {}: {}",
            self.offset,
            message.as_ref()
        ))
    }

    fn byte(&mut self) -> Result<u8> {
        if self.offset == self.end {
            return Err(self.error("unexpected end of input"));
        }
        let byte = self.source[self.offset];
        self.offset += 1;
        Ok(byte)
    }

    fn take_if(&mut self, value: u8) -> bool {
        if self.offset < self.end && self.source[self.offset] == value {
            self.offset += 1;
            return true;
        }
        false
    }

    fn leb(&mut self, bits: u32, signed: bool) -> Result<i128> {
        let mut value = 0i128;
        for shift in (0..bits).step_by(7) {
            let byte = self.byte()?;
            value |= i128::from(byte & 0x7f) << shift;
            if byte & 0x80 == 0 {
                if signed && byte & 0x40 != 0 {
                    value -= 1i128 << (shift + 7);
                }
                let (start, end) = if signed {
                    let bound = 1i128 << (bits - 1);
                    (-bound, bound)
                } else {
                    (0, 1i128 << bits)
                };
                if (start..end).contains(&value) {
                    return Ok(value);
                }
                break;
            }
        }
        Err(self.error(if signed {
            "invalid signed LEB128 integer"
        } else {
            "invalid unsigned LEB128 integer"
        }))
    }

    fn uint(&mut self) -> Result<usize> {
        Ok(self.leb(32, false)? as usize)
    }

    fn address(&mut self) -> Result<u64> {
        Ok(u64::from(self.leb(32, true)? as u32))
    }

    fn real(&mut self) -> Result<f64> {
        if self.end - self.offset < 8 {
            return Err(self.error("truncated f64 constant"));
        }
        let next = self.offset + 8;
        let bytes = self.source[self.offset..next].try_into().unwrap();
        self.offset = next;
        let value = f64::from_le_bytes(bytes);
        if !value.is_finite() {
            return Err(self.error("non-finite f64 constant is unsupported"));
        }
        Ok(value)
    }

    fn expect(&mut self, value: u8, message: &str) -> Result<()> {
        if self.byte()? != value {
            return Err(self.error(message));
        }
        Ok(())
    }

    fn vector<T>(&mut self, mut read: impl FnMut(&mut Self) -> Result<T>) -> Result<Vec<T>> {
        let count = self.uint()?;
        if count > MAX_ITEMS || count > self.end - self.offset {
            return Err(self.error("invalid or unsupported vector length"));
        }
        (0..count).map(|_| read(self)).collect()
    }

    fn slice(&mut self) -> Result<Self> {
        let length = self.uint()?;
        if length > self.end - self.offset {
            return Err(self.error("truncated length-delimited field"));
        }
        let offset = self.offset;
        self.offset += length;
        Ok(Self {
            source: self.source,
            offset,
            end: self.offset,
        })
    }

    fn name(&mut self) -> Result<&'a str> {
        let field = self.slice()?;
        std::str::from_utf8(&field.source[field.offset..field.end])
            .map_err(|_| field.error("invalid UTF-8 name"))
    }

    fn finish(&self) -> Result<()> {
        if self.offset != self.end {
            return Err(self.error("unexpected bytes after the declared contents"));
        }
        Ok(())
    }
}

fn sections<'a>(reader: &mut Reader<'a>) -> Result<[Option<Reader<'a>>; 12]> {
    let mut result = std::array::from_fn(|_| None);
    let mut previous = 0;
    while reader.offset < reader.end {
        let id = reader.byte()?;
        let mut content = reader.slice()?;
        if id == 0 {
            content.name()?;
            continue;
        }
        if id <= previous || !matches!(id, 1..=7 | 10 | 11) {
            return Err(content.error(format!("unsupported or out-of-order section {id}")));
        }
        result[usize::from(id)] = Some(content);
        previous = id;
    }
    Ok(result)
}

fn read_vector<'a, T>(
    reader: Option<Reader<'a>>,
    read: impl FnMut(&mut Reader<'a>) -> Result<T>,
) -> Result<Vec<T>> {
    let Some(mut reader) = reader else {
        return Ok(Vec::new());
    };
    let values = reader.vector(read)?;
    reader.finish()?;
    Ok(values)
}

struct Signature {
    params: Vec<ValueKind>,
    result: Option<ValueKind>,
}

fn read_numeric_type(
    reader: &mut Reader<'_>,
    message: &str,
    allow_real: bool,
) -> Result<ValueKind> {
    match reader.byte()? {
        0x7f => Ok(Integer32),
        0x7e => Ok(Integer),
        0x7c if allow_real => Ok(Real),
        _ => Err(reader.error(message)),
    }
}

fn read_type(reader: &mut Reader<'_>) -> Result<Signature> {
    reader.expect(0x60, "expected a function type")?;
    let params = reader
        .vector(|item| read_numeric_type(item, "unsupported function parameter types", true))?;
    let results = reader.vector(|item| {
        read_numeric_type(item, "only i32, i64 and f64 results are supported", true)
    })?;
    if results.len() > 1 {
        return Err(reader.error("multiple function results are unsupported"));
    }
    Ok(Signature {
        params,
        result: results.first().copied(),
    })
}

fn signature<'a>(reader: &mut Reader<'_>, types: &'a [Signature]) -> Result<&'a Signature> {
    types
        .get(reader.uint()?)
        .ok_or_else(|| reader.error("unknown function type"))
}

enum HostImport {
    PrintInteger(ValueKind),
    PrintReal,
    PrintNewline,
    PrintText,
    TextValue,
    PrintTextValue,
    Io(HostIo),
}

fn read_import(reader: &mut Reader<'_>, types: &[Signature]) -> Result<HostImport> {
    let module = reader.name()?;
    let field = reader.name()?;
    reader.expect(0, "only function imports are supported")?;
    let signature = signature(reader, types)?;
    match (module, field, signature.params.as_slice(), signature.result) {
        ("env", "print_integer", [kind @ (Integer | Integer32)], None) => {
            Ok(HostImport::PrintInteger(*kind))
        }
        ("env", "print_real", [Real], None) => Ok(HostImport::PrintReal),
        ("env", "print_newline", [], None) => Ok(HostImport::PrintNewline),
        ("env", "print_text", [Integer32, Integer32], None) => Ok(HostImport::PrintText),
        ("env", "text_value", [Integer32, Integer32], Some(Integer)) => Ok(HostImport::TextValue),
        ("env", "print_text_value", [Integer], None) => Ok(HostImport::PrintTextValue),
        ("env", "read_file_bytes", [Integer], Some(Integer)) => {
            Ok(HostImport::Io(HostIo::ReadFileBytes))
        }
        ("env", "write_file_bytes", [Integer, Integer], Some(Integer)) => {
            Ok(HostImport::Io(HostIo::WriteFileBytes))
        }
        (
            "env",
            "read_line" | "read_file" | "write_file" | "join_text" | "show_integer",
            params,
            Some(Integer),
        ) if let Some(operation) = HostIo::from_name(field)
            && operation.parameters() == params.len()
            && params.iter().all(|&kind| kind == Integer) =>
        {
            Ok(HostImport::Io(operation))
        }
        _ => Err(reader.error(format!("unsupported function import {module}.{field}"))),
    }
}

fn read_table(reader: &mut Reader<'_>) -> Result<()> {
    reader.expect(0x70, "only funcref tables are supported")?;
    let limits = reader.byte()?;
    if limits > 1 {
        return Err(reader.error("only 32-bit table limits are supported"));
    }
    let minimum = reader.uint()?;
    if limits == 1 && reader.uint()? < minimum {
        return Err(reader.error("invalid table limits"));
    }
    if minimum > MAX_ITEMS {
        return Err(reader.error("table exceeds the supported initial size"));
    }
    Ok(())
}

fn read_memory(reader: &mut Reader<'_>) -> Result<u64> {
    let limits = reader.byte()?;
    if limits > 1 {
        return Err(reader.error("only 32-bit unshared memory is supported"));
    }
    let minimum = reader.leb(32, false)? as u64;
    let maximum = if limits == 1 {
        reader.leb(32, false)? as u64
    } else {
        MAX_MEMORY_PAGES
    };
    if minimum > maximum || maximum > MAX_MEMORY_PAGES {
        return Err(reader.error("invalid memory limits"));
    }
    Ok(minimum * WASM_PAGE_BYTES)
}

struct Global {
    kind: ValueKind,
    mutable: bool,
    initial: i128,
}

fn read_global(reader: &mut Reader<'_>) -> Result<Global> {
    let kind = read_numeric_type(reader, "only i32 and i64 globals are supported", false)?;
    let mutable = reader.byte()?;
    if mutable > 1 {
        return Err(reader.error("invalid global mutability"));
    }
    let wide = kind == Integer;
    reader.expect(
        if wide { 0x42 } else { 0x41 },
        "expected a matching integer constant global initializer",
    )?;
    let initial = reader.leb(if wide { 64 } else { 32 }, true)?;
    reader.expect(0x0b, "unexpected instruction in global initializer")?;
    Ok(Global {
        kind,
        mutable: mutable == 1,
        initial,
    })
}

fn global_address(slot: usize, index: usize) -> [Instruction; 3] {
    [
        Instruction::Load(slot),
        Instruction::Push(index as f64),
        Instruction::ElementIndex,
    ]
}

fn global_initializers(globals: &[Global], slot: usize, code: &mut Vec<Instruction>) -> Result<()> {
    use Instruction::{NewArray, Push, Store, StoreElement};
    code.extend([Push(globals.len() as f64), Push(0.0), NewArray, Store(slot)]);
    for (index, global) in globals
        .iter()
        .enumerate()
        .filter(|(_, global)| global.mutable)
    {
        code.extend(global_address(slot, index));
        code.extend([Push(integer(&global.initial.to_string())?), StoreElement]);
    }
    Ok(())
}

fn global_operation(
    reader: &mut Reader<'_>,
    opcode: u8,
    globals: &[Global],
    slot: Option<usize>,
    code: &mut Vec<Instruction>,
    new_slot: impl FnOnce(&str) -> usize,
) -> Result<Operation> {
    use Instruction::{Load, LoadElement, Push, Store, StoreElement};
    let index = reader.uint()?;
    let Some(global) = globals.get(index) else {
        return Err(reader.error("unknown global index"));
    };
    let loading = opcode == 0x23;
    if !global.mutable {
        if !loading {
            return Err(reader.error("cannot write an immutable global"));
        }
        return Ok(Operation {
            instruction: Push(integer(&global.initial.to_string())?),
            consumed: 0,
            result: Some(global.kind),
            expects: None,
        });
    }
    let slot = slot.ok_or_else(|| {
        reader.error("shared mutable globals require main as the only function export")
    })?;
    if loading {
        code.extend(global_address(slot, index));
        Ok(Operation {
            instruction: LoadElement,
            consumed: 0,
            result: Some(global.kind),
            expects: None,
        })
    } else {
        let saved = new_slot("wasm_global_value");
        code.push(Store(saved));
        code.extend(global_address(slot, index));
        code.push(Load(saved));
        Ok(Operation {
            instruction: StoreElement,
            consumed: 1,
            result: None,
            expects: Some(Operands::Uniform(global.kind)),
        })
    }
}

struct DataSegment<'a> {
    start: u64,
    bytes: &'a [u8],
}

fn read_data<'a>(reader: &mut Reader<'a>, memory_size: Option<u64>) -> Result<DataSegment<'a>> {
    let mode = reader.uint()?;
    if mode != 0 && (mode != 2 || reader.uint()? != 0) {
        return Err(reader.error("only active data segments for memory 0 are supported"));
    }
    reader.expect(0x41, "expected a constant data segment offset")?;
    let start = reader.address()?;
    reader.expect(0x0b, "unexpected instruction in data segment offset")?;
    let data = reader.slice()?;
    let bytes = &data.source[data.offset..data.end];
    if memory_size.is_none_or(|size| start + bytes.len() as u64 > size) {
        return Err(data.error("data segment is outside the initial memory"));
    }
    Ok(DataSegment { start, bytes })
}

struct StaticMemory<'a> {
    size: Option<u64>,
    exported: bool,
    remaining_text_bytes: Cell<u64>,
    data: Vec<DataSegment<'a>>,
}

impl StaticMemory<'_> {
    fn read_text(
        &self,
        reader: &Reader<'_>,
        offset: u64,
        length: u64,
        operation: &str,
    ) -> Result<String> {
        let end = offset + length;
        if !self.exported || offset > i32::MAX as u64 || self.size.is_none_or(|size| end > size) {
            return Err(reader.error(format!("{operation} range is outside exported memory")));
        }
        self.remaining_text_bytes.set(
            self.remaining_text_bytes
                .get()
                .checked_sub(length)
                .ok_or_else(|| reader.error("static text exceeds the supported total size"))?,
        );
        Ok(wasm_memory_text(
            self.data
                .iter()
                .map(|segment| (segment.start, segment.bytes)),
            offset,
            length,
        ))
    }
}

fn fresh_name(mut name: String, used: &mut HashSet<String>) -> String {
    while !used.insert(name.clone()) {
        name.push_str("_private");
    }
    name
}

fn valid_name(name: &str) -> bool {
    name.split('_').all(|word| {
        let mut bytes = word.bytes();
        bytes.next().is_some_and(|first| first.is_ascii_lowercase())
            && bytes.all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
    })
}

fn function_names(
    reader: Option<Reader<'_>>,
    imports: usize,
    functions: usize,
    memory: &mut StaticMemory<'_>,
) -> Result<(Vec<String>, bool)> {
    let mut names = vec![None; functions];
    let mut used = HashSet::new();
    read_vector(reader, |entry| {
        let name = entry.name()?;
        let kind = entry.byte()?;
        let exported_index = entry.uint()?;
        if kind == 2 {
            if name != "memory"
                || exported_index != 0
                || memory.size.is_none()
                || !used.insert(name.to_owned())
            {
                return Err(entry.error(format!("unsupported or duplicate memory export {name}")));
            }
            memory.exported = true;
            return Ok(());
        }
        if kind != 0 {
            return Err(entry.error("only function and memory exports are supported"));
        }
        let index = exported_index.checked_sub(imports);
        let slot = index.and_then(|index| names.get_mut(index));
        match slot {
            Some(slot) if slot.is_none() && valid_name(name) && used.insert(name.to_owned()) => {
                *slot = Some(name.to_owned());
                Ok(())
            }
            _ => Err(entry.error(format!("unsupported or duplicate export {name}"))),
        }
    })?;
    if !used.contains("main") {
        return Err(GrammarError::new("WebAssembly module must export main"));
    }
    let main_is_only_export = names.iter().filter(|name| name.is_some()).count() == 1;
    let names = names
        .into_iter()
        .enumerate()
        .map(|(index, name)| {
            name.unwrap_or_else(|| fresh_name(format!("wasm_internal{index}"), &mut used))
        })
        .collect();
    Ok((names, main_is_only_export))
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum ValueKind {
    Integer,
    Integer32,
    Real,
    Text,
    FileBytes,
}

impl ValueKind {
    fn name(self) -> &'static str {
        match self {
            Self::Integer => "integer",
            Self::Integer32 => "i32 integer",
            Self::Real => "real",
            Self::Text => "text",
            Self::FileBytes => "file bytes",
        }
    }

    fn is_handle(self) -> bool {
        matches!(self, Self::Text | Self::FileBytes)
    }
}

use ValueKind::{FileBytes, Integer, Integer32, Real, Text};

enum Operands {
    Uniform(ValueKind),
    Pair(ValueKind, ValueKind),
}

impl Operands {
    fn validate(&self, reader: &Reader<'_>, actual: &[ValueKind]) -> Result<()> {
        let expected = match *self {
            Self::Uniform(kind) if actual.iter().any(|&item| item != kind) => kind.name().into(),
            Self::Pair(first, second) if actual != [first, second] => {
                format!("{} and {}", first.name(), second.name())
            }
            _ => return Ok(()),
        };
        Err(reader.error(format!(
            "expected {expected} operands on the instruction stack"
        )))
    }
}

struct Operation {
    instruction: Instruction,
    consumed: usize,
    result: Option<ValueKind>,
    expects: Option<Operands>,
}

impl Operation {
    fn integers(instruction: Instruction, consumed: usize, produces: bool) -> Self {
        Self {
            instruction,
            consumed,
            result: produces.then_some(Integer),
            expects: Some(Operands::Uniform(Integer)),
        }
    }

    fn reals(instruction: Instruction, consumed: usize, produces: bool) -> Self {
        Self {
            instruction,
            consumed,
            result: produces.then_some(Real),
            expects: Some(Operands::Uniform(Real)),
        }
    }

    fn host_io(operation: HostIo) -> Self {
        let (expects, result) = match operation {
            HostIo::ShowInteger => (Operands::Uniform(Integer), Text),
            HostIo::ReadFileBytes => (Operands::Uniform(Text), FileBytes),
            HostIo::WriteFileBytes => (Operands::Pair(Text, FileBytes), Integer),
            HostIo::WriteFile => (Operands::Uniform(Text), Integer),
            _ => (Operands::Uniform(Text), Text),
        };
        Self {
            instruction: Instruction::HostIo(operation),
            consumed: operation.parameters(),
            result: Some(result),
            expects: Some(expects),
        }
    }
}

struct Calls<'a> {
    imports: &'a [HostImport],
    signatures: &'a [&'a Signature],
    names: &'a [String],
    memory: &'a StaticMemory<'a>,
    globals: &'a [Global],
    share_globals: bool,
    share_memory: bool,
    main_only: bool,
    has_text_imports: bool,
    needs_shared_memory: &'a Cell<bool>,
    integer_helpers: RefCell<IntegerHelpers>,
}

struct IntegerHelpers {
    used_names: HashSet<String>,
    procedures: Vec<(u8, Procedure)>,
}

impl IntegerHelpers {
    fn helper(&mut self, opcode: u8) -> &Procedure {
        if let Some(index) = self
            .procedures
            .iter()
            .position(|(existing, _)| *existing == opcode)
        {
            return &self.procedures[index].1;
        }
        let helper = match opcode {
            0x6a => i32_add_procedure(fresh_name("wasm_i32_add".into(), &mut self.used_names)),
            0x6b => {
                let name = fresh_name("wasm_i32_sub".into(), &mut self.used_names);
                i32_subtract_procedure(name, self.helper(0x6a).name.clone())
            }
            0x6c => {
                let name = fresh_name("wasm_i32_mul".into(), &mut self.used_names);
                i32_operations::multiply(name, self.helper(0x6a).name.clone())
            }
            0x6f => {
                signed_remainder_procedure(fresh_name("wasm_i32_rem".into(), &mut self.used_names))
            }
            0x71 => i32_operations::and(fresh_name("wasm_i32_and".into(), &mut self.used_names)),
            _ => integer_comparison_procedure(opcode, &mut self.used_names),
        };
        self.procedures.push((opcode, helper));
        &self.procedures.last().expect("helper was just inserted").1
    }

    fn operation(&mut self, opcode: u8) -> Operation {
        let helper = self.helper(opcode);
        Operation {
            instruction: Instruction::Call(helper.name.clone(), helper.parameter_count),
            consumed: helper.parameter_count,
            result: Some(Integer32),
            expects: Some(Operands::Uniform(if is_i64_comparison(opcode) {
                Integer
            } else {
                Integer32
            })),
        }
    }
}

impl Calls<'_> {
    fn state_slot_count(&self) -> usize {
        usize::from(self.share_globals) + usize::from(self.share_memory)
    }

    fn require_shared_memory<T>(&self, reader: &Reader<'_>) -> Result<T> {
        validate_memory(reader, self.memory)?;
        if !self.main_only {
            return Err(
                reader.error("shared linear memory requires main as the only function export")
            );
        }
        self.needs_shared_memory.set(true);
        Err(reader.error("retry with shared linear memory"))
    }

    fn read(
        &self,
        reader: &mut Reader<'_>,
        values: &BodyValues,
        code: &mut Vec<Instruction>,
    ) -> Result<Operation> {
        let index = reader.uint()?;
        if let Some(import) = self.imports.get(index) {
            return match import {
                HostImport::PrintInteger(kind) => Ok(Operation {
                    instruction: Instruction::PrintInteger,
                    consumed: 1,
                    result: None,
                    expects: Some(Operands::Uniform(*kind)),
                }),
                HostImport::PrintReal => Ok(Operation::reals(Instruction::PrintReal, 1, false)),
                HostImport::PrintNewline => {
                    Ok(Operation::integers(Instruction::PrintNewline, 0, false))
                }
                HostImport::PrintText | HostImport::TextValue => {
                    if !self.memory.exported {
                        return Err(reader.error("text calls require exported linear memory"));
                    }
                    let Some(slot) = values.memory_slot else {
                        return self.require_shared_memory(reader);
                    };
                    code.push(Instruction::Load(slot));
                    let decode = Instruction::HostIo(HostIo::DecodeUtf8Slice);
                    let (instruction, result) = if matches!(import, HostImport::PrintText) {
                        code.push(decode);
                        (Instruction::PrintTextValue, None)
                    } else {
                        (decode, Some(Text))
                    };
                    Ok(Operation {
                        instruction,
                        consumed: 2,
                        result,
                        expects: Some(Operands::Uniform(Integer32)),
                    })
                }
                HostImport::PrintTextValue => Ok(Operation {
                    instruction: Instruction::PrintTextValue,
                    consumed: 1,
                    result: None,
                    expects: Some(Operands::Uniform(Text)),
                }),
                HostImport::Io(operation) => Ok(Operation::host_io(*operation)),
            };
        }
        let index = index - self.imports.len();
        if let Some(name) = self.names.get(index).filter(|name| *name != "main") {
            let signature = self.signatures[index];
            let consumed = signature.params.len();
            if values.stack.len() >= consumed && !values.stack.ends_with(&signature.params) {
                return Err(reader.error("operand types do not match function parameters"));
            }
            return Ok(Operation {
                instruction: Instruction::Call(name.clone(), consumed + self.state_slot_count()),
                consumed,
                result: signature.result,
                expects: None,
            });
        }
        Err(reader.error("unsupported call target"))
    }

    fn read_static_text(&self, reader: &mut Reader<'_>, address: i32) -> Result<Option<Operation>> {
        let mut lookahead = *reader;
        if !lookahead.take_if(0x41) {
            return Ok(None);
        }
        let length = lookahead.address()?;
        if !lookahead.take_if(0x10) {
            return Ok(None);
        }
        let offset = u64::from(address as u32);
        let (instruction, result) = match self.imports.get(lookahead.uint()?) {
            Some(HostImport::PrintText) => (
                Instruction::PrintText(self.memory.read_text(
                    &lookahead,
                    offset,
                    length,
                    "print_text",
                )?),
                None,
            ),
            Some(HostImport::TextValue) => (
                Instruction::TextValue(self.memory.read_text(
                    &lookahead,
                    offset,
                    length,
                    "text_value",
                )?),
                Some(Text),
            ),
            _ => return Ok(None),
        };
        *reader = lookahead;
        Ok(Some(Operation {
            instruction,
            consumed: 0,
            result,
            expects: None,
        }))
    }
}

fn read_operation(
    reader: &mut Reader<'_>,
    opcode: u8,
    values: &mut BodyValues,
    calls: &Calls<'_>,
    code: &mut Vec<Instruction>,
    new_slot: impl FnOnce(&str) -> usize,
) -> Result<Operation> {
    match opcode {
        0x41 => {
            let value = reader.leb(32, true)? as i32;
            if !calls.share_memory
                && let Some(operation) = calls.read_static_text(reader, value)?
            {
                return Ok(operation);
            }
            Ok(Operation {
                instruction: Instruction::Push(f64::from(value)),
                consumed: 0,
                result: Some(Integer32),
                expects: None,
            })
        }
        0x42 => Ok(Operation::integers(
            Instruction::Push(integer(&reader.leb(64, true)?.to_string())?),
            0,
            true,
        )),
        0x44 => Ok(Operation::reals(
            Instruction::PushReal(reader.real()?),
            0,
            true,
        )),
        0x9a => Ok(Operation::reals(Instruction::RealNegate, 1, true)),
        0xa0..=0xa2 => {
            let operator = ["add", "subtract", "multiply"][usize::from(opcode - 0xa0)];
            Ok(Operation::reals(
                Instruction::RealArithmetic(operator),
                2,
                true,
            ))
        }
        0x20..=0x22 => {
            let index = values.local_index(reader.uint()?);
            let Some(local) = values.locals.get_mut(index) else {
                return Err(reader.error("unknown local index"));
            };
            if opcode == 0x20 {
                Ok(Operation {
                    instruction: Instruction::Load(index),
                    consumed: 0,
                    result: Some(*local.get_or_insert(Integer)),
                    expects: None,
                })
            } else {
                Ok(Operation {
                    instruction: Instruction::Store(index),
                    consumed: 1,
                    result: None,
                    expects: None,
                })
            }
        }
        0x23 | 0x24 => global_operation(
            reader,
            opcode,
            calls.globals,
            values.global_slot,
            code,
            new_slot,
        ),
        0x10 => {
            let operation = calls.read(reader, values, code)?;
            if matches!(operation.instruction, Instruction::Call(_, _)) {
                code.extend(values.state_slots().map(Instruction::Load));
            }
            Ok(operation)
        }
        0x1a => Ok(Operation {
            instruction: Instruction::Pop,
            consumed: 1,
            result: None,
            expects: None,
        }),
        0x45..=0x5a | 0x6a..=0x6c | 0x6f | 0x71 => {
            Ok(calls.integer_helpers.borrow_mut().operation(opcode))
        }
        _ => {
            let operator = match opcode {
                0x7c => "add",
                0x7d => "subtract",
                0x7e => "multiply",
                0x7f => "divide",
                0x81 => "remainder",
                _ => return Err(reader.error(format!("unsupported opcode 0x{opcode:x}"))),
            };
            Ok(Operation::integers(
                Instruction::Arithmetic(operator),
                2,
                true,
            ))
        }
    }
}

fn finish_comparison(code: &mut Vec<Instruction>, label: String, result: bool) {
    use Instruction::{Jump, Label, Push, Return};
    let done = format!("{label}_done");
    code.extend([
        Push(f64::from(u8::from(result))),
        Return,
        Jump(done.clone()),
        Label(label),
        Label(done),
    ]);
}

fn is_i64_comparison(opcode: u8) -> bool {
    (0x50..=0x5a).contains(&opcode)
}

fn integer_comparison_procedure(opcode: u8, used: &mut HashSet<String>) -> Procedure {
    use Instruction::{CompareJump, Load, Push, Return};
    // Comparison jumps take the inverse of the predicate that returns one.
    let wide = is_i64_comparison(opcode);
    let offset = usize::from(opcode - if wide { 0x50 } else { 0x45 });
    let (suffix, inverse, unsigned_cross_sign) = [
        ("eqz", "notEqual", None),
        ("eq", "notEqual", None),
        ("ne", "equal", None),
        ("lt_s", "greaterOrEqual", None),
        ("lt_u", "greaterOrEqual", Some(false)),
        ("gt_s", "lessOrEqual", None),
        ("gt_u", "lessOrEqual", Some(true)),
        ("le_s", "greater", None),
        ("le_u", "greater", Some(false)),
        ("ge_s", "less", None),
        ("ge_u", "less", Some(true)),
    ][offset];
    let unary = offset == 0;
    let width = if wide { "i64" } else { "i32" };
    let name = fresh_name(format!("wasm_{width}_{suffix}"), used);
    let mut code = Vec::new();
    if let Some(cross_sign) = unsigned_cross_sign {
        // Same-sign operands keep their signed order. Across signs, interpreting a
        // negative signed operand as unsigned places it above all positive ones.
        for (label, first, second, result) in [
            ("negative_first", "greaterOrEqual", "less", cross_sign),
            ("negative_second", "less", "greaterOrEqual", !cross_sign),
        ] {
            code.extend([
                Load(0),
                Push(0.0),
                CompareJump(first, label.into()),
                Load(1),
                Push(0.0),
                CompareJump(second, label.into()),
            ]);
            finish_comparison(&mut code, label.into(), result);
        }
    }
    code.extend([
        Load(0),
        if unary { Push(0.0) } else { Load(1) },
        CompareJump(inverse, "compare_false".into()),
    ]);
    finish_comparison(&mut code, "compare_false".into(), true);
    code.extend([Push(0.0), Return]);
    comparison_procedure(name, if unary { 1 } else { 2 }, code)
}

fn comparison_procedure(name: String, parameters: usize, code: Vec<Instruction>) -> Procedure {
    procedure(
        name,
        parameters,
        ["first", "second"][..parameters]
            .iter()
            .map(|name| String::from(*name))
            .collect(),
        true,
        Vec::new(),
        code,
    )
}

struct BodyValues {
    stack: Vec<ValueKind>,
    locals: Vec<Option<ValueKind>>,
    params: usize,
    global_slot: Option<usize>,
    memory_slot: Option<usize>,
}

impl BodyValues {
    fn state_slots(&self) -> impl Iterator<Item = usize> {
        self.global_slot.into_iter().chain(self.memory_slot)
    }

    fn local_index(&self, index: usize) -> usize {
        if index >= self.params {
            index.saturating_add(self.state_slots().count())
        } else {
            index
        }
    }

    fn apply(&mut self, reader: &Reader<'_>, operation: &Operation, nested: bool) -> Result<()> {
        let start = self
            .stack
            .len()
            .checked_sub(operation.consumed)
            .ok_or_else(|| reader.error("instruction stack underflow"))?;
        let popped = &self.stack[start..];
        if let Some(expects) = &operation.expects {
            expects.validate(reader, popped)?;
        }
        if let Instruction::Store(slot) = operation.instruction {
            let actual = popped[0];
            if self.locals[slot].map_or(matches!(actual, Integer32 | Real), |kind| kind != actual) {
                return Err(reader.error("unsupported reinterpretation of a local value"));
            }
            if nested && self.locals[slot].is_none() && actual.is_handle() {
                return Err(reader.error(format!(
                    "{} local must be initialized before a block or loop",
                    actual.name()
                )));
            }
            self.locals[slot] = Some(actual);
        }
        self.stack.truncate(start);
        self.stack.extend(operation.result);
        Ok(())
    }

    fn initializers(&self, params: usize) -> impl Iterator<Item = Instruction> + '_ {
        // Handle locals are assigned before use. Numeric locals start at zero.
        self.locals
            .iter()
            .enumerate()
            .skip(params)
            .filter(|(_, kind)| !kind.is_some_and(ValueKind::is_handle))
            .flat_map(|(slot, kind)| {
                let zero = if *kind == Some(Real) {
                    Instruction::PushReal(0.0)
                } else {
                    Instruction::Push(0.0)
                };
                [zero, Instruction::Store(slot)]
            })
    }
}

enum ControlFrame {
    Block(Vec<usize>),
    If {
        step: usize,
        has_else: bool,
    },
    Loop {
        step: usize,
        guard: usize,
        repeats: bool,
    },
}

// Render empty-signature WebAssembly frames using the machine's standard
// while and if shapes. A loop's trailing br_if sets its next-entry guard.
#[derive(Default)]
struct StructuredControl {
    frames: Vec<ControlFrame>,
    depth: usize,
}

impl StructuredControl {
    fn is_nested(&self) -> bool {
        !self.frames.is_empty()
    }

    fn empty_stack(reader: &Reader<'_>, values: &BodyValues) -> Result<()> {
        if values.stack.is_empty() {
            Ok(())
        } else {
            Err(reader.error("structured control requires an empty operand stack"))
        }
    }

    fn enter(depth: &mut usize, reader: &Reader<'_>) -> Result<()> {
        if *depth == MAX_CONTROL_DEPTH {
            return Err(reader.error("structured control exceeds the supported nesting depth"));
        }
        *depth += 1;
        Ok(())
    }

    fn open(
        &mut self,
        reader: &mut Reader<'_>,
        values: &mut BodyValues,
        code: &mut Vec<Instruction>,
        loop_slot: Option<(usize, usize)>,
        if_step: Option<usize>,
    ) -> Result<()> {
        reader.expect(
            0x40,
            "only empty structured control signatures are supported",
        )?;
        if if_step.is_some() && values.stack.pop() != Some(Integer32) {
            return Err(reader.error("if requires an i32 operand"));
        }
        Self::empty_stack(reader, values)?;
        Self::enter(&mut self.depth, reader)?;
        let frame = if let Some((step, guard)) = loop_slot {
            code.extend([
                Instruction::Push(1.0),
                Instruction::Store(guard),
                Instruction::Label(format!("wasm_loop_top{step}")),
                Instruction::Load(guard),
                Instruction::Push(0.0),
                Instruction::CompareJump("equal", format!("wasm_loop_exit{step}")),
            ]);
            ControlFrame::Loop {
                step,
                guard,
                repeats: false,
            }
        } else if let Some(step) = if_step {
            code.extend([
                Instruction::Push(0.0),
                Instruction::CompareJump("equal", format!("wasm_if_else{step}")),
            ]);
            ControlFrame::If {
                step,
                has_else: false,
            }
        } else {
            ControlFrame::Block(Vec::new())
        };
        self.frames.push(frame);
        Ok(())
    }

    fn branch(
        &mut self,
        reader: &mut Reader<'_>,
        values: &mut BodyValues,
        code: &mut Vec<Instruction>,
        step: usize,
    ) -> Result<()> {
        let depth = reader.uint()?;
        let Some(frame) = self.frames.last_mut().filter(|_| depth == 0) else {
            return Err(reader.error("only branches to the innermost block or loop are supported"));
        };
        if values.stack.pop() != Some(Integer32) {
            return Err(reader.error("br_if requires an i32 operand"));
        }
        Self::empty_stack(reader, values)?;
        match frame {
            ControlFrame::Block(exits) => {
                Self::enter(&mut self.depth, reader)?;
                exits.push(step);
                code.extend([
                    Instruction::Push(0.0),
                    Instruction::CompareJump("notEqual", format!("wasm_block_skip{step}")),
                ]);
            }
            ControlFrame::Loop { guard, repeats, .. } => {
                if reader.offset == reader.end || reader.source[reader.offset] != 0x0b {
                    return Err(reader.error("a loop branch must precede its end"));
                }
                code.push(Instruction::Store(*guard));
                *repeats = true;
            }
            ControlFrame::If { .. } => {
                return Err(
                    reader.error("only branches to the innermost block or loop are supported")
                );
            }
        }
        Ok(())
    }

    fn alternate(
        &mut self,
        reader: &Reader<'_>,
        values: &BodyValues,
        code: &mut Vec<Instruction>,
    ) -> Result<()> {
        let Some(ControlFrame::If { step, has_else }) = self.frames.last_mut() else {
            return Err(reader.error("unexpected else"));
        };
        if *has_else {
            return Err(reader.error("unexpected else"));
        }
        Self::empty_stack(reader, values)?;
        *has_else = true;
        code.extend([
            Instruction::Jump(format!("wasm_if_end{step}")),
            Instruction::Label(format!("wasm_if_else{step}")),
        ]);
        Ok(())
    }

    fn close(
        &mut self,
        reader: &Reader<'_>,
        values: &BodyValues,
        code: &mut Vec<Instruction>,
    ) -> Result<()> {
        Self::empty_stack(reader, values)?;
        self.depth -= 1;
        match self.frames.pop().expect("an open control frame") {
            ControlFrame::Block(exits) => {
                self.depth -= exits.len();
                for step in exits.into_iter().rev() {
                    let done = format!("wasm_block_end{step}");
                    code.extend([
                        Instruction::Jump(done.clone()),
                        Instruction::Label(format!("wasm_block_skip{step}")),
                        Instruction::Label(done),
                    ]);
                }
            }
            ControlFrame::If { step, has_else } => {
                let done = format!("wasm_if_end{step}");
                if !has_else {
                    code.extend([
                        Instruction::Jump(done.clone()),
                        Instruction::Label(format!("wasm_if_else{step}")),
                    ]);
                }
                code.push(Instruction::Label(done));
            }
            ControlFrame::Loop {
                step,
                guard,
                repeats,
            } => {
                if !repeats {
                    code.extend([Instruction::Push(0.0), Instruction::Store(guard)]);
                }
                code.extend([
                    Instruction::Jump(format!("wasm_loop_top{step}")),
                    Instruction::Label(format!("wasm_loop_exit{step}")),
                ]);
            }
        }
        Ok(())
    }
}

fn local_slots(
    reader: &mut Reader<'_>,
    params: &[ValueKind],
    state_slots: usize,
) -> Result<Vec<Option<ValueKind>>> {
    let groups = reader.vector(|reader| {
        let count = reader.uint()?;
        let kind = read_numeric_type(reader, "only i32, i64 and f64 locals are supported", true)?;
        if count > MAX_ITEMS {
            return Err(reader.error("too many local slots"));
        }
        Ok((count, (kind != Integer).then_some(kind)))
    })?;
    let slots = params.len() + groups.iter().map(|(count, _)| count).sum::<usize>();
    if slots > MAX_ITEMS {
        return Err(reader.error("too many local slots"));
    }
    let mut locals = Vec::with_capacity(slots + state_slots);
    locals.extend(params.iter().copied().map(Some));
    // The state arrays are hidden from the original local indices.
    locals.resize(locals.len() + state_slots, None);
    for (count, kind) in groups {
        locals.resize(locals.len() + count, kind);
    }
    Ok(locals)
}

fn read_body(
    mut reader: Reader<'_>,
    index: usize,
    calls: &Calls<'_>,
    memory_procedures: &mut Vec<Procedure>,
) -> Result<Procedure> {
    let name = &calls.names[index];
    let Signature { params, result } = calls.signatures[index];
    if name == "main" && (!params.is_empty() || result.is_some()) {
        return Err(reader.error("main must have no parameters or results"));
    }
    let global_slot = calls.share_globals.then_some(params.len());
    let shared_memory_slot = calls
        .share_memory
        .then_some(params.len() + usize::from(calls.share_globals));
    let state_slots = calls.state_slot_count();
    let locals = local_slots(&mut reader, params, state_slots)?;
    let mut used = calls.names.iter().cloned().collect();
    let mut slot_names = (0..locals.len())
        .map(|slot| {
            let base = if Some(slot) == global_slot {
                "wasm_globals".to_owned()
            } else if Some(slot) == shared_memory_slot {
                "wasm_memory".to_owned()
            } else {
                format!("wasm_local{slot}")
            };
            fresh_name(base, &mut used)
        })
        .collect::<Vec<_>>();
    let mut code = Vec::new();
    let mut values = BodyValues {
        stack: Vec::new(),
        locals,
        params: params.len(),
        global_slot,
        memory_slot: shared_memory_slot,
    };
    let mut control = StructuredControl::default();
    let mut memory = None;
    for step in 0..MAX_INSTRUCTIONS {
        let opcode = reader.byte()?;
        match opcode {
            0x02..=0x04 => {
                let loop_slot = (opcode == 0x03).then(|| {
                    let guard = slot_names.len();
                    slot_names.push(fresh_name(format!("wasm_loop_guard{step}"), &mut used));
                    (step, guard)
                });
                control.open(
                    &mut reader,
                    &mut values,
                    &mut code,
                    loop_slot,
                    (opcode == 0x04).then_some(step),
                )?;
                continue;
            }
            0x05 => {
                control.alternate(&reader, &values, &mut code)?;
                continue;
            }
            0x0d => {
                control.branch(&mut reader, &mut values, &mut code, step)?;
                continue;
            }
            0x0b if control.is_nested() => {
                control.close(&reader, &values, &mut code)?;
                continue;
            }
            _ => {}
        }
        if matches!(opcode, 0x0f | 0x0b) {
            if opcode == 0x0f {
                if control.is_nested() {
                    return Err(reader.error("return from inside a block or loop is unsupported"));
                }
                reader.expect(0x0b, "unsupported instructions after return")?;
            }
            reader.finish()?;
            if values.stack.len() > 1 || values.stack.first().copied() != *result {
                return Err(reader.error("unexpected values on the function stack"));
            }
            code.push(if result.is_some() {
                Instruction::Return
            } else {
                Instruction::ReturnNothing
            });
            let mut initializers: Vec<_> =
                values.initializers(params.len() + state_slots).collect();
            if name == "main"
                && let Some(slot) = global_slot
            {
                global_initializers(calls.globals, slot, &mut initializers)?;
            }
            let memory_slot = shared_memory_slot
                .or_else(|| memory.as_ref().map(|memory: &WordMemory| memory.slot));
            if name == "main"
                && let Some(slot) = memory_slot
            {
                memory_initializers(calls.memory, slot, &mut initializers);
            }
            if let Some(memory) = memory {
                memory_procedures.extend(memory.helpers());
            }
            initializers.extend(code);
            let mut body = procedure(
                name.clone(),
                params.len() + if name == "main" { 0 } else { state_slots },
                slot_names,
                result.is_some(),
                Vec::new(),
                initializers,
            );
            for slot in global_slot.into_iter().chain(memory_slot) {
                mark_array(&mut body, slot);
            }
            for (slot, kind) in values.locals.iter().enumerate() {
                if *kind == Some(Real) {
                    if body.slot_types.len() <= slot {
                        body.slot_types.resize(body.slot_count, String::new());
                    }
                    body.slot_types[slot] = "real".into();
                }
            }
            if *result == Some(Real) {
                body.return_type = "real".into();
            }
            return Ok(body);
        }
        let mut operation = if matches!(opcode, 0x28 | 0x2b | 0x36 | 0x39 | 0xfc) {
            if opcode == 0xfc {
                read_copy_immediates(&mut reader)?;
            }
            let memory = match &mut memory {
                Some(memory) => memory,
                None => memory.insert(WordMemory::new(
                    &reader,
                    name,
                    calls,
                    shared_memory_slot,
                    &mut slot_names,
                    &mut used,
                )?),
            };
            memory.operation(&mut reader, opcode, calls, &mut code)?
        } else {
            read_operation(&mut reader, opcode, &mut values, calls, &mut code, |base| {
                let slot = slot_names.len();
                slot_names.push(fresh_name(base.into(), &mut used));
                slot
            })?
        };
        values.apply(&reader, &operation, control.is_nested())?;
        if opcode == 0x22
            && let Instruction::Store(slot) = operation.instruction
        {
            // local.tee writes the local and keeps that value on the operand stack.
            code.push(Instruction::Store(slot));
            operation = Operation {
                instruction: Instruction::Load(slot),
                consumed: 0,
                result: values.locals[slot],
                expects: None,
            };
            values.apply(&reader, &operation, control.is_nested())?;
        }
        let instruction = operation.instruction;
        let writes_file = matches!(
            &instruction,
            Instruction::HostIo(HostIo::WriteFile | HostIo::WriteFileBytes)
        );
        let materialize = operation.result.is_some()
            && !matches!(
                &instruction,
                Instruction::Push(_) | Instruction::PushReal(_) | Instruction::TextValue(_)
            );
        code.push(instruction);
        // Materialize values when the machine evaluates them, before changes
        // to locals or other calls that could affect the lifted expression.
        if writes_file {
            // Emit the effect here. The native host returns the numeric constant zero.
            code.push(Instruction::Pop);
            if reader.offset < reader.end && reader.source[reader.offset] == 0x1a {
                reader.byte()?;
                values.stack.pop();
            } else {
                code.push(Instruction::Push(0.0));
            }
        } else if materialize {
            let slot = slot_names.len();
            slot_names.push(fresh_name(format!("wasm_value{step}"), &mut used));
            code.extend([Instruction::Store(slot), Instruction::Load(slot)]);
        }
    }
    Err(reader.error("too many instructions in a function"))
}

/// Decode a bounded version-1 module using the translator's print ABI.
pub fn read_wasm_binary(source: &[u8]) -> Result<LoweredProgram> {
    let mut reader = Reader {
        source,
        offset: 0,
        end: source.len(),
    };
    if source.len() > MAX_BYTES {
        return Err(reader.error("module exceeds the supported size"));
    }
    for byte in [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0] {
        reader.expect(byte, "expected WebAssembly binary version 1")?;
    }
    let mut parts = sections(&mut reader)?;
    let types = read_vector(parts[1].take(), read_type)?;
    let imports = read_vector(parts[2].take(), |item| read_import(item, &types))?;
    let signatures = read_vector(parts[3].take(), |item| signature(item, &types))?;
    // The supported imports, exports, sections and opcodes cannot expose or
    // access a table. Validate its declaration without materializing it.
    read_vector(parts[4].take(), read_table)?;
    let memories = read_vector(parts[5].take(), read_memory)?;
    if memories.len() > 1 {
        return Err(reader.error("only one memory is supported"));
    }
    let size = memories.first().copied();
    let mut memory = StaticMemory {
        size,
        exported: false,
        remaining_text_bytes: Cell::new(MAX_WASM_STATIC_TEXT_BYTES),
        data: read_vector(parts[11].take(), |item| read_data(item, size))?,
    };
    let (names, main_is_only_export) = function_names(
        parts[7].take(),
        imports.len(),
        signatures.len(),
        &mut memory,
    )?;
    let globals = read_vector(parts[6].take(), read_global)?;
    let bodies = read_vector(parts[10].take(), Reader::slice)?;
    if names.len() != bodies.len() {
        return Err(reader.error("function and code counts differ"));
    }
    let needs_shared_memory = Cell::new(false);
    let lift = |share_memory| {
        lift_bodies(
            &bodies,
            Calls {
                imports: &imports,
                signatures: &signatures,
                names: &names,
                memory: &memory,
                globals: &globals,
                share_globals: main_is_only_export && globals.iter().any(|global| global.mutable),
                share_memory,
                main_only: main_is_only_export,
                has_text_imports: imports
                    .iter()
                    .any(|import| matches!(import, HostImport::PrintText | HostImport::TextValue)),
                needs_shared_memory: &needs_shared_memory,
                integer_helpers: RefCell::new(IntegerHelpers {
                    used_names: names.iter().cloned().collect(),
                    procedures: Vec::new(),
                }),
            },
        )
    };
    let result = lift(false);
    // Re-read when calls depend on the current byte array.
    if needs_shared_memory.get() {
        return lift(true);
    }
    result
}

fn lift_bodies(bodies: &[Reader<'_>], calls: Calls<'_>) -> Result<LoweredProgram> {
    let mut memory_procedures = Vec::new();
    let mut procedures = bodies
        .iter()
        .copied()
        .enumerate()
        .map(|(index, body)| read_body(body, index, &calls, &mut memory_procedures))
        .collect::<Result<Vec<_>>>()?;
    procedures.extend(
        calls
            .integer_helpers
            .into_inner()
            .procedures
            .into_iter()
            .map(|(_, procedure)| procedure),
    );
    procedures.extend(memory_procedures);
    program(Vec::new(), procedures)
}
