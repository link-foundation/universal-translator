use crate::meta::{GrammarError, Node, collections::OPERATIONS};
use std::sync::LazyLock;

// Both engines derive the WebAssembly imports from the collection contracts.
static COLLECTIONS: LazyLock<Vec<(&str, String)>> = LazyLock::new(|| {
    OPERATIONS
        .keys()
        .map(|operation| (operation.as_str(), operation.replace('-', "_")))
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
    AbsoluteInteger,
    AbsoluteReal,
    ReadCharacter,
    ReadLine,
    ReadFile,
    ReadFileLines,
    WriteFile,
    ProcessArguments,
    JoinText,
    ShowInteger,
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
    const OPERATIONS: [(&'static str, &'static str, Self); 15] = [
        ("read_character", "ReadCharacter", Self::ReadCharacter),
        ("read_line", "ReadLine", Self::ReadLine),
        ("read_file", "ReadFile", Self::ReadFile),
        ("read_file_lines", "ReadFileLines", Self::ReadFileLines),
        ("write_file", "WriteFile", Self::WriteFile),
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

    pub(super) fn wasm_value(node: &Node) -> Option<Self> {
        if node.is("AbsoluteValue") {
            return Some(if node.str("type") == Some("real") {
                Self::AbsoluteReal
            } else {
                Self::AbsoluteInteger
            });
        }
        if !node.is("CollectionCall") {
            return None;
        }
        let selected = node.str("operation")?;
        let &(operation, ref name) = COLLECTIONS
            .iter()
            .find(|(operation, _)| *operation == selected)?;
        (node.nodes("arguments").len() == OPERATIONS[operation].arity)
            .then_some(Self::Collection { operation, name })
    }

    pub(super) fn from_wat_name(name: &str) -> Option<Self> {
        match name {
            "absolute_integer" => Some(Self::AbsoluteInteger),
            "absolute_real" => Some(Self::AbsoluteReal),
            _ => Self::from_native_name(name).or_else(|| {
                COLLECTIONS.iter().find_map(|(operation, field)| {
                    (name == field).then_some(Self::Collection {
                        operation,
                        name: field,
                    })
                })
            }),
        }
    }

    pub(super) fn from_native_name(name: &str) -> Option<Self> {
        match name {
            "read_file_bytes" => Some(Self::ReadFileBytes),
            "write_file_bytes" => Some(Self::WriteFileBytes),
            "random_below" => Some(Self::RandomBelow),
            _ => Self::from_name(name),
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
            Self::AbsoluteInteger => "absolute_integer",
            Self::AbsoluteReal => "absolute_real",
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

    pub(super) fn all_native() -> impl Iterator<Item = Self> {
        Self::all().chain([Self::ReadFileBytes, Self::WriteFileBytes, Self::RandomBelow])
    }

    pub(super) fn returns_array(self) -> bool {
        matches!(
            self,
            Self::ProcessArguments
                | Self::ReadFileLines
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
            Self::ReadCharacter | Self::ReadLine => 0,
            Self::WriteFile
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
        if let Self::Collection { operation, .. } = self {
            return Ok(Node::new("CollectionCall")
                .with("operation", operation)
                .with("arguments", args));
        }
        if matches!(self, Self::AbsoluteInteger | Self::AbsoluteReal) {
            let kind = if self == Self::AbsoluteReal {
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
        let text_operation = match self {
            Self::TextUtf16Length => Some("TextUtf16Length"),
            Self::TextUtf8Length => Some("TextUtf8Length"),
            Self::TextScalarLength => Some("TextLength"),
            Self::TextScalarCharacters => Some("TextCharacters"),
            Self::TextScalarAt => Some("TextItem"),
            Self::TextScalarSlice => Some("TextSlice"),
            Self::TextScalarCompare => Some("TextCompare"),
            _ => None,
        };
        if let Some(kind) = text_operation {
            return crate::meta::runtime_operations::operation(kind)
                .and_then(|operation| operation.expression(args))
                .ok_or_else(|| GrammarError::new("Invalid machine text operation arguments"));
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
