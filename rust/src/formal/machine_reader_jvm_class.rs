//! Java class files, JVMS §4, with a subset of §6 instructions.

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_io::HostIo;
use super::machine_reader_i32 as i32_operations;
use super::machine_reader_shared::{
    i32_add_procedure, i32_subtract_procedure, signed_remainder_procedure,
};
use crate::meta::{GrammarError, MAX_SAFE_INTEGER};
use std::collections::{BTreeMap, BTreeSet};

#[path = "machine_reader_jvm_arithmetic.rs"]
mod arithmetic;
#[path = "machine_reader_jvm_arrays.rs"]
mod arrays;
#[path = "machine_reader_jvm_files.rs"]
mod files;
#[path = "machine_reader_jvm_flow.rs"]
mod flow;
#[path = "machine_reader_jvm_host.rs"]
mod host;
#[path = "machine_reader_jvm_methods.rs"]
mod methods;
#[path = "machine_reader_jvm_text.rs"]
mod text;
#[path = "machine_reader_jvm_typed.rs"]
mod typed;
#[path = "machine_reader_jvm_verification.rs"]
mod verification;
use flow::SectionExit;
use methods::{Method, read_methods};
use verification::{StackMaps, Verification, validate_types};

const MAX_BYTES: usize = 4 * 1024 * 1024;
const MAX_CONSTANTS: usize = 4096;
const MAX_INSTRUCTIONS: usize = 512;
const MAX_BRANCH_DEPTH: usize = 32;
const PRINT_STREAM: &str = "Ljava/io/PrintStream;";
const ARGUMENTS_CLASS: &str = "[Ljava/lang/String;";
const ADD_HELPER: &str = "jvm_i32_add";
const SUBTRACT_HELPER: &str = "jvm_i32_subtract";
const MULTIPLY_HELPER: &str = "jvm_i32_multiply";
const DIVIDE_HELPER: &str = "jvm_i32_divide";
const REMAINDER_HELPER: &str = "jvm_i32_remainder";
type Result<T> = std::result::Result<T, GrammarError>;

#[derive(Clone, Copy)]
struct Reader<'a> {
    source: &'a [u8],
    offset: usize,
    end: usize,
}

impl<'a> Reader<'a> {
    fn error(&self, message: impl AsRef<str>) -> GrammarError {
        GrammarError::new(format!(
            "Cannot read JVM class at byte {}: {}",
            self.offset,
            message.as_ref()
        ))
    }

    fn take(&mut self, length: usize) -> Result<&'a [u8]> {
        if length > self.end - self.offset {
            return Err(self.error("truncated field"));
        }
        let start = self.offset;
        self.offset += length;
        Ok(&self.source[start..self.offset])
    }

    fn bytes<const N: usize>(&mut self) -> Result<[u8; N]> {
        let mut bytes = [0; N];
        bytes.copy_from_slice(self.take(N)?);
        Ok(bytes)
    }

    fn u1(&mut self) -> Result<u8> {
        Ok(self.bytes::<1>()?[0])
    }

    fn u2(&mut self) -> Result<usize> {
        Ok(u16::from_be_bytes(self.bytes()?).into())
    }

    fn u4(&mut self) -> Result<u32> {
        Ok(u32::from_be_bytes(self.bytes()?))
    }

    fn field(&mut self, length: usize) -> Result<Self> {
        let start = self.offset;
        self.take(length)?;
        Ok(Self {
            source: self.source,
            offset: start,
            end: self.offset,
        })
    }

    fn sized_field(&mut self) -> Result<Self> {
        let size = self.u4()? as usize;
        self.field(size)
    }

    fn expect(&self, condition: bool, message: &str) -> Result<()> {
        if !condition {
            return Err(self.error(message));
        }
        Ok(())
    }

    fn finish(&self) -> Result<()> {
        self.expect(
            self.offset == self.end,
            "unexpected bytes after the declared contents",
        )
    }
}

fn modified_utf8(reader: &mut Reader<'_>) -> Result<String> {
    let length = reader.u2()?;
    let mut bytes = reader.field(length)?;
    let mut units = Vec::new();
    while bytes.offset < bytes.end {
        let first = bytes.u1()?;
        if (1..=0x7f).contains(&first) {
            units.push(u16::from(first));
            continue;
        }
        let second = bytes.u1()?;
        if second & 0xc0 == 0x80 {
            if first & 0xe0 == 0xc0 {
                let code = (u16::from(first & 0x1f) << 6) | u16::from(second & 0x3f);
                if code == 0 || code >= 0x80 {
                    units.push(code);
                    continue;
                }
            } else if first & 0xf0 == 0xe0 {
                let third = bytes.u1()?;
                let code = (u16::from(first & 0x0f) << 12)
                    | (u16::from(second & 0x3f) << 6)
                    | u16::from(third & 0x3f);
                if third & 0xc0 == 0x80 && code >= 0x800 {
                    units.push(code);
                    continue;
                }
            }
        }
        return Err(bytes.error("invalid modified UTF-8"));
    }
    String::from_utf16(&units).map_err(|_| bytes.error("unpaired UTF-16 surrogate"))
}

enum Constant {
    Empty,
    Utf8(String),
    Integer(i32),
    Long(i64),
    Double(f64),
    Class(usize),
    Text(usize),
    Member(u8, usize, usize),
    NameAndType(usize, usize),
}

struct Pool(Vec<Constant>);

impl Pool {
    fn read(reader: &mut Reader<'_>) -> Result<Self> {
        let count = reader.u2()?;
        reader.expect(
            (1..=MAX_CONSTANTS).contains(&count),
            "unsupported constant pool length",
        )?;
        let mut entries = Vec::with_capacity(count);
        entries.push(Constant::Empty);
        while entries.len() < count {
            let tag = reader.u1()?;
            let entry = match tag {
                1 => Constant::Utf8(modified_utf8(reader)?),
                3 => Constant::Integer(i32::from_be_bytes(reader.bytes()?)),
                5 => Constant::Long(i64::from_be_bytes(reader.bytes()?)),
                6 => Constant::Double(f64::from_be_bytes(reader.bytes()?)),
                7 => Constant::Class(reader.u2()?),
                8 => Constant::Text(reader.u2()?),
                9 | 10 => Constant::Member(tag, reader.u2()?, reader.u2()?),
                12 => Constant::NameAndType(reader.u2()?, reader.u2()?),
                _ => return Err(reader.error(format!("unsupported constant pool tag {tag}"))),
            };
            let wide = matches!(entry, Constant::Long(_) | Constant::Double(_));
            entries.push(entry);
            if wide {
                reader.expect(
                    entries.len() < count,
                    "missing second constant pool entry for a category 2 constant",
                )?;
                entries.push(Constant::Empty);
            }
        }
        Ok(Self(entries))
    }

    fn get(&self, index: usize) -> &Constant {
        self.0.get(index).unwrap_or(&Constant::Empty)
    }

    fn invalid(reader: &Reader<'_>, index: usize) -> GrammarError {
        reader.error(format!("invalid constant pool reference {index}"))
    }

    fn text(&self, reader: &Reader<'_>, index: usize) -> Result<&str> {
        match self.get(index) {
            Constant::Utf8(value) => Ok(value),
            _ => Err(Self::invalid(reader, index)),
        }
    }

    fn name(&self, reader: &mut Reader<'_>) -> Result<&str> {
        let index = reader.u2()?;
        self.text(reader, index)
    }

    fn class_name(&self, reader: &Reader<'_>, index: usize) -> Result<&str> {
        match self.get(index) {
            Constant::Class(name) => self.text(reader, *name),
            _ => Err(Self::invalid(reader, index)),
        }
    }

    fn member(&self, reader: &mut Reader<'_>, tag: u8) -> Result<(&str, &str, &str)> {
        let index = reader.u2()?;
        let Constant::Member(kind, owner, name_and_type) = self.get(index) else {
            return Err(Self::invalid(reader, index));
        };
        if *kind != tag {
            return Err(Self::invalid(reader, index));
        }
        let Constant::NameAndType(name, descriptor) = self.get(*name_and_type) else {
            return Err(Self::invalid(reader, *name_and_type));
        };
        Ok((
            self.class_name(reader, *owner)?,
            self.text(reader, *name)?,
            self.text(reader, *descriptor)?,
        ))
    }
}

fn attributes<'source>(
    reader: &mut Reader<'source>,
    pool: &Pool,
    mut read: impl FnMut(&mut Reader<'source>, &str) -> Result<()>,
) -> Result<()> {
    let count = reader.u2()?;
    reader.expect(count <= 16, "too many attributes")?;
    let mut seen = Vec::new();
    for _ in 0..count {
        let name = pool.name(reader)?;
        let mut body = reader.sized_field()?;
        if seen.contains(&name) {
            return Err(body.error(format!("duplicate attribute {name}")));
        }
        seen.push(name);
        read(&mut body, name)?;
        body.finish()?;
    }
    Ok(())
}

fn debug_attribute(body: &mut Reader<'_>, name: &str, pool: &Pool, code: bool) -> Result<()> {
    match (code, name) {
        (false, "SourceFile") => {
            pool.name(body)?;
        }
        (true, "LineNumberTable" | "LocalVariableTable") => {
            let count = body.u2()?;
            let size = if name == "LineNumberTable" { 4 } else { 10 };
            body.take(count * size)?;
        }
        _ => {
            let location = if code { "code" } else { "class" };
            return Err(body.error(format!("unsupported {location} attribute {name}")));
        }
    }
    Ok(())
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Int,
    Long,
    Double,
    Array,
    PrimitiveArray(&'static str),
    Builder,
    FileReference,
    Text,
    TextHandle,
    PrintStream,
}

impl Kind {
    fn name(self) -> &'static str {
        match self {
            Self::Int => "int",
            Self::Long => "long",
            Self::Double => "double",
            Self::Array | Self::PrimitiveArray(_) => "array",
            Self::Builder => "StringBuilder",
            Self::FileReference => "JVM file reference",
            Self::Text => "text",
            Self::TextHandle => "text handle",
            Self::PrintStream => "PrintStream",
        }
    }

    fn width(self) -> usize {
        self.verification().width()
    }

    fn verification(self) -> Verification<'static> {
        match self {
            Self::Int => Verification::Integer,
            Self::Long | Self::TextHandle => Verification::Long,
            Self::Double => Verification::Double,
            Self::PrimitiveArray(descriptor) => Verification::Object(descriptor),
            Self::Text => Verification::Object(text::STRING_CLASS),
            Self::PrintStream => Verification::Object("java/io/PrintStream"),
            Self::Array | Self::FileReference => Verification::Top,
            Self::Builder => Verification::Object(text::STRING_BUILDER),
        }
    }

    fn machine_type(self) -> Option<&'static str> {
        match self {
            Self::Double => Some("real"),
            Self::Text | Self::TextHandle => Some("text"),
            Self::PrimitiveArray("[D") => Some("array<real>"),
            Self::PrimitiveArray(_) => Some("array"),
            _ => None,
        }
    }
}

struct PrimitiveArray {
    descriptor: &'static str,
    length: Option<i64>,
    slot: usize,
    elements: BTreeMap<i64, Option<i64>>,
    unknown_elements: bool,
}

#[derive(Clone, Copy, PartialEq, Eq)]
struct TextLocal {
    slot: usize,
    revision: usize,
}

#[derive(Clone, Copy)]
enum Value<'a> {
    Number(Kind, Option<IntegerBounds>),
    LongComparison,
    Array { id: usize, load: usize },
    Builder(usize),
    FileReference(files::Reference),
    Text(Option<&'a str>, Option<TextLocal>),
    Utf16Length(Option<TextLocal>),
    Utf8Bytes,
    PrintStream { error: bool },
}

impl Value<'_> {
    fn kind(self) -> Kind {
        match self {
            Self::Number(kind, _) => kind,
            Self::Array { .. } => Kind::Array,
            Self::Builder(_) => Kind::Builder,
            Self::FileReference(_) => Kind::FileReference,
            Self::Text(..) => Kind::Text,
            Self::Utf16Length(_) | Self::LongComparison => Kind::Int,
            Self::Utf8Bytes => Kind::PrimitiveArray("[B"),
            Self::PrintStream { .. } => Kind::PrintStream,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
struct IntegerBounds {
    lower: i64,
    upper: i64,
}

impl IntegerBounds {
    fn exact(value: i64) -> Self {
        Self {
            lower: value,
            upper: value,
        }
    }

    fn single(self) -> Option<i64> {
        (self.lower == self.upper).then_some(self.lower)
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Local {
    Empty,
    Reserved,
    Arguments,
    Integer(Kind, Option<IntegerBounds>),
    Double,
    Array(usize),
    Builder(usize),
    FileReference(files::Reference),
    Text,
}

impl Local {
    fn merge(self, other: Self) -> Self {
        match (self, other) {
            (left, right) if left == right => left,
            (Self::Integer(left, _), Self::Integer(right, _)) if left == right => {
                Self::Integer(left, None)
            }
            _ => Self::Empty,
        }
    }
}

fn local_operation(reader: &mut Reader<'_>, opcode: u8) -> Result<Option<(usize, Kind, bool)>> {
    for (generic, compact, kind, write) in [
        (0x15, 0x1a, Kind::Int, false),
        (0x16, 0x1e, Kind::Long, false),
        (0x18, 0x26, Kind::Double, false),
        (0x19, 0x2a, Kind::Array, false),
        (0x36, 0x3b, Kind::Int, true),
        (0x37, 0x3f, Kind::Long, true),
        (0x39, 0x47, Kind::Double, true),
        (0x3a, 0x4b, Kind::Array, true),
    ] {
        if opcode == generic {
            return Ok(Some((reader.u1()?.into(), kind, write)));
        }
        if (compact..compact + 4).contains(&opcode) {
            return Ok(Some(((opcode - compact).into(), kind, write)));
        }
    }
    Ok(None)
}

struct MainBody<'source, 'pool, 'methods> {
    reader: Reader<'source>,
    pool: &'pool Pool,
    stack: Vec<Value<'pool>>,
    depth: usize,
    stack_limit: usize,
    locals: Vec<Local>,
    arrays: Vec<PrimitiveArray>,
    pending_builder: Option<(usize, usize)>,
    temporary_builders: BTreeSet<usize>,
    slot_names: Vec<String>,
    slot_types: Vec<String>,
    slots: Vec<usize>,
    method: &'methods Method<'source, 'pool>,
    methods: &'methods [Method<'source, 'pool>],
    owner: &'pool str,
    code: Vec<Instruction>,
    frames: StackMaps<'pool>,
    uses_i32_add: bool,
    uses_i32_subtract: bool,
    uses_i32_multiply: bool,
    uses_i32_divide: bool,
    uses_i32_remainder: bool,
    array_checks: arrays::ArrayChecks,
    branch_depth: usize,
    text_revision: usize,
    branch_locals: BTreeSet<usize>,
    flow: flow::ControlFlow,
}

impl<'pool> MainBody<'_, 'pool, '_> {
    fn push(&mut self, value: Value<'pool>) -> Result<()> {
        self.depth += value.kind().width();
        self.reader.expect(
            self.depth <= self.stack_limit,
            "instruction stack exceeds max_stack",
        )?;
        self.stack.push(value);
        Ok(())
    }

    fn pop(&mut self, kind: Kind) -> Result<Value<'pool>> {
        let value = self
            .stack
            .pop()
            .filter(|value| value.kind() == kind)
            .ok_or_else(|| {
                self.reader
                    .error(format!("expected {} on the instruction stack", kind.name()))
            })?;
        self.depth -= kind.width();
        Ok(value)
    }

    fn number_bounds(&mut self, kind: Kind) -> Result<Option<IntegerBounds>> {
        match self.pop(kind)? {
            Value::Number(_, value) => Ok(value),
            Value::Utf16Length(_) => Ok(None),
            _ => Err(self.reader.error("expected an integer")),
        }
    }

    fn number(&mut self, kind: Kind) -> Result<Option<i64>> {
        Ok(self.number_bounds(kind)?.and_then(IntegerBounds::single))
    }

    fn push_integer(
        &mut self,
        kind: Kind,
        value: Option<i64>,
        instruction: Instruction,
        materialize: bool,
    ) -> Result<()> {
        self.push_integer_bounds(
            kind,
            value.map(IntegerBounds::exact),
            instruction,
            materialize,
        )
    }

    fn push_integer_bounds(
        &mut self,
        kind: Kind,
        bounds: Option<IntegerBounds>,
        instruction: Instruction,
        materialize: bool,
    ) -> Result<()> {
        let range = if kind == Kind::Long {
            -(MAX_SAFE_INTEGER as i64)..=MAX_SAFE_INTEGER as i64
        } else {
            i64::from(i32::MIN)..=i64::from(i32::MAX)
        };
        self.reader.expect(
            bounds.is_none_or(|bounds| {
                range.contains(&bounds.lower) && range.contains(&bounds.upper)
            }),
            "integer result exceeds the portable signed range",
        )?;
        self.push(Value::Number(kind, bounds))?;
        self.code.push(instruction);
        if materialize {
            self.materialize(None);
        }
        Ok(())
    }

    fn materialize(&mut self, kind: Option<&str>) {
        let slot = self.slot_names.len();
        self.slot_names.push(format!("jvm_value{slot}"));
        if let Some(kind) = kind {
            self.set_slot_type(slot, kind);
        }
        self.code
            .extend([Instruction::Store(slot), Instruction::Load(slot)]);
    }

    fn push_double(&mut self, instruction: Instruction, materialize: bool) -> Result<()> {
        self.push(Value::Number(Kind::Double, None))?;
        self.code.push(instruction);
        if materialize {
            self.materialize(Some("real"));
        }
        Ok(())
    }

    fn set_slot_type(&mut self, slot: usize, kind: &str) {
        if self.slot_types.len() <= slot {
            self.slot_types.resize(slot + 1, String::new());
        }
        self.slot_types[slot] = kind.into();
    }

    fn increment(&mut self, wide: bool) -> Result<()> {
        let (slot, amount) = if wide {
            (
                self.reader.u2()?,
                i32::from(i16::from_be_bytes(self.reader.bytes()?)),
            )
        } else {
            (
                usize::from(self.reader.u1()?),
                i32::from(i8::from_be_bytes(self.reader.bytes()?)),
            )
        };
        let Some(Local::Integer(Kind::Int, value)) = self.locals.get_mut(slot) else {
            return Err(self.reader.error("iinc requires an initialized int local"));
        };
        *value = value
            .and_then(IntegerBounds::single)
            .map(|value| IntegerBounds::exact(i64::from((value as i32).wrapping_add(amount))));
        self.uses_i32_add = true;
        let slot = self.slots[slot];
        self.code.extend([
            Instruction::Load(slot),
            Instruction::Push(f64::from(amount)),
            Instruction::Call(ADD_HELPER.into(), 2),
            Instruction::Store(slot),
        ]);
        Ok(())
    }

    fn wide(&mut self) -> Result<()> {
        if self.reader.u1()? != 0x84 {
            return Err(self
                .reader
                .error("unsupported instruction with wide prefix"));
        }
        self.increment(true)
    }

    fn local(&mut self, (slot, mut kind, write): (usize, Kind, bool)) -> Result<()> {
        let invalid = || self.reader.error("invalid or retyped local slot");
        let previous = self.locals.get(slot).copied().ok_or_else(invalid)?;
        if kind == Kind::Long
            && match (write, previous, self.stack.last()) {
                (true, _, Some(value)) => value.kind() == Kind::TextHandle,
                (false, Local::Integer(Kind::TextHandle, _), _) => true,
                _ => false,
            }
        {
            kind = Kind::TextHandle;
        }
        if kind == Kind::Array {
            kind = match (write, previous, self.stack.last()) {
                (true, _, Some(Value::Text(..))) | (false, Local::Text, _) => Kind::Text,
                (true, _, Some(Value::Array { .. })) | (false, Local::Array(_), _) => Kind::Array,
                (true, _, Some(Value::Builder(_))) | (false, Local::Builder(_), _) => Kind::Builder,
                (true, _, Some(Value::FileReference(_))) | (false, Local::FileReference(_), _) => {
                    Kind::FileReference
                }
                _ => return Err(self.reader.error("unsupported reference local")),
            };
        }
        if (slot == 0 && self.method.is_main())
            || matches!(previous, Local::Reserved | Local::Arguments)
            || matches!(previous, Local::Integer(other, _) if other != kind)
            || (previous == Local::Double && kind != Kind::Double)
            || (matches!(previous, Local::Array(_)) && kind != Kind::Array)
            || (matches!(previous, Local::Builder(_)) && kind != Kind::Builder)
            || (matches!(previous, Local::FileReference(_)) && kind != Kind::FileReference)
            || (previous == Local::Text && kind != Kind::Text)
            || (kind.width() == 2
                && !matches!(
                    self.locals.get(slot + 1),
                    Some(Local::Empty | Local::Reserved)
                ))
        {
            return Err(invalid());
        }
        if kind == Kind::Array {
            return self.array_local(slot, previous, write);
        }
        if kind == Kind::Builder {
            return self.builder_local(slot, previous, write);
        }
        if kind == Kind::FileReference {
            return self.file_local(slot, previous, write);
        }
        let mapped = self.slots[slot];
        if write {
            if self.branch_depth > 0 && previous == Local::Empty {
                if matches!(kind, Kind::Text | Kind::TextHandle) {
                    return Err(self
                        .reader
                        .error("text local must be initialized before a branch"));
                }
                self.branch_locals.insert(mapped);
            }
            if kind == Kind::Text {
                self.pop(kind)?;
                self.locals[slot] = Local::Text;
                self.text_revision += 1;
                self.set_slot_type(mapped, "text");
            } else if kind == Kind::Double {
                self.pop(kind)?;
                self.locals[slot] = Local::Double;
                self.set_slot_type(mapped, "real");
            } else if kind == Kind::TextHandle {
                self.pop(kind)?;
                self.locals[slot] = Local::Integer(kind, None);
                self.set_slot_type(mapped, "text");
            } else {
                self.locals[slot] = Local::Integer(kind, self.number_bounds(kind)?);
            }
            if kind.width() == 2 {
                self.locals[slot + 1] = Local::Reserved;
            }
            self.code.push(Instruction::Store(mapped));
        } else if kind == Kind::TextHandle {
            self.push(Value::Number(kind, None))?;
            self.code.push(Instruction::Load(mapped));
            self.materialize(Some("text"));
        } else if let Local::Integer(_, bounds) = previous {
            self.push_integer_bounds(kind, bounds, Instruction::Load(mapped), true)?;
        } else if previous == Local::Double {
            self.push_double(Instruction::Load(mapped), true)?;
        } else if previous == Local::Text {
            self.push(Value::Text(
                None,
                Some(TextLocal {
                    slot,
                    revision: self.text_revision,
                }),
            ))?;
            self.code.push(Instruction::Load(mapped));
            self.materialize(Some("text"));
        } else {
            return Err(self.reader.error("load before local initialization"));
        }
        Ok(())
    }

    fn literal(&mut self, opcode: u8) -> Result<()> {
        let (kind, value) = match opcode {
            0x02..=0x08 => (Kind::Int, i64::from(opcode) - 3),
            0x09..=0x0a => (Kind::Long, i64::from(opcode) - 9),
            0x0e..=0x0f => {
                return self.push_double(Instruction::PushReal(f64::from(opcode - 0x0e)), false);
            }
            0x10 => (
                Kind::Int,
                i64::from(i8::from_be_bytes(self.reader.bytes()?)),
            ),
            0x11 => (
                Kind::Int,
                i64::from(i16::from_be_bytes(self.reader.bytes()?)),
            ),
            0x12..=0x14 => {
                let index = if opcode == 0x12 {
                    self.reader.u1()?.into()
                } else {
                    self.reader.u2()?
                };
                match self.pool.get(index) {
                    Constant::Integer(value) if opcode != 0x14 => (Kind::Int, i64::from(*value)),
                    Constant::Long(value) if opcode == 0x14 => (Kind::Long, *value),
                    Constant::Double(value) if opcode == 0x14 => {
                        self.reader.expect(
                            value.is_finite() && value.to_bits() != (-0.0_f64).to_bits(),
                            "double literal is outside the portable subset",
                        )?;
                        return self.push_double(Instruction::PushReal(*value), false);
                    }
                    Constant::Text(index) if opcode != 0x14 => {
                        let text = self.pool.text(&self.reader, *index)?;
                        self.code.push(Instruction::TextValue(text.to_owned()));
                        return self.push(Value::Text(Some(text), None));
                    }
                    _ => return Err(Pool::invalid(&self.reader, index)),
                }
            }
            _ => return Err(self.reader.error("unknown literal instruction")),
        };
        self.push_integer(kind, Some(value), Instruction::Push(value as f64), false)
    }

    fn arithmetic(&mut self, opcode: u8) -> Result<()> {
        if opcode == 0x61 {
            return self.long_addition();
        }
        if matches!(opcode, 0x60 | 0x64 | 0x68) {
            return self.i32_arithmetic(opcode);
        }
        if matches!(opcode, 0x6c | 0x70) {
            return self.i32_division(opcode);
        }
        if opcode == 0x74 {
            return self.i32_negation();
        }
        let kind = if opcode & 1 == 0 {
            Kind::Int
        } else {
            Kind::Long
        };
        let right = self.number(kind)?.ok_or_else(|| {
            self.reader
                .error("arithmetic with variable integers is unsupported")
        })?;
        if opcode == 0x75 {
            return self.push_integer(kind, Some(-right), Instruction::Negate, true);
        }
        let left = self.number(kind)?.ok_or_else(|| {
            self.reader
                .error("arithmetic with variable integers is unsupported")
        })?;
        let (name, value) = match opcode & !1 {
            0x60 => ("add", left + right),
            0x64 => ("subtract", left - right),
            0x68 => (
                "multiply",
                left.checked_mul(right).ok_or_else(|| {
                    self.reader
                        .error("integer result exceeds the portable signed range")
                })?,
            ),
            0x6c if right != 0 => ("divide", left / right),
            0x70 if right != 0 => ("remainder", left % right),
            _ => {
                return Err(self
                    .reader
                    .error("division by zero is outside the supported subset"));
            }
        };
        self.push_integer(kind, Some(value), Instruction::Arithmetic(name), true)
    }

    fn double_arithmetic(&mut self, opcode: u8) -> Result<()> {
        self.pop(Kind::Double)?;
        let operation = match opcode {
            0x63 => "add",
            0x67 => "subtract",
            0x6b => "multiply",
            0x77 => return self.push_double(Instruction::RealNegate, true),
            _ => unreachable!("double arithmetic opcode is already selected"),
        };
        self.pop(Kind::Double)?;
        self.push_double(Instruction::RealArithmetic(operation), true)
    }

    fn virtual_call(&mut self) -> Result<()> {
        let (owner, name, descriptor) = self.pool.member(&mut self.reader, 10)?;
        if owner == text::STRING_BUILDER {
            return self.builder_call(name, descriptor);
        }
        if owner == text::STRING_CLASS {
            return self.string_call(name, descriptor);
        }
        self.output(owner, name, descriptor)
    }

    fn output(&mut self, owner: &str, name: &str, descriptor: &str) -> Result<()> {
        let invalid = || {
            self.reader.error(format!(
                "unsupported virtual method {owner}.{name}{descriptor}"
            ))
        };
        if owner != "java/io/PrintStream" || !matches!(name, "print" | "println") {
            return Err(invalid());
        }
        let value = match descriptor {
            "(I)V" => Some(self.pop(Kind::Int)?),
            "(J)V" => Some(self.pop(Kind::Long)?),
            "(D)V" => Some(self.pop(Kind::Double)?),
            "(Ljava/lang/String;)V" => Some(self.pop(Kind::Text)?),
            "()V" if name == "println" => None,
            _ => return Err(invalid()),
        };
        let stream = self.pop(Kind::PrintStream)?;
        let newline = name == "println";
        if matches!(stream, Value::PrintStream { error: true }) {
            return match value {
                Some(Value::Text(text, _)) => self.print_text(text, true, newline),
                None => {
                    self.code.push(Instruction::PrintErrorText("\n".into()));
                    Ok(())
                }
                _ => Err(self.reader.error("System.err requires literal text")),
            };
        }
        match value {
            Some(Value::Text(text, _)) => self.print_text(text, false, false)?,
            Some(Value::Number(Kind::Double, _)) => self.code.push(Instruction::PrintReal),
            Some(Value::Number(..) | Value::Utf16Length(_)) => {
                self.code.push(Instruction::PrintInteger);
            }
            _ => {}
        }
        if newline {
            self.code.push(Instruction::PrintNewline);
        }
        Ok(())
    }

    fn print_text(&mut self, text: Option<&str>, error: bool, newline: bool) -> Result<()> {
        if let Some(text) = text {
            if text
                .bytes()
                .any(|byte| byte < b' ' && !matches!(byte, b'\t' | b'\n' | b'\r' | 7 | 27))
            {
                return Err(self
                    .reader
                    .error("printed string contains an unsupported control character"));
            }
            if matches!(self.code.last(), Some(Instruction::TextValue(value)) if value == text) {
                self.code.pop();
                let instruction = if error {
                    let mut text = text.to_owned();
                    if newline {
                        text.push('\n');
                    }
                    Instruction::PrintErrorText(text)
                } else {
                    Instruction::PrintText(text.to_owned())
                };
                self.code.push(instruction);
                return Ok(());
            }
        }
        if error {
            return Err(self.reader.error("System.err requires literal text"));
        }
        self.code.push(Instruction::PrintTextValue);
        Ok(())
    }

    fn invoke_static(&mut self) -> Result<()> {
        let (owner, name, descriptor) = self.pool.member(&mut self.reader, 10)?;
        if self.invoke_file_method(owner, name, descriptor)? {
            return Ok(());
        }
        if self.invoke_host_method(owner, name, descriptor)? {
            return Ok(());
        }
        let method = self.methods.iter().find(|method| {
            method.is_static_helper() && method.name == name && method.descriptor == descriptor
        });
        let Some(method) = method.filter(|_| owner == self.owner) else {
            return Err(self.reader.error(format!(
                "unsupported static method {owner}.{name}{descriptor}"
            )));
        };
        for &kind in method.parameters().iter().rev() {
            if let Kind::PrimitiveArray(descriptor) = kind {
                let (id, _) = self.pop_array()?;
                self.reader.expect(
                    self.arrays[id].descriptor == descriptor,
                    "array argument does not match the primitive type",
                )?;
                self.arrays[id].unknown_elements = true;
            } else {
                self.pop(kind)?;
            }
        }
        self.code.push(Instruction::Call(
            method.binding(),
            method.parameters().len(),
        ));
        if let Some(kind) = method.result() {
            if kind == Kind::Text {
                self.push(Value::Text(None, None))?;
            } else {
                self.push(Value::Number(kind, None))?;
            }
            self.materialize(kind.machine_type());
        }
        Ok(())
    }

    fn validate_frame(&mut self) -> Result<()> {
        let Some(frame) = self.frames.at_instruction(&self.reader)? else {
            return Ok(());
        };
        validate_types(
            &self.reader,
            &frame.stack,
            self.stack.iter().map(|value| match value {
                Value::Array { id, .. } => Verification::Object(self.arrays[*id].descriptor),
                Value::Builder(slot) => text::builder_verification(*slot, self.pending_builder),
                Value::FileReference(reference) => Verification::Object(reference.descriptor()),
                value => value.kind().verification(),
            }),
            "operand stack",
        )?;
        let locals = frame.locals.clone();
        self.validate_locals(&locals)
    }

    fn validate_locals(&mut self, verification: &[Verification<'pool>]) -> Result<()> {
        let mut slot = 0;
        for &kind in verification {
            if kind == Verification::Top {
                self.locals[slot] = Local::Empty;
            } else {
                let actual = match self.locals[slot] {
                    Local::Integer(kind, _) => kind.verification(),
                    Local::Double => Verification::Double,
                    Local::Array(id) => Verification::Object(self.arrays[id].descriptor),
                    Local::Builder(slot) => text::builder_verification(slot, self.pending_builder),
                    Local::FileReference(reference) => Verification::Object(reference.descriptor()),
                    Local::Arguments => Verification::Object(ARGUMENTS_CLASS),
                    Local::Text => Kind::Text.verification(),
                    _ => Verification::Top,
                };
                self.reader.expect(
                    kind == actual,
                    "stack map locals do not match the incoming frame",
                )?;
            }
            slot += kind.width();
        }
        self.locals[slot..].fill(Local::Empty);
        Ok(())
    }

    fn instruction(&mut self, opcode: u8) -> Result<()> {
        if let Some(local) = local_operation(&mut self.reader, opcode)? {
            return self.local(local);
        }
        match opcode {
            0x02..=0x0a | 0x0e..=0x14 => self.literal(opcode)?,
            0x2e | 0x2f | 0x31 | 0x33 | 0x4f | 0x52 | 0x54 => self.array_element(opcode)?,
            0x60..=0x61 | 0x64..=0x65 | 0x68..=0x69 | 0x6c..=0x6d | 0x70..=0x71 | 0x74..=0x75 => {
                self.arithmetic(opcode)?
            }
            0x63 | 0x67 | 0x6b | 0x77 => self.double_arithmetic(opcode)?,
            0x84 => self.increment(false)?,
            0x85 | 0x88 => self.convert_integer(opcode)?,
            0x94 => {
                self.reader.expect(
                    self.reader.offset < self.reader.end
                        && matches!(self.reader.source[self.reader.offset], 0x99..=0x9e),
                    "lcmp requires an immediate comparison with zero",
                )?;
                self.pop(Kind::Long)?;
                self.pop(Kind::Long)?;
                // Keep the machine operands until the branch consumes this marker.
                self.push(Value::LongComparison)?;
            }
            0xb2 => {
                let field = self.pool.member(&mut self.reader, 9)?;
                if !matches!(field, ("java/lang/System", "out" | "err", PRINT_STREAM)) {
                    return Err(self
                        .reader
                        .error(format!("unsupported static field {}.{}", field.0, field.1)));
                }
                self.push(Value::PrintStream {
                    error: field.1 == "err",
                })?;
            }
            0x58 => {
                self.pop(Kind::Long)?;
                self.code.push(Instruction::Pop);
            }
            0x57 => {
                let kind = match self.stack.last() {
                    Some(Value::PrintStream { .. }) => Kind::PrintStream,
                    Some(Value::FileReference(_)) => Kind::FileReference,
                    _ => Kind::Builder,
                };
                self.pop(kind)?;
            }
            0x59 => {
                if let Some(Value::Array { id, .. }) = self.stack.last() {
                    self.push_array(*id)?;
                } else {
                    let builder = self.pop(Kind::Builder)?;
                    self.push(builder)?;
                    self.push(builder)?;
                }
            }
            0x5b => {
                // Move the output receiver below a category 2 long without emitting it.
                let receiver = self.pop(Kind::PrintStream)?;
                let value = self.pop(Kind::Long)?;
                self.push(receiver)?;
                self.push(value)?;
                self.push(receiver)?;
            }
            0xb6 => self.virtual_call()?,
            0xb7 => self.initialize_builder()?,
            0xb8 => self.invoke_static()?,
            0xbb => self.new_builder()?,
            0xc4 => self.wide()?,
            0xbc => self.new_array()?,
            0xbd => self.new_file_arguments()?,
            0xbe if matches!(self.stack.last(), Some(Value::Utf8Bytes)) => {
                self.pop(Kind::PrimitiveArray("[B"))?;
                self.push_integer(
                    Kind::Int,
                    None,
                    Instruction::HostIo(HostIo::TextUtf8Length),
                    true,
                )?;
            }
            0xbe => {
                let (id, _) = self.pop_array()?;
                self.push_integer(
                    Kind::Int,
                    self.arrays[id].length,
                    Instruction::ArrayLength,
                    true,
                )?;
            }
            _ => {
                return Err(self
                    .reader
                    .error(format!("unsupported opcode 0x{opcode:x}")));
            }
        }
        Ok(())
    }

    fn forward_target(
        &mut self,
        position: usize,
        limit: usize,
        shared_exit: Option<usize>,
        cycle: Option<flow::Loop>,
    ) -> Result<usize> {
        let delta = isize::from(i16::from_be_bytes(self.reader.bytes()?));
        let destination = position.checked_add_signed(delta);
        // javac can thread a final if through the pre-tested loop's goto.
        // Merge the paths at that goto, then validate the common backedge.
        if let Some(active) = cycle
            && active.backedge == limit
            && position > active.condition
            && destination == Some(active.header)
            && self.frames.frame_at(active.header).is_some()
        {
            return Ok(limit);
        }
        let target = destination
            .filter(|target| {
                *target >= self.reader.offset
                    && (*target <= limit || Some(*target) == shared_exit)
                    && *target < self.reader.end
            })
            .ok_or_else(|| {
                self.reader
                    .error("unsupported branch outside the enclosing forward region")
            })?;
        self.reader.expect(
            self.frames.frame_at(target).is_some(),
            "branch target has no stack map frame",
        )?;
        Ok(target)
    }

    fn require_empty_stack(&self) -> Result<()> {
        self.reader.expect(
            self.stack.is_empty(),
            "conditional branches require an empty operand stack",
        )
    }

    fn enter_region(&mut self) -> Result<()> {
        self.branch_depth += 1;
        self.reader.expect(
            self.branch_depth <= MAX_BRANCH_DEPTH,
            "conditional nesting exceeds the supported depth",
        )
    }

    fn branch_condition(&mut self, opcode: u8) -> Result<&'static str> {
        const RELATIONS: [&str; 6] = [
            "equal",
            "notEqual",
            "less",
            "greaterOrEqual",
            "greater",
            "lessOrEqual",
        ];
        let relation = RELATIONS[usize::from(opcode - 0x99) % RELATIONS.len()];
        let value = self.pop(Kind::Int)?;
        if opcode >= 0x9f {
            self.pop(Kind::Int)?;
        } else if !matches!(value, Value::LongComparison) {
            self.code.push(Instruction::Push(0.0));
        }
        Ok(relation)
    }

    fn branch(
        &mut self,
        opcode: u8,
        position: usize,
        limit: usize,
        shared_exit: Option<usize>,
        cycle: Option<flow::Loop>,
    ) -> Result<Option<usize>> {
        self.enter_region()?;
        let target = self.forward_target(position, limit, None, cycle)?;
        let relation = self.branch_condition(opcode)?;
        if self.constant_branch(relation, position, target, limit)? {
            self.branch_depth -= 1;
            return Ok(None);
        }
        self.require_empty_stack()?;
        let otherwise = format!("jvm_else{position}");
        let done = format!("jvm_join{position}");
        self.code
            .push(Instruction::CompareJump(relation, otherwise.clone()));
        let incoming = self.locals.clone();
        // javac can give both arms of a nested conditional its enclosing join.
        let then_exit = self
            .flow
            .forward_jumps
            .get(&target)
            .copied()
            .filter(|&jump| jump <= limit && self.frames.frame_at(jump).is_some())
            .or(shared_exit);
        // Nested branches can share a threaded backedge only when this
        // arm extends all the way to the same loop's goto.
        let tail_loop = cycle.filter(|active| active.backedge == target);
        let join = self.section(target, Some(limit), tail_loop, then_exit)?;
        self.require_empty_stack()?;
        let then = std::mem::replace(&mut self.locals, incoming);
        self.code.extend([
            Instruction::Jump(done.clone()),
            Instruction::Label(otherwise),
        ]);
        let mut exit = None;
        let mut else_exit = SectionExit::FallThrough;
        if let SectionExit::Jump(join) = join {
            if join > limit {
                else_exit = self.section(limit, Some(limit), None, shared_exit)?;
                self.reader.expect(
                    Some(join) == shared_exit
                        && (else_exit == SectionExit::Return
                            || else_exit == SectionExit::Jump(join)),
                    "conditional arms must reach the shared join",
                )?;
                exit = Some(join);
            } else {
                else_exit = self.section(join, None, None, None)?;
            }
            self.require_empty_stack()?;
        }
        // A returning arm cannot supply locals to the surviving path.
        if else_exit == SectionExit::Return {
            self.locals = then;
        } else if join != SectionExit::Return {
            self.merge_locals(then);
        }
        self.code.push(Instruction::Label(done));
        self.branch_depth -= 1;
        Ok(exit)
    }

    fn merge_locals(&mut self, then: Vec<Local>) {
        self.locals
            .iter_mut()
            .zip(then)
            .for_each(|(current, other)| *current = current.merge(other));
    }

    fn section(
        &mut self,
        end: usize,
        jump_limit: Option<usize>,
        current_loop: Option<flow::Loop>,
        shared_exit: Option<usize>,
    ) -> Result<SectionExit> {
        while self.reader.offset < end {
            self.validate_frame()?;
            let position = self.reader.offset;
            if let Some(cycle) = current_loop
                && self.lift_tail(cycle, end)?
            {
                continue;
            }
            if let Some(cycle) = self.flow.loops.get(&position).copied()
                && current_loop.is_none_or(|current| position != current.header)
            {
                self.lift_loop(cycle, end)?;
                continue;
            }
            let opcode = self.reader.u1()?;
            self.reader.expect(
                self.pending_builder.is_none() || matches!(opcode, 0x59 | 0xb7),
                "new StringBuilder requires immediate construction",
            )?;
            self.reader.expect(
                !matches!(self.stack.last(), Some(Value::Utf8Bytes)) || opcode == 0xbe,
                "String.getBytes requires immediate arraylength",
            )?;
            match opcode {
                0xac..=0xb1 => {
                    self.reader.expect(
                        self.reader.offset == end,
                        "return must end the current region",
                    )?;
                    self.return_value(opcode)?;
                    return Ok(SectionExit::Return);
                }
                0xa7 if position + 3 == end && jump_limit.is_some() => {
                    return self
                        .forward_target(
                            position,
                            jump_limit.expect("a trailing jump is allowed"),
                            shared_exit,
                            None,
                        )
                        .map(SectionExit::Jump);
                }
                0x99..=0xa4 => {
                    if let Some(current) = current_loop
                        && current.backedge == end
                        && self.lift_legacy_break(opcode, position, current)?
                    {
                        continue;
                    }
                    if let Some(exit) =
                        self.branch(opcode, position, end, shared_exit, current_loop)?
                    {
                        return Ok(SectionExit::Jump(exit));
                    }
                }
                _ => self.instruction(opcode)?,
            }
        }
        self.reader.expect(
            self.reader.offset == end && self.branch_depth > 0,
            "expected an instruction boundary or terminal return",
        )?;
        Ok(SectionExit::FallThrough)
    }

    fn return_value(&mut self, opcode: u8) -> Result<()> {
        let kind = match opcode {
            0xac => Some(Kind::Int),
            0xad => Some(Kind::Long),
            0xaf => Some(Kind::Double),
            0xb0 => Some(Kind::Text),
            0xb1 => None,
            _ => {
                return Err(self
                    .reader
                    .error("return does not match the method descriptor"));
            }
        };
        self.reader.expect(
            kind == self.method.result(),
            "return does not match the method descriptor",
        )?;
        if let Some(kind) = kind {
            self.pop(kind)?;
            self.code.push(Instruction::Return);
        } else {
            self.code.push(Instruction::ReturnNothing);
        }
        Ok(())
    }

    fn read(mut self) -> Result<Vec<Procedure>> {
        self.section(self.reader.end, None, None, None)?;
        self.frames.finish(&self.reader)?;
        self.reader.finish()?;
        self.reader.expect(
            self.stack.is_empty(),
            "unexpected values on the instruction stack at return",
        )?;
        let result = self.method.result();
        let initializers = self.branch_locals.into_iter().flat_map(|slot| {
            let zero = if self.slot_types.get(slot).is_some_and(|kind| kind == "real") {
                Instruction::PushReal(0.0)
            } else {
                Instruction::Push(0.0)
            };
            [zero, Instruction::Store(slot)]
        });
        let code = initializers.chain(self.code).collect();
        let method = Procedure {
            name: self.method.binding(),
            parameter_count: self.method.parameters().len(),
            slot_count: self.slot_names.len(),
            slot_arrays: vec![false; self.slot_names.len()],
            slot_types: self.slot_types,
            return_type: result
                .and_then(Kind::machine_type)
                .unwrap_or_default()
                .into(),
            slot_names: self.slot_names,
            returns: result.is_some(),
            max_depth: self.stack_limit as i64,
            comments: Vec::new(),
            code,
        };
        let mut functions = vec![method];
        if self.uses_i32_add {
            functions.push(i32_add_procedure(ADD_HELPER.into()));
        }
        if self.uses_i32_subtract {
            functions.push(i32_subtract_procedure(
                SUBTRACT_HELPER.into(),
                ADD_HELPER.into(),
            ));
        }
        if self.uses_i32_multiply {
            functions.push(i32_operations::multiply(
                MULTIPLY_HELPER.into(),
                ADD_HELPER.into(),
            ));
        }
        if self.uses_i32_divide {
            functions.push(arithmetic::division_procedure());
        }
        if self.uses_i32_remainder {
            functions.push(signed_remainder_procedure(REMAINDER_HELPER.into()));
        }
        self.array_checks.append(&mut functions);
        Ok(functions)
    }
}

/// Decode the supported subset of JVM class files.
pub fn read_jvm_class(source: &[u8]) -> Result<LoweredProgram> {
    let mut reader = Reader {
        source,
        offset: 0,
        end: source.len(),
    };
    reader.expect(
        source.len() <= MAX_BYTES,
        "class exceeds the supported size",
    )?;
    let magic = reader.u4()?;
    reader.expect(magic == 0xcafebabe, "expected JVM class file magic")?;
    let minor = reader.u2()?;
    let major = reader.u2()?;
    if minor != 0 || !(46..=65).contains(&major) {
        return Err(reader.error(format!("unsupported class file version {major}.{minor}")));
    }
    let pool = Pool::read(&mut reader)?;
    let flags = reader.u2()?;
    reader.expect(
        matches!(flags, 0x20 | 0x21 | 0x30 | 0x31),
        "unsupported class flags",
    )?;
    let class = reader.u2()?;
    let class = pool.class_name(&reader, class)?;
    let superclass = reader.u2()?;
    reader.expect(
        pool.class_name(&reader, superclass)? == "java/lang/Object",
        "unsupported superclass",
    )?;
    let interfaces = reader.u2()?;
    reader.expect(interfaces == 0, "interfaces are unsupported")?;
    let fields = reader.u2()?;
    reader.expect(fields == 0, "fields are unsupported")?;
    let program = if major == 46
        && class == "Program"
        && pool
            .0
            .iter()
            .any(|c| matches!(c, Constant::Utf8(s) if s.starts_with(typed::PREFIX)))
    {
        typed::read(&mut reader, &pool)?
    } else {
        read_methods(&mut reader, &pool, class, major)?
    };
    attributes(&mut reader, &pool, |body, name| {
        debug_attribute(body, name, &pool, false)
    })?;
    reader.finish()?;
    Ok(program)
}
