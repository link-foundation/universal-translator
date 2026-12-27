use super::Node;

pub(crate) struct Operation {
    pub kind: &'static str,
    pub group: &'static str,
    pub natural: &'static str,
    pub native: &'static str,
    arity: usize,
    pub result: &'static str,
}

pub(crate) const OPERATIONS: [Operation; 16] = [
    Operation {
        kind: "ReadByte",
        group: "writer-byte-input",
        natural: "read-byte",
        native: "ut_read_byte",
        arity: 0,
        result: "integer",
    },
    Operation {
        kind: "WriteByte",
        group: "writer-byte-output",
        natural: "write-byte",
        native: "ut_write_byte",
        arity: 1,
        result: "nothing",
    },
    Operation {
        kind: "ParseIntegerRadix",
        group: "writer-parse-integer-radix",
        natural: "parse-integer-radix",
        native: "ut_parse_integer_radix",
        arity: 2,
        result: "integer",
    },
    Operation {
        kind: "FormatIntegerRadix",
        group: "writer-format-integer-radix",
        natural: "format-integer-radix",
        native: "ut_format_integer_radix",
        arity: 2,
        result: "text",
    },
    Operation {
        kind: "RandomBelow",
        group: "writer-random-below",
        natural: "random-below",
        native: "ut_random_below",
        arity: 1,
        result: "integer",
    },
    Operation {
        kind: "DecodeFloat64LE",
        group: "writer-binary64-decode",
        natural: "decode-binary64-le",
        native: "ut_decode_binary64_le",
        arity: 2,
        result: "real",
    },
    Operation {
        kind: "EncodeFloat64LE",
        group: "writer-binary64-encode",
        natural: "encode-binary64-le",
        native: "ut_encode_binary64_le",
        arity: 1,
        result: "array",
    },
    Operation {
        kind: "TextDecodeUtf8",
        group: "writer-text-decode-utf8",
        natural: "decode-utf8",
        native: "ut_decode_utf8",
        arity: 3,
        result: "text",
    },
    Operation {
        kind: "TextUtf16Length",
        group: "writer-text-utf16-length",
        natural: "utf16-length",
        native: "ut_utf16_length",
        arity: 1,
        result: "integer",
    },
    Operation {
        kind: "TextUtf8Length",
        group: "writer-text-utf8-length",
        natural: "utf8-length",
        native: "ut_utf8_length",
        arity: 1,
        result: "integer",
    },
    Operation {
        kind: "TextUtf8Byte",
        group: "writer-text-utf8-byte",
        natural: "utf8-byte",
        native: "ut_utf8_byte",
        arity: 2,
        result: "integer",
    },
    Operation {
        kind: "TextLength",
        group: "writer-text-length",
        natural: "scalar-length",
        native: "ut_scalar_length",
        arity: 1,
        result: "integer",
    },
    Operation {
        kind: "TextItem",
        group: "writer-text-indexing",
        natural: "scalar-at",
        native: "ut_scalar_at",
        arity: 2,
        result: "text",
    },
    Operation {
        kind: "TextSlice",
        group: "writer-text-substring",
        natural: "scalar-slice",
        native: "ut_scalar_slice",
        arity: 3,
        result: "text",
    },
    Operation {
        kind: "TextCharacters",
        group: "writer-text-character-iteration",
        natural: "scalar-characters",
        native: "ut_scalar_characters",
        arity: 1,
        result: "array<text>",
    },
    Operation {
        kind: "TextCompare",
        group: "writer-text-comparison",
        natural: "scalar-compare",
        native: "ut_scalar_compare",
        arity: 2,
        result: "integer",
    },
];

pub(crate) fn operation(kind: &str) -> Option<&'static Operation> {
    OPERATIONS.iter().find(|operation| operation.kind == kind)
}

pub(crate) fn uses_native_byte_text(language: &str) -> bool {
    matches!(language, "c" | "cpp" | "objc")
}

pub(crate) fn is_random_bound(value: &Node) -> bool {
    value.is("Number")
        && value.str("type") != Some("real")
        && value.number("value").is_some_and(|number| {
            number.fract() == 0.0 && (1.0..=f64::from(i32::MAX)).contains(&number)
        })
}

impl Operation {
    pub fn expression(&self, arguments: Vec<Node>) -> Option<Node> {
        (arguments.len() == self.arity
            && (self.kind != "RandomBelow" || is_random_bound(&arguments[0])))
        .then(|| {
            Node::new(self.kind)
                .with("arguments", arguments)
                .with("type", self.result)
        })
    }
}
