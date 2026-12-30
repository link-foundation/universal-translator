//! Validate JVM method descriptors and read their code in class scope.

use super::{
    ARGUMENTS_CLASS, Kind, Local, LoweredProgram, MainBody, Pool, PrimitiveArray, Procedure,
    Reader, Result, StackMaps, Verification, attributes, debug_attribute, flow, validate_types,
};
use crate::formal::machine_reader_shared::program;
use std::collections::{BTreeSet, HashSet};

enum MethodKind {
    Main,
    Constructor,
    StaticHelper {
        parameters: Vec<Kind>,
        result: Option<Kind>,
    },
}

impl MethodKind {
    fn read(flags: usize, name: &str, descriptor: &str) -> Option<Self> {
        match (flags, name, descriptor) {
            (9, "main", "([Ljava/lang/String;)V") => Some(Self::Main),
            (0 | 1 | 2 | 4, "<init>", "()V") => Some(Self::Constructor),
            (8 | 9 | 10 | 12, name, descriptor)
                if !name.is_empty() && !name.contains(['.', ';', '[', '/', '<', '>', '(', ')']) =>
            {
                let (mut types, result) = descriptor.strip_prefix('(')?.split_once(')')?;
                let mut parameters = Vec::new();
                while !types.is_empty() {
                    let (kind, remainder) = read_type(types)?;
                    parameters.push(kind);
                    types = remainder;
                }
                let result = match result {
                    "V" => None,
                    other => {
                        let (kind, remainder) = read_type(other)?;
                        if !remainder.is_empty() || matches!(kind, Kind::PrimitiveArray(_)) {
                            return None;
                        }
                        Some(kind)
                    }
                };
                Some(Self::StaticHelper { parameters, result })
            }
            _ => None,
        }
    }

    fn initial_frame(&self) -> Vec<Verification<'static>> {
        match self {
            Self::Main => vec![Verification::Object(ARGUMENTS_CLASS)],
            Self::Constructor => vec![Verification::UninitializedThis],
            Self::StaticHelper { parameters, .. } => {
                parameters.iter().map(|kind| kind.verification()).collect()
            }
        }
    }
}

fn read_type(types: &str) -> Option<(Kind, &str)> {
    [
        ("I", Kind::Int),
        ("J", Kind::Long),
        ("D", Kind::Double),
        ("[I", Kind::PrimitiveArray("[I")),
        ("[Z", Kind::PrimitiveArray("[Z")),
        ("[D", Kind::PrimitiveArray("[D")),
        ("Ljava/lang/String;", Kind::Text),
    ]
    .into_iter()
    .find_map(|(prefix, kind)| types.strip_prefix(prefix).map(|rest| (kind, rest)))
}

pub(super) struct Method<'source, 'pool> {
    pub(super) name: &'pool str,
    pub(super) descriptor: &'pool str,
    index: usize,
    kind: MethodKind,
    code: Reader<'source>,
}

impl Method<'_, '_> {
    pub(super) fn is_main(&self) -> bool {
        matches!(self.kind, MethodKind::Main)
    }

    pub(super) fn is_static_helper(&self) -> bool {
        matches!(self.kind, MethodKind::StaticHelper { .. })
    }

    pub(super) fn binding(&self) -> String {
        if self.is_main() {
            "main".into()
        } else {
            format!("jvm_method{}", self.index)
        }
    }

    pub(super) fn parameters(&self) -> &[Kind] {
        match &self.kind {
            MethodKind::StaticHelper { parameters, .. } => parameters,
            _ => &[],
        }
    }

    pub(super) fn result(&self) -> Option<Kind> {
        match self.kind {
            MethodKind::StaticHelper { result, .. } => result,
            _ => None,
        }
    }
}

fn default_constructor<'pool>(
    mut reader: Reader<'_>,
    pool: &'pool Pool,
    stack_limit: usize,
    mut frames: StackMaps<'pool>,
    name: &'pool str,
) -> Result<()> {
    let mut validate =
        |reader: &Reader<'_>, locals: &[Verification<'pool>], stack: &[Verification<'pool>]| {
            if let Some(frame) = frames.at_instruction(reader)? {
                validate_types(reader, &frame.locals, locals.iter().copied(), "locals")?;
                validate_types(reader, &frame.stack, stack.iter().copied(), "operand stack")?;
            }
            Ok(())
        };
    let uninitialized = [Verification::UninitializedThis];
    validate(&reader, &uninitialized, &[])?;
    let load = reader.u1()?;
    reader.expect(stack_limit >= 1 && load == 0x2a, "unsupported constructor")?;
    validate(&reader, &uninitialized, &uninitialized)?;
    let invoke = reader.u1()?;
    reader.expect(invoke == 0xb7, "unsupported constructor")?;
    let method = pool.member(&mut reader, 10)?;
    reader.expect(
        method == ("java/lang/Object", "<init>", "()V"),
        "unsupported constructor",
    )?;
    validate(&reader, &[Verification::Object(name)], &[])?;
    let return_void = reader.u1()?;
    reader.expect(return_void == 0xb1, "unsupported constructor")?;
    frames.finish(&reader)?;
    reader.finish()
}

fn read_code<'source, 'pool>(
    method: &Method<'source, 'pool>,
    pool: &'pool Pool,
    owner: &'pool str,
    methods: &[Method<'source, 'pool>],
    major: usize,
) -> Result<Vec<Procedure>> {
    let mut body = method.code;
    let stack_limit = body.u2()?;
    let slot_count = body.u2()?;
    let initial = method.kind.initial_frame();
    body.expect(
        initial.iter().map(|kind| kind.width()).sum::<usize>() <= slot_count
            && slot_count <= 256
            && stack_limit <= 256,
        "unsupported max_stack or max_locals",
    )?;
    let code = body.sized_field()?;
    code.expect(
        (1..=0xffff).contains(&(code.end - code.offset)),
        "invalid code length",
    )?;
    let exceptions = body.u2()?;
    body.expect(exceptions == 0, "exception handlers are unsupported")?;
    let mut frames = StackMaps::default();
    attributes(&mut body, pool, |field, name| {
        if name == "StackMapTable" {
            frames = StackMaps::read(field, pool, &code, initial.clone(), slot_count, stack_limit)?;
            Ok(())
        } else {
            debug_attribute(field, name, pool, true)
        }
    })?;
    body.finish()?;
    if matches!(method.kind, MethodKind::Constructor) {
        default_constructor(code, pool, stack_limit, frames, owner)?;
        return Ok(Vec::new());
    }
    let mut locals = vec![Local::Empty; slot_count];
    let mut arrays = Vec::new();
    let mut parameters = Vec::new();
    let mut slot_types = Vec::new();
    let mut raw = 0;
    for &kind in method.parameters() {
        parameters.push(raw);
        slot_types.push(kind.machine_type().unwrap_or("integer").into());
        locals[raw] = match kind {
            Kind::Text => Local::Text,
            Kind::Double => Local::Double,
            Kind::PrimitiveArray(descriptor) => {
                let id = arrays.len();
                arrays.push(PrimitiveArray::new(descriptor, parameters.len() - 1, None));
                Local::Array(id)
            }
            _ => Local::Integer(kind, None),
        };
        if kind.width() == 2 {
            locals[raw + 1] = Local::Reserved;
        }
        raw += kind.width();
    }
    if method.is_main() {
        locals[0] = Local::Arguments;
    }
    // Machine parameters occupy consecutive slots, even for JVM category 2 values.
    let mut slots = vec![0; slot_count];
    for (index, raw) in parameters
        .iter()
        .copied()
        .chain((0..slot_count).filter(|raw| !parameters.contains(raw)))
        .enumerate()
    {
        slots[raw] = index;
    }
    let flow = flow::read(&code, major < 50, |header| {
        frames.frame_at(header).is_some()
    })?;
    MainBody {
        reader: code,
        pool,
        stack: Vec::new(),
        depth: 0,
        stack_limit,
        locals,
        arrays,
        pending_builder: None,
        temporary_builders: BTreeSet::new(),
        slot_names: (0..slot_count)
            .map(|slot| format!("jvm_local{slot}"))
            .collect(),
        slot_types,
        slots,
        method,
        methods,
        owner,
        code: Vec::new(),
        frames,
        uses_i32_add: false,
        uses_i32_subtract: false,
        uses_i32_multiply: false,
        uses_i32_divide: false,
        uses_i32_remainder: false,
        array_checks: Default::default(),
        branch_depth: 0,
        text_revision: 0,
        branch_locals: BTreeSet::new(),
        flow,
    }
    .read()
}

pub(super) fn read_methods<'source, 'pool>(
    reader: &mut Reader<'source>,
    pool: &'pool Pool,
    owner: &'pool str,
    major: usize,
) -> Result<LoweredProgram> {
    let count = reader.u2()?;
    reader.expect((1..=64).contains(&count), "unsupported number of methods")?;
    let mut methods = Vec::with_capacity(count);
    let mut signatures = HashSet::with_capacity(count);
    for index in 0..count {
        let flags = reader.u2()?;
        let name = pool.name(reader)?;
        let descriptor = pool.name(reader)?;
        let kind = MethodKind::read(flags, name, descriptor)
            .filter(|_| signatures.insert((name, descriptor)))
            .ok_or_else(|| {
                reader.error(format!(
                    "unsupported or duplicate method {name}{descriptor}"
                ))
            })?;
        let mut code = None;
        attributes(reader, pool, |body, attribute| {
            match attribute {
                "Code" => {
                    code = Some(*body);
                    body.offset = body.end;
                }
                // Declarations are metadata. The Code exception table describes handlers.
                "Exceptions" => {
                    let count = body.u2()?;
                    for _ in 0..count {
                        let index = body.u2()?;
                        pool.class_name(body, index)?;
                    }
                }
                _ => return Err(body.error(format!("unsupported method attribute {attribute}"))),
            }
            Ok(())
        })?;
        let code = code.ok_or_else(|| reader.error("expected a Code attribute"))?;
        methods.push(Method {
            name,
            descriptor,
            index,
            kind,
            code,
        });
    }
    let mut procedures = Vec::new();
    let mut seen = HashSet::new();
    for method in &methods {
        for procedure in read_code(method, pool, owner, &methods, major)? {
            if seen.insert(procedure.name.clone()) {
                procedures.push(procedure);
            }
        }
    }
    program(Vec::new(), procedures)
}
