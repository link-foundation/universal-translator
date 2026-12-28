use crate::meta::{GrammarError, Node, collections::OPERATIONS};
use std::collections::HashMap;
use std::sync::LazyLock;

// Both engines derive host calls from the collection contracts.
static COLLECTIONS: LazyLock<Vec<(&str, String)>> = LazyLock::new(|| {
    OPERATIONS
        .iter()
        .flat_map(|(operation, spec)| {
            let name = operation.replace('-', "_");
            let typed = (spec.stores.is_some() || spec.result == "element")
                .then(|| (operation.as_str(), format!("{name}_f64")));
            std::iter::once((operation.as_str(), name)).chain(typed)
        })
        .collect()
});

pub(crate) fn supports(target: &str) -> bool {
    matches!(
        target,
        "wat" | "nasm" | "gas" | "arm64" | "llvm" | "cil" | "jvm"
    )
}

/// Operations shared by the machine emitters and readers. Each returns a stack
/// value, including the unit result of a write.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum HostIo {
    Collection {
        operation: &'static str,
        name: &'static str,
    },
    Power {
        integer_base: bool,
        typed: bool,
    },
    AbsoluteInteger,
    AbsoluteReal,
    AbsoluteRealF64,
    ThreadStart,
    ThreadJoin,
    TcpListen,
    TcpLocalPort,
    TcpConnect,
    TcpAccept,
    TcpSend,
    TcpReceive,
    TcpClose,
    ReadByte,
    WriteByte,
    ReadCharacter,
    ReadLine,
    ReadFile,
    ReadFileLines,
    WriteFile,
    AppendFile,
    IsFile,
    IsDirectory,
    IsSymlink,
    ListDirectory,
    RealPath,
    FileSize,
    MakeDirectory,
    RemoveFile,
    RemoveDirectory,
    RenamePath,
    TryTruncateFile,
    ProcessArguments,
    JoinText,
    ShowInteger,
    ShowBoolean,
    RandomBelow,
    DecodeUtf8Slice,
    DecodeFloat64LE,
    EncodeFloat64LE,
    TextUtf16Length,
    TextUtf8Length,
    TextScalarLength,
    TextScalarCharacters,
    TextScalarAt,
    TextScalarSlice,
    TextScalarCompare,
    ReadFileBytes,
    WriteFileBytes,
}

impl HostIo {
    const OPERATIONS: &'static [(&'static str, &'static str, Self)] = &[
        ("thread_start", "ThreadStart", Self::ThreadStart),
        ("thread_join", "ThreadJoin", Self::ThreadJoin),
        ("tcp_listen", "TcpListen", Self::TcpListen),
        ("tcp_local_port", "TcpLocalPort", Self::TcpLocalPort),
        ("tcp_connect", "TcpConnect", Self::TcpConnect),
        ("tcp_accept", "TcpAccept", Self::TcpAccept),
        ("tcp_send", "TcpSend", Self::TcpSend),
        ("tcp_receive", "TcpReceive", Self::TcpReceive),
        ("tcp_close", "TcpClose", Self::TcpClose),
        ("read_byte", "ReadByte", Self::ReadByte),
        ("write_byte", "WriteByte", Self::WriteByte),
        ("read_character", "ReadCharacter", Self::ReadCharacter),
        ("read_line", "ReadLine", Self::ReadLine),
        ("read_file", "ReadFile", Self::ReadFile),
        ("read_file_lines", "ReadFileLines", Self::ReadFileLines),
        ("write_file", "WriteFile", Self::WriteFile),
        ("append_file", "AppendFile", Self::AppendFile),
        ("is_file", "IsFile", Self::IsFile),
        ("is_directory", "IsDirectory", Self::IsDirectory),
        ("is_symlink", "IsSymlink", Self::IsSymlink),
        ("list_directory", "ListDirectory", Self::ListDirectory),
        ("real_path", "RealPath", Self::RealPath),
        ("file_size", "FileSize", Self::FileSize),
        ("make_directory", "MakeDirectory", Self::MakeDirectory),
        ("remove_file", "RemoveFile", Self::RemoveFile),
        ("remove_directory", "RemoveDirectory", Self::RemoveDirectory),
        ("rename_path", "RenamePath", Self::RenamePath),
        (
            "try_truncate_file",
            "TryTruncateFile",
            Self::TryTruncateFile,
        ),
        (
            "process_arguments",
            "ProcessArguments",
            Self::ProcessArguments,
        ),
        ("join_text", "JoinText", Self::JoinText),
        ("show_integer", "ShowInteger", Self::ShowInteger),
        (
            "text_utf16_length",
            "TextUtf16Length",
            Self::TextUtf16Length,
        ),
        ("text_utf8_length", "TextUtf8Length", Self::TextUtf8Length),
        ("text_scalar_length", "TextLength", Self::TextScalarLength),
        (
            "text_scalar_characters",
            "TextCharacters",
            Self::TextScalarCharacters,
        ),
        ("text_scalar_at", "TextItem", Self::TextScalarAt),
        ("text_scalar_slice", "TextSlice", Self::TextScalarSlice),
        (
            "text_scalar_compare",
            "TextCompare",
            Self::TextScalarCompare,
        ),
    ];

    pub fn from_kind(kind: &str) -> Option<Self> {
        Self::OPERATIONS
            .iter()
            .find_map(|(_, name, op)| (*name == kind).then_some(*op))
    }

    pub fn from_name(name: &str) -> Option<Self> {
        Self::OPERATIONS
            .iter()
            .find_map(|(known, _, op)| (*known == name).then_some(*op))
    }

    pub(super) fn for_target(kind: &str, target: &str) -> Option<Self> {
        match (target, kind) {
            (_, "ReadFileBytes") if supports(target) => Some(Self::ReadFileBytes),
            (_, "WriteFileBytes") if supports(target) => Some(Self::WriteFileBytes),
            (_, "RandomBelow") if supports(target) => Some(Self::RandomBelow),
            _ => Self::from_kind(kind),
        }
    }

    pub(super) fn power(integer_base: bool, target: &str) -> Self {
        Self::Power {
            integer_base,
            typed: matches!(target, "jvm" | "cil" | "llvm"),
        }
    }

    pub(super) fn machine_value(
        node: &Node,
        target: &str,
        types: &mut HashMap<String, String>,
    ) -> Option<Self> {
        let typed = matches!(target, "jvm" | "cil" | "llvm");
        if node.is("AbsoluteValue") {
            return Some(match (node.str("type"), typed) {
                (Some("real"), true) => Self::AbsoluteRealF64,
                (Some("real"), false) => Self::AbsoluteReal,
                _ => Self::AbsoluteInteger,
            });
        }
        if !node.is("CollectionCall") {
            return None;
        }
        let selected = node.str("operation")?;
        let spec = OPERATIONS.get(selected)?;
        let args = node.nodes("arguments");
        if args.len() != spec.arity {
            return None;
        }
        if spec.key && args[1].str("type") != Some("text") {
            return None;
        }
        if spec.access.is_some() && args[0].str("type") != selected.split('-').next() {
            return None;
        }
        // A number must never be reinterpreted as a native text pointer.
        if let Some(index) = spec.stores {
            let kind = args[index].str("type")?;
            if !matches!(kind, "integer" | "text" | "real" | "boolean") {
                return None;
            }
            let name = args[0].str("name")?;
            if types
                .entry(name.to_owned())
                .or_insert_with(|| kind.to_owned())
                != kind
            {
                return None;
            }
        }
        let real = spec
            .stores
            .and_then(|index| args.get(index))
            .and_then(|value| value.str("type"))
            == Some("real")
            || (spec.result == "element" && node.str("type") == Some("real"));
        let &(operation, ref name) = COLLECTIONS.iter().find(|(operation, name)| {
            *operation == selected && name.ends_with("_f64") == (typed && real)
        })?;
        Some(Self::Collection { operation, name })
    }

    pub(super) fn from_wat_name(name: &str) -> Option<Self> {
        Self::all_native(false).find(|operation| operation.name() == name)
    }

    pub(super) fn from_native_name(name: &str) -> Option<Self> {
        Self::all_native(true).find(|operation| operation.name() == name)
    }

    pub(super) fn from_binary_name(name: &str) -> Option<Self> {
        match name {
            "read_file_bytes" => Some(Self::ReadFileBytes),
            "write_file_bytes" => Some(Self::WriteFileBytes),
            "absolute_integer" => Some(Self::AbsoluteInteger),
            "random_below" => Some(Self::RandomBelow),
            "show_boolean" => Some(Self::ShowBoolean),
            _ => Self::from_name(name).or_else(|| {
                Self::from_wat_name(name).filter(|op| matches!(op, Self::Collection { .. }))
            }),
        }
    }

    pub(super) fn wat_import(self) -> &'static str {
        match self {
            Self::ReadFileBytes => "read_file_bytes_into_array",
            Self::WriteFileBytes => "write_file_bytes_from_array",
            _ => self.name(),
        }
    }

    pub(super) fn wat_signature(self) -> String {
        let parameters = self.parameters();
        let arguments = if parameters == 0 {
            String::new()
        } else {
            format!("(param{}) ", " i64".repeat(parameters))
        };
        format!("{arguments}(result i64)")
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Collection { name, .. } => name,
            Self::ShowBoolean => "show_boolean",
            Self::Power {
                integer_base,
                typed,
            } => match (integer_base, typed) {
                (true, true) => "power_integer_real_f64",
                (true, false) => "power_integer_real",
                (false, true) => "power_real_f64",
                (false, false) => "power_real",
            },
            Self::AbsoluteInteger => "absolute_integer",
            Self::AbsoluteReal => "absolute_real",
            Self::AbsoluteRealF64 => "absolute_real_f64",
            Self::DecodeUtf8Slice => "decode_utf8_slice",
            Self::DecodeFloat64LE => "decode_binary64_le",
            Self::EncodeFloat64LE => "encode_binary64_le",
            _ => self.names().0,
        }
    }

    fn names(self) -> (&'static str, &'static str) {
        match self {
            Self::ReadFileBytes => return ("read_file_bytes", "ReadFileBytes"),
            Self::WriteFileBytes => return ("write_file_bytes", "WriteFileBytes"),
            Self::RandomBelow => return ("random_below", "RandomBelow"),
            _ => {}
        }
        Self::OPERATIONS
            .iter()
            .find_map(|(name, kind, op)| (*op == self).then_some((*name, *kind)))
            .expect("listed host operation")
    }

    pub(super) fn all() -> impl Iterator<Item = Self> {
        Self::OPERATIONS.iter().map(|(_, _, op)| *op)
    }

    pub(super) fn all_native(typed: bool) -> impl Iterator<Item = Self> {
        Self::all()
            .chain([
                Self::ReadFileBytes,
                Self::WriteFileBytes,
                Self::RandomBelow,
                Self::AbsoluteInteger,
                Self::ShowBoolean,
                Self::Power {
                    integer_base: true,
                    typed,
                },
                Self::Power {
                    integer_base: false,
                    typed,
                },
                if typed {
                    Self::AbsoluteRealF64
                } else {
                    Self::AbsoluteReal
                },
            ])
            .chain(
                COLLECTIONS
                    .iter()
                    .filter(move |(_, name)| typed || !name.ends_with("_f64"))
                    .map(|(operation, name)| Self::Collection { operation, name }),
            )
    }

    pub(super) fn host_types(
        self,
        integer: &'static str,
        real: &'static str,
        array: &'static str,
    ) -> (&'static str, Vec<&'static str>) {
        let mut args = vec![integer; self.parameters()];
        let mut result = if self.returns_array() { array } else { integer };
        match self {
            Self::Power {
                integer_base,
                typed: true,
            } => {
                if !integer_base {
                    args[0] = real;
                }
                args[1] = real;
                result = real;
            }
            Self::AbsoluteRealF64 => {
                args[0] = real;
                result = real;
            }
            Self::Collection { operation, name } if name.ends_with("_f64") => {
                if let Some(index) = OPERATIONS[operation].stores {
                    args[index] = real;
                } else {
                    result = real;
                }
            }
            _ => {}
        }
        (result, args)
    }

    /// These effects return a zero word in the host ABI and no value in Meta.
    pub(super) fn is_file_effect(self) -> bool {
        matches!(
            self,
            Self::WriteFile
                | Self::WriteFileBytes
                | Self::AppendFile
                | Self::MakeDirectory
                | Self::RemoveFile
                | Self::RemoveDirectory
                | Self::RenamePath
        )
    }

    pub(super) fn returns_array(self) -> bool {
        matches!(
            self,
            Self::ProcessArguments
                | Self::ReadFileLines
                | Self::ListDirectory
                | Self::ReadFileBytes
                | Self::TextScalarCharacters
                | Self::Collection {
                    operation: "map-keys",
                    ..
                }
        )
    }

    pub fn parameters(self) -> usize {
        match self {
            Self::Collection { operation, .. } => OPERATIONS[operation].arity,
            Self::ReadByte | Self::ReadCharacter | Self::ReadLine => 0,
            Self::Power { .. }
            | Self::TcpListen
            | Self::TcpConnect
            | Self::TcpSend
            | Self::TcpReceive
            | Self::WriteFile
            | Self::AppendFile
            | Self::RenamePath
            | Self::TryTruncateFile
            | Self::WriteFileBytes
            | Self::JoinText
            | Self::DecodeFloat64LE
            | Self::TextScalarAt
            | Self::TextScalarCompare => 2,
            Self::DecodeUtf8Slice | Self::TextScalarSlice => 3,
            _ => 1,
        }
    }

    pub fn lift(self, mut args: Vec<Node>) -> Result<Node, GrammarError> {
        if let Self::Power { .. } = self {
            let [base, exponent]: [Node; 2] = args
                .try_into()
                .map_err(|_| GrammarError::new("Machine power requires a base and exponent"))?;
            return Ok(crate::meta::binary("power", base, exponent).with("type", "real"));
        }
        if let Self::Collection { operation, .. } = self {
            return Ok(Node::new("CollectionCall")
                .with("operation", operation)
                .with("arguments", args));
        }
        if matches!(
            self,
            Self::AbsoluteInteger | Self::AbsoluteReal | Self::AbsoluteRealF64
        ) {
            let kind = if self != Self::AbsoluteInteger {
                "real"
            } else {
                "integer"
            };
            return Ok(Node::new("AbsoluteValue")
                .with("type", kind)
                .with("arguments", args));
        }
        if self == Self::RandomBelow {
            return crate::meta::runtime_operations::operation("RandomBelow")
                .and_then(|operation| operation.expression(args))
                .ok_or_else(|| {
                    GrammarError::new("The machine random draw needs a positive literal bound")
                });
        }
        let scalar_operation = match self {
            Self::ReadByte => Some("ReadByte"),
            Self::WriteByte => Some("WriteByte"),
            Self::TextUtf16Length => Some("TextUtf16Length"),
            Self::TextUtf8Length => Some("TextUtf8Length"),
            Self::TextScalarLength => Some("TextLength"),
            Self::TextScalarCharacters => Some("TextCharacters"),
            Self::TextScalarAt => Some("TextItem"),
            Self::TextScalarSlice => Some("TextSlice"),
            Self::TextScalarCompare => Some("TextCompare"),
            _ => None,
        };
        if let Some(kind) = scalar_operation {
            return crate::meta::runtime_operations::operation(kind)
                .and_then(|operation| operation.expression(args))
                .ok_or_else(|| GrammarError::new("Invalid machine scalar operation arguments"));
        }
        if self == Self::DecodeFloat64LE {
            return crate::meta::runtime_operations::operation("DecodeFloat64LE")
                .and_then(|operation| operation.expression(args))
                .ok_or_else(|| GrammarError::new("Binary64 decoding needs memory and offset"));
        }
        if self == Self::EncodeFloat64LE {
            return crate::meta::runtime_operations::operation("EncodeFloat64LE")
                .and_then(|operation| operation.expression(args))
                .ok_or_else(|| GrammarError::new("Binary64 encoding needs a value"));
        }
        if self == Self::DecodeUtf8Slice {
            args.rotate_right(1);
            return crate::meta::runtime_operations::operation("TextDecodeUtf8")
                .and_then(|operation| operation.expression(args))
                .ok_or_else(|| GrammarError::new("UTF-8 slice needs memory, offset and length"));
        }
        let (_, kind) = self.names();
        match self {
            Self::ProcessArguments => {
                let flag = args.pop().and_then(|value| value.number("value"));
                if !matches!(flag, Some(0.0 | 1.0)) {
                    return Err(GrammarError::new(
                        "The machine arguments operation needs a constant flag",
                    ));
                }
                Ok(Node::new(kind).with("includeProgram", flag == Some(1.0)))
            }
            Self::JoinText => {
                let mut parts = Vec::new();
                for part in args {
                    if part.is("Interpolation") {
                        parts.extend(part.nodes("parts").into_iter().cloned());
                    } else {
                        parts.push(part);
                    }
                }
                Ok(Node::new("Interpolation").with("parts", parts))
            }
            Self::ShowInteger => Ok(Node::new("Interpolation").with("parts", args)),
            _ => Ok(Node::new(kind).with("arguments", args)),
        }
    }
}
