//! Java class files, JVMS §4, with a subset of §6 instructions.

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_reader_shared::{
    i32_add_procedure, i32_subtract_procedure, signed_remainder_procedure,
};
use crate::meta::GrammarError;
use std::collections::{BTreeMap, BTreeSet};

#[path = "machine_reader_jvm_arrays.rs"]
mod arrays;
#[path = "machine_reader_jvm_files.rs"]
mod files;
#[path = "machine_reader_jvm_flow.rs"]
mod flow;
#[path = "machine_reader_jvm_methods.rs"]
mod methods;
#[path = "machine_reader_jvm_text.rs"]
mod text;
use methods::{Method, read_methods};

const MAX_BYTES: usize = 4 * 1024 * 1024;
const MAX_CONSTANTS: usize = 4096;
const MAX_INSTRUCTIONS: usize = 512;
const MAX_BRANCH_DEPTH: usize = 32;
const PRINT_STREAM: &str = "Ljava/io/PrintStream;";
const ARGUMENTS_CLASS: &str = "[Ljava/lang/String;";
const ADD_HELPER: &str = "jvm_i32_add";
const SUBTRACT_HELPER: &str = "jvm_i32_subtract";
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
                7 => Constant::Class(reader.u2()?),
                8 => Constant::Text(reader.u2()?),
                9 | 10 => Constant::Member(tag, reader.u2()?, reader.u2()?),
                12 => Constant::NameAndType(reader.u2()?, reader.u2()?),
                _ => return Err(reader.error(format!("unsupported constant pool tag {tag}"))),
            };
            let wide = matches!(entry, Constant::Long(_));
            entries.push(entry);
            if wide {
                reader.expect(
                    entries.len() < count,
                    "missing second constant pool entry for long",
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
enum Verification<'pool> {
    Top,
    Integer,
    Float,
    Double,
    Long,
    Null,
    UninitializedThis,
    Object(&'pool str),
    Uninitialized(usize),
}

impl Verification<'_> {
    fn width(self) -> usize {
        if matches!(self, Self::Long | Self::Double) {
            2
        } else {
            1
        }
    }
}

fn verification_type<'pool>(
    body: &mut Reader<'_>,
    pool: &'pool Pool,
    code: &Reader<'_>,
) -> Result<Verification<'pool>> {
    Ok(match body.u1()? {
        0 => Verification::Top,
        1 => Verification::Integer,
        2 => Verification::Float,
        3 => Verification::Double,
        4 => Verification::Long,
        5 => Verification::Null,
        6 => Verification::UninitializedThis,
        7 => {
            let index = body.u2()?;
            Verification::Object(pool.class_name(body, index)?)
        }
        8 => {
            let offset = code.offset + body.u2()?;
            body.expect(
                offset < code.end && code.source[offset] == 0xbb,
                "uninitialized verification type must name a new instruction",
            )?;
            Verification::Uninitialized(offset)
        }
        tag => return Err(body.error(format!("invalid verification type tag {tag}"))),
    })
}

fn verification_types<'pool>(
    body: &mut Reader<'_>,
    pool: &'pool Pool,
    code: &Reader<'_>,
    count: usize,
    limit: usize,
) -> Result<Vec<Verification<'pool>>> {
    body.expect(count <= limit, "too many stack map verification types")?;
    (0..count)
        .map(|_| verification_type(body, pool, code))
        .collect()
}

#[derive(Clone)]
struct StackFrame<'pool> {
    offset: usize,
    locals: Vec<Verification<'pool>>,
    stack: Vec<Verification<'pool>>,
}

#[derive(Default)]
struct StackMaps<'pool> {
    frames: Vec<StackFrame<'pool>>,
    index: usize,
}

impl<'pool> StackMaps<'pool> {
    fn frame_at(&self, offset: usize) -> Option<&StackFrame<'pool>> {
        self.frames.iter().find(|frame| frame.offset == offset)
    }

    fn read(
        body: &mut Reader<'_>,
        pool: &'pool Pool,
        code: &Reader<'_>,
        initial: Vec<Verification<'pool>>,
        local_limit: usize,
        stack_limit: usize,
    ) -> Result<Self> {
        let count = body.u2()?;
        body.expect(
            count <= MAX_INSTRUCTIONS && count <= code.end - code.offset,
            "too many stack map frames",
        )?;
        let mut offset = code.offset - 1;
        let mut locals = initial;
        let mut frames = Vec::with_capacity(count);
        for _ in 0..count {
            let tag = body.u1()?;
            if (128..=246).contains(&tag) {
                return Err(body.error(format!("reserved stack map frame tag {tag}")));
            }
            let delta = if tag < 128 {
                usize::from(tag % 64)
            } else {
                body.u2()?
            };
            offset += delta + 1;
            body.expect(
                offset < code.end,
                "stack map frame offset is outside the code",
            )?;
            let mut stack = Vec::new();
            match tag {
                64..=127 | 247 => stack.push(verification_type(body, pool, code)?),
                248..=250 => {
                    let removed = usize::from(251 - tag);
                    body.expect(
                        removed <= locals.len(),
                        "stack map chop frame removes too many locals",
                    )?;
                    locals.truncate(locals.len() - removed);
                }
                252..=254 => {
                    locals.extend(verification_types(
                        body,
                        pool,
                        code,
                        usize::from(tag - 251),
                        local_limit,
                    )?);
                }
                255 => {
                    let count = body.u2()?;
                    locals = verification_types(body, pool, code, count, local_limit)?;
                    let count = body.u2()?;
                    stack = verification_types(body, pool, code, count, stack_limit)?;
                }
                _ => {}
            }
            let size =
                |types: &[Verification<'_>]| types.iter().map(|kind| kind.width()).sum::<usize>();
            body.expect(
                size(&locals) <= local_limit && size(&stack) <= stack_limit,
                "stack map frame exceeds max_locals or max_stack",
            )?;
            frames.push(StackFrame {
                offset,
                locals: locals.clone(),
                stack,
            });
        }
        Ok(Self { frames, index: 0 })
    }

    fn at_instruction(&mut self, code: &Reader<'_>) -> Result<Option<&StackFrame<'pool>>> {
        let Some(frame) = self.frames.get(self.index) else {
            return Ok(None);
        };
        code.expect(
            frame.offset >= code.offset,
            "stack map frame is not at an instruction boundary",
        )?;
        if frame.offset == code.offset {
            self.index += 1;
            return Ok(Some(frame));
        }
        Ok(None)
    }

    fn finish(&self, code: &Reader<'_>) -> Result<()> {
        code.expect(
            self.index == self.frames.len(),
            "stack map frame is not at an instruction boundary",
        )
    }
}

fn validate_types<'pool>(
    code: &Reader<'_>,
    expected: &[Verification<'pool>],
    actual: impl Iterator<Item = Verification<'pool>>,
    location: &str,
) -> Result<()> {
    if expected.iter().copied().eq(actual) {
        return Ok(());
    }
    Err(code.error(format!(
        "stack map {location} does not match the incoming frame"
    )))
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Int,
    Long,
    Array,
    Builder,
    FileReference,
    Text,
    Stdout,
}

impl Kind {
    fn name(self) -> &'static str {
        match self {
            Self::Int => "int",
            Self::Long => "long",
            Self::Array => "array",
            Self::Builder => "StringBuilder",
            Self::FileReference => "JVM file reference",
            Self::Text => "text",
            Self::Stdout => "stdout",
        }
    }

    fn width(self) -> usize {
        if self == Self::Long { 2 } else { 1 }
    }

    fn verification(self) -> Verification<'static> {
        match self {
            Self::Int => Verification::Integer,
            Self::Long => Verification::Long,
            Self::Text => Verification::Object("java/lang/String"),
            Self::Stdout => Verification::Object("java/io/PrintStream"),
            Self::Array | Self::FileReference => Verification::Top,
            Self::Builder => Verification::Object(text::STRING_BUILDER),
        }
    }
}

struct PrimitiveArray {
    descriptor: &'static str,
    length: i64,
    slot: usize,
    elements: BTreeMap<i64, Option<i64>>,
    unknown_elements: bool,
}

#[derive(Clone, Copy)]
enum Value<'a> {
    Number(Kind, Option<i64>),
    Array { id: usize, load: usize },
    Builder(usize),
    FileReference(files::Reference),
    Text(Option<&'a str>),
    Stdout,
}

impl Value<'_> {
    fn kind(self) -> Kind {
        match self {
            Self::Number(kind, _) => kind,
            Self::Array { .. } => Kind::Array,
            Self::Builder(_) => Kind::Builder,
            Self::FileReference(_) => Kind::FileReference,
            Self::Text(_) => Kind::Text,
            Self::Stdout => Kind::Stdout,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Local {
    Empty,
    Reserved,
    Arguments,
    Integer(Kind, Option<i64>),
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
        (0x19, 0x2a, Kind::Array, false),
        (0x36, 0x3b, Kind::Int, true),
        (0x37, 0x3f, Kind::Long, true),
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
    uses_i32_remainder: bool,
    uses_array_index: bool,
    branch_depth: usize,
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

    fn number(&mut self, kind: Kind) -> Result<Option<i64>> {
        match self.pop(kind)? {
            Value::Number(_, value) => Ok(value),
            _ => Err(self.reader.error("expected an integer")),
        }
    }

    fn push_integer(
        &mut self,
        kind: Kind,
        value: Option<i64>,
        instruction: Instruction,
        materialize: bool,
    ) -> Result<()> {
        self.reader.expect(
            value.is_none_or(|value| (i64::from(i32::MIN)..=i64::from(i32::MAX)).contains(&value)),
            "integer result exceeds the portable signed range",
        )?;
        self.push(Value::Number(kind, value))?;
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
        *value = value.map(|value| i64::from((value as i32).wrapping_add(amount)));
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
        if kind == Kind::Array {
            kind = match (write, previous, self.stack.last()) {
                (true, _, Some(Value::Text(_))) | (false, Local::Text, _) => Kind::Text,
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
            || (matches!(previous, Local::Array(_)) && kind != Kind::Array)
            || (matches!(previous, Local::Builder(_)) && kind != Kind::Builder)
            || (matches!(previous, Local::FileReference(_)) && kind != Kind::FileReference)
            || (previous == Local::Text && kind != Kind::Text)
            || (kind == Kind::Long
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
                if kind == Kind::Text {
                    return Err(self
                        .reader
                        .error("text local must be initialized before a branch"));
                }
                self.branch_locals.insert(mapped);
            }
            if kind == Kind::Text {
                self.pop(kind)?;
                self.locals[slot] = Local::Text;
                self.set_slot_type(mapped, "text");
            } else {
                self.locals[slot] = Local::Integer(kind, self.number(kind)?);
            }
            if kind == Kind::Long {
                self.locals[slot + 1] = Local::Reserved;
            }
            self.code.push(Instruction::Store(mapped));
        } else if let Local::Integer(_, value) = previous {
            self.push_integer(kind, value, Instruction::Load(mapped), true)?;
        } else if previous == Local::Text {
            self.push(Value::Text(None))?;
            self.code.push(Instruction::Load(mapped));
            self.materialize(Some("text"));
        } else {
            return Err(self.reader.error("load before local initialization"));
        }
        Ok(())
    }

    fn push_array(&mut self, id: usize) -> Result<()> {
        self.push(Value::Array {
            id,
            load: self.code.len(),
        })?;
        self.code.push(Instruction::Load(self.arrays[id].slot));
        Ok(())
    }

    fn pop_array(&mut self) -> Result<(usize, usize)> {
        match self.pop(Kind::Array)? {
            Value::Array { id, load } => Ok((id, load)),
            _ => Err(self.reader.error("expected an array")),
        }
    }

    fn array_local(&mut self, slot: usize, previous: Local, write: bool) -> Result<()> {
        if write {
            let (id, load) = self.pop_array()?;
            // Reference locals select the single variable created at allocation.
            self.locals[slot] = Local::Array(id);
            self.code.remove(load);
        } else if let Local::Array(id) = previous {
            self.push_array(id)?;
        } else {
            return Err(self.reader.error("load before local initialization"));
        }
        Ok(())
    }

    fn new_array(&mut self) -> Result<()> {
        let tag = self.reader.u1()?;
        let descriptor = match tag {
            4 => "[Z",
            10 => "[I",
            _ => {
                return Err(self
                    .reader
                    .error(format!("unsupported primitive array type {tag}")));
            }
        };
        let length = self
            .number(Kind::Int)?
            .filter(|length| *length >= 0)
            .ok_or_else(|| {
                self.reader
                    .error("variable or negative array length is outside the supported subset")
            })?;
        let slot = self.slot_names.len();
        let id = self.arrays.len();
        self.arrays.push(PrimitiveArray {
            descriptor,
            length,
            slot,
            elements: BTreeMap::new(),
            unknown_elements: false,
        });
        self.slot_names.push(format!("jvm_array{slot}"));
        self.code.extend([
            Instruction::Push(0.0),
            Instruction::NewArray,
            Instruction::Store(slot),
        ]);
        self.push_array(id)
    }

    fn array_element(&mut self, opcode: u8) -> Result<()> {
        let write = matches!(opcode, 0x4f | 0x54);
        let boolean = matches!(opcode, 0x33 | 0x54);
        let value = if write {
            Some(self.number(Kind::Int)?)
        } else {
            None
        };
        let index = self.number(Kind::Int)?;
        let (id, _) = self.pop_array()?;
        let array = &self.arrays[id];
        self.reader.expect(
            array.descriptor == if boolean { "[Z" } else { "[I" },
            "array element opcode does not match the primitive type",
        )?;
        if let Some(index) = index {
            self.reader.expect(
                (0..array.length).contains(&index),
                "array index is outside the supported bounds",
            )?;
        } else {
            self.check_array_index(array.length, write);
        }
        let array = &mut self.arrays[id];
        if let Some(value) = value {
            if boolean && !matches!(value, Some(0 | 1)) {
                // bastore keeps the low bit, including for a negative input.
                self.code.extend([
                    Instruction::Push(2.0),
                    Instruction::Arithmetic("remainder"),
                    Instruction::Push(2.0),
                    Instruction::Arithmetic("add"),
                    Instruction::Push(2.0),
                    Instruction::Arithmetic("remainder"),
                ]);
            }
            let stored = value.map(|value| if boolean { value & 1 } else { value });
            if let Some(index) = index {
                array
                    .elements
                    .insert(index, if self.branch_depth == 0 { stored } else { None });
            } else {
                array.unknown_elements = true;
            }
            self.code.push(Instruction::StoreElement);
        } else {
            let value = index
                .filter(|_| !array.unknown_elements)
                .and_then(|index| array.elements.get(&index).copied().unwrap_or(Some(0)));
            self.push_integer(Kind::Int, value, Instruction::LoadElement, true)?;
        }
        Ok(())
    }

    fn literal(&mut self, opcode: u8) -> Result<()> {
        let (kind, value) = match opcode {
            0x02..=0x08 => (Kind::Int, i64::from(opcode) - 3),
            0x09..=0x0a => (Kind::Long, i64::from(opcode) - 9),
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
                    Constant::Text(index) if opcode != 0x14 => {
                        let text = self.pool.text(&self.reader, *index)?;
                        self.code.push(Instruction::TextValue(text.to_owned()));
                        return self.push(Value::Text(Some(text)));
                    }
                    _ => return Err(Pool::invalid(&self.reader, index)),
                }
            }
            _ => return Err(self.reader.error("unknown literal instruction")),
        };
        self.push_integer(kind, Some(value), Instruction::Push(value as f64), false)
    }

    fn arithmetic(&mut self, opcode: u8) -> Result<()> {
        if matches!(opcode, 0x60 | 0x64) {
            return self.i32_arithmetic(opcode);
        }
        if opcode == 0x70 {
            let right = self.number(Kind::Int)?;
            let left = self.number(Kind::Int)?;
            if right == Some(0) {
                return Err(self
                    .reader
                    .error("division by zero is outside the supported subset"));
            }
            self.uses_i32_remainder = true;
            return self.push_integer(
                Kind::Int,
                left.zip(right).map(|(left, right)| left % right),
                Instruction::Call(REMAINDER_HELPER.into(), 2),
                true,
            );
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
        if matches!(opcode, 0x74 | 0x75) {
            return self.push_integer(kind, Some(-right), Instruction::Negate, true);
        }
        let left = self.number(kind)?.ok_or_else(|| {
            self.reader
                .error("arithmetic with variable integers is unsupported")
        })?;
        let (name, value) = match opcode & !1 {
            0x60 => ("add", left + right),
            0x64 => ("subtract", left - right),
            0x68 => ("multiply", left * right),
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

    fn i32_arithmetic(&mut self, opcode: u8) -> Result<()> {
        let right = self.number(Kind::Int)?;
        let left = self.number(Kind::Int)?;
        let subtract = opcode == 0x64;
        let value = left.zip(right).map(|(left, right)| {
            let (left, right) = (left as i32, right as i32);
            i64::from(if subtract {
                left.wrapping_sub(right)
            } else {
                left.wrapping_add(right)
            })
        });
        self.uses_i32_add = true;
        self.uses_i32_subtract |= subtract;
        let name = if subtract {
            SUBTRACT_HELPER
        } else {
            ADD_HELPER
        };
        self.push_integer(Kind::Int, value, Instruction::Call(name.into(), 2), true)
    }

    fn virtual_call(&mut self) -> Result<()> {
        let (owner, name, descriptor) = self.pool.member(&mut self.reader, 10)?;
        if owner == text::STRING_BUILDER {
            return self.builder_call(name, descriptor);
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
            "(Ljava/lang/String;)V" => Some(self.pop(Kind::Text)?),
            "()V" if name == "println" => None,
            _ => return Err(invalid()),
        };
        self.pop(Kind::Stdout)?;
        match value {
            Some(Value::Text(text)) => self.print_text(text)?,
            Some(Value::Number(..)) => self.code.push(Instruction::PrintInteger),
            _ => {}
        }
        if name == "println" {
            self.code.push(Instruction::PrintNewline);
        }
        Ok(())
    }

    fn print_text(&mut self, text: Option<&str>) -> Result<()> {
        if let Some(text) = text {
            if text
                .bytes()
                .any(|byte| byte < b' ' && !matches!(byte, b'\t' | b'\n' | b'\r'))
            {
                return Err(self
                    .reader
                    .error("printed string contains an unsupported control character"));
            }
            if matches!(self.code.last(), Some(Instruction::TextValue(value)) if value == text) {
                self.code.pop();
                self.code.push(Instruction::PrintText(text.to_owned()));
                return Ok(());
            }
        }
        self.code.push(Instruction::PrintTextValue);
        Ok(())
    }

    fn invoke_static(&mut self) -> Result<()> {
        let (owner, name, descriptor) = self.pool.member(&mut self.reader, 10)?;
        if self.invoke_file_method(owner, name, descriptor)? {
            return Ok(());
        }
        let method = self.methods.iter().find(|method| {
            method.is_private_static() && method.name == name && method.descriptor == descriptor
        });
        let Some(method) = method.filter(|_| owner == self.owner) else {
            return Err(self.reader.error(format!(
                "unsupported static method {owner}.{name}{descriptor}"
            )));
        };
        for &kind in method.parameters().iter().rev() {
            self.pop(kind)?;
        }
        self.code.push(Instruction::Call(
            method.binding(),
            method.parameters().len(),
        ));
        if let Some(kind) = method.result() {
            if kind == Kind::Text {
                self.push(Value::Text(None))?;
                self.materialize(Some("text"));
            } else {
                self.push(Value::Number(kind, None))?;
                self.materialize(None);
            }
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
            0x02..=0x0a | 0x10..=0x14 => self.literal(opcode)?,
            0x2e | 0x33 | 0x4f | 0x54 => self.array_element(opcode)?,
            0x60..=0x61 | 0x64..=0x65 | 0x68..=0x69 | 0x6c..=0x6d | 0x70..=0x71 | 0x74..=0x75 => {
                self.arithmetic(opcode)?
            }
            0x84 => self.increment(false)?,
            0x85 => {
                let value = self.number(Kind::Int)?;
                self.push(Value::Number(Kind::Long, value))?;
            }
            0xb2 => {
                let field = self.pool.member(&mut self.reader, 9)?;
                if field != ("java/lang/System", "out", PRINT_STREAM) {
                    return Err(self
                        .reader
                        .error(format!("unsupported static field {}.{}", field.0, field.1)));
                }
                self.push(Value::Stdout)?;
            }
            0x57 => {
                let kind = if matches!(self.stack.last(), Some(Value::FileReference(_))) {
                    Kind::FileReference
                } else {
                    Kind::Builder
                };
                self.pop(kind)?;
            }
            0x59 => {
                let builder = self.pop(Kind::Builder)?;
                self.push(builder)?;
                self.push(builder)?;
            }
            0xb6 => self.virtual_call()?,
            0xb7 => self.initialize_builder()?,
            0xb8 => self.invoke_static()?,
            0xbb => self.new_builder()?,
            0xc4 => self.wide()?,
            0xbc => self.new_array()?,
            0xbd => self.new_file_arguments()?,
            0xbe => {
                let (id, _) = self.pop_array()?;
                self.push_integer(
                    Kind::Int,
                    Some(self.arrays[id].length),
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
    ) -> Result<usize> {
        let delta = isize::from(i16::from_be_bytes(self.reader.bytes()?));
        let target = position
            .checked_add_signed(delta)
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
        self.pop(Kind::Int)?;
        if opcode >= 0x9f {
            self.pop(Kind::Int)?;
        } else {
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
    ) -> Result<Option<usize>> {
        self.enter_region()?;
        let target = self.forward_target(position, limit, None)?;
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
        let join = self.section(target, Some(limit), None, then_exit)?;
        self.require_empty_stack()?;
        let then = std::mem::replace(&mut self.locals, incoming);
        self.code.extend([
            Instruction::Jump(done.clone()),
            Instruction::Label(otherwise),
        ]);
        let mut exit = None;
        if let Some(join) = join {
            if join > limit {
                let else_exit = self.section(limit, Some(limit), None, shared_exit)?;
                self.reader.expect(
                    Some(join) == shared_exit && else_exit == Some(join),
                    "conditional arms must reach the shared join",
                )?;
                exit = Some(join);
            } else {
                self.section(join, None, None, None)?;
            }
            self.require_empty_stack()?;
        }
        self.merge_locals(then);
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
        current_loop: Option<usize>,
        shared_exit: Option<usize>,
    ) -> Result<Option<usize>> {
        while self.reader.offset < end {
            self.validate_frame()?;
            let position = self.reader.offset;
            if let Some(cycle) = self.flow.loops.get(&position).copied()
                && Some(position) != current_loop
            {
                self.lift_loop(cycle, end)?;
                continue;
            }
            let opcode = self.reader.u1()?;
            self.reader.expect(
                self.pending_builder.is_none() || matches!(opcode, 0x59 | 0xb7),
                "new StringBuilder requires immediate construction",
            )?;
            match opcode {
                0xac..=0xb1 if self.branch_depth == 0 => {
                    self.return_value(opcode)?;
                    return Ok(None);
                }
                0xa7 if position + 3 == end && jump_limit.is_some() => {
                    return self
                        .forward_target(
                            position,
                            jump_limit.expect("a trailing jump is allowed"),
                            shared_exit,
                        )
                        .map(Some);
                }
                0x99..=0xa4 => {
                    if let Some(exit) = self.branch(opcode, position, end, shared_exit)? {
                        return Ok(Some(exit));
                    }
                }
                _ => self.instruction(opcode)?,
            }
        }
        self.reader.expect(
            self.reader.offset == end && self.branch_depth > 0,
            "expected an instruction boundary or terminal return",
        )?;
        Ok(None)
    }

    fn return_value(&mut self, opcode: u8) -> Result<()> {
        let kind = match opcode {
            0xac => Some(Kind::Int),
            0xad => Some(Kind::Long),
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
        let method = Procedure {
            name: self.method.binding(),
            parameter_count: self.method.parameters().len(),
            slot_count: self.slot_names.len(),
            slot_arrays: vec![false; self.slot_names.len()],
            slot_types: self.slot_types,
            return_type: if result == Some(Kind::Text) {
                "text".into()
            } else {
                String::new()
            },
            slot_names: self.slot_names,
            returns: result.is_some(),
            max_depth: self.stack_limit as i64,
            comments: Vec::new(),
            code: self
                .branch_locals
                .into_iter()
                .flat_map(|slot| [Instruction::Push(0.0), Instruction::Store(slot)])
                .chain(self.code)
                .collect(),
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
        if self.uses_i32_remainder {
            functions.push(signed_remainder_procedure(REMAINDER_HELPER.into()));
        }
        if self.uses_array_index {
            functions.push(arrays::array_index_procedure());
        }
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
    if minor != 0 || !(52..=65).contains(&major) {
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
    let program = read_methods(&mut reader, &pool, class)?;
    attributes(&mut reader, &pool, |body, name| {
        debug_attribute(body, name, &pool, false)
    })?;
    reader.finish()?;
    Ok(program)
}
