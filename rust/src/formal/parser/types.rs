//! Source type spellings shared by formal grammars.

use regex::Regex;
use std::sync::OnceLock;

fn scalar_callback(signature: &str, id: &str) -> Option<String> {
    let scalar = |word: &str| match (id, word) {
        (_, "int") | ("d", "long") => Some("integer"),
        (_, "bool") => Some("boolean"),
        (_, "double") => Some("real"),
        ("cpp", "std :: string") | ("d", "string") | ("dart", "String") => Some("text"),
        _ => None,
    };
    let (result, list) = signature.split_once(match id {
        "d" => " delegate (",
        "dart" => " Function (",
        _ => " (",
    })?;
    let returns = if result == "void" {
        "nothing"
    } else {
        scalar(result)?
    };
    let params = if list.is_empty() {
        Vec::new()
    } else {
        list.trim()
            .split(" , ")
            .map(|word| scalar(word).map(str::to_owned))
            .collect::<Option<Vec<_>>>()?
    };
    Some(crate::meta::callables::function_type(&params, returns))
}

// An erased Groovy Closure gets its signature from calls and references.
// Only map complete C# delegates whose type arguments are all scalar.
pub(super) fn prefix_type(id: &str, spelling: &str) -> Option<String> {
    use crate::meta::callables::function_type;
    if (id == "d" && spelling.contains(" delegate (")
        || id == "dart" && spelling.contains(" Function ("))
        && let Some(signature) = spelling.strip_suffix(" )")
    {
        return Some(
            scalar_callback(signature, id).unwrap_or_else(|| format!("source:{spelling}")),
        );
    }
    // These declarations leave the callable signature to the call sites.
    if matches!(
        (id, spelling),
        ("groovy", "def" | "groovy . lang . Closure") | ("dart", "dynamic")
    ) {
        return None;
    }
    if id == "csharp" {
        if spelling == "System . Action" {
            return Some(function_type(&[], "nothing"));
        }
        if let Some((kind, args)) = spelling
            .strip_suffix(" >")
            .and_then(|s| s.split_once(" < "))
            && matches!(kind, "System . Func" | "System . Action")
            && args
                .split(" , ")
                .all(|w| matches!(w, "int" | "long" | "bool" | "string" | "double"))
        {
            let mut params = args
                .split(" , ")
                .map(source_type)
                .collect::<Option<Vec<_>>>()?;
            let result = if kind == "System . Func" {
                params.pop()?
            } else {
                "nothing".to_owned()
            };
            return Some(function_type(&params, &result));
        }
    }
    source_type(spelling)
}

/// Map a source type spelling to a meta type: integer, text, boolean,
/// nothing, `source:<spelling>` for other types, or `None` when the source
/// leaves the type to inference.
pub fn source_type(spelling: &str) -> Option<String> {
    if let Some(signature) = spelling
        .strip_prefix("std :: function < ")
        .and_then(|s| s.strip_suffix(" ) >"))
    {
        return Some(
            scalar_callback(signature, "cpp").unwrap_or_else(|| format!("source:{spelling}")),
        );
    }
    // Recognize shared borrows before removing qualifiers so a mutable
    // borrow cannot be mistaken for a vector passed by value.
    if spelling.trim_start().starts_with('&') {
        match spelling.split_whitespace().collect::<String>().as_str() {
            "&[i64]" | "&Vec<i64>" => return Some("array".into()),
            "&[String]" | "&Vec<String>" => return Some("array<text>".into()),
            "&[f64]" | "&Vec<f64>" => return Some("array<real>".into()),
            _ => {}
        }
    }
    // Rust's 'static lifetime is part of the type, unlike static storage.
    if let Some(borrowed) = spelling.trim_start().strip_prefix('&')
        && borrowed.split_whitespace().eq(["'static", "str"])
    {
        return Some("text".into());
    }
    static QUALIFIERS: OnceLock<Regex> = OnceLock::new();
    let qualifiers = QUALIFIERS.get_or_init(|| {
        Regex::new(r"\b(const|static|unsigned|signed|mut)\b").expect("valid pattern")
    });
    let stripped = qualifiers.replace_all(spelling, "");
    let words = stripped.split_whitespace().collect::<Vec<_>>().join(" ");
    if let Some(meta) = crate::meta::io::meta_type(&words) {
        return Some(meta.into());
    }
    let meta = match words.as_str() {
        "ut_file_bytes" => "array",
        "ut_file_lines" => "array<text>",
        "std::int64_t" | "std :: int64_t" | "int" | "long" | "long long" | "short" | "i8"
        | "i16" | "i32" | "i64" | "isize" | "u8" | "u16" | "u32" | "u64" | "usize" | "Int"
        | "Long" | "number" | "integer" => "integer",
        "string" | "String" => "text",
        _ if is_spaced_variant(&words) => "text",
        _ if text_array_pattern().is_match(&words) => "array<text>",
        _ if array_pattern().is_match(&words) => "array",
        _ if real_array_pattern().is_match(&words.replace(' ', "")) => "array<real>",
        "double" | "float" | "f32" | "f64" | "float32" | "float64" | "Double" | "Float"
        | "Float64" | "Long_Float" | "real" | "Real" => "real",
        "bool" | "boolean" | "Bool" | "Boolean" | "BOOL" => "boolean",
        "void" | "()" | "Unit" | "Void" => "nothing",
        "" | "var" | "auto" => return None,
        _ => return Some(format!("source:{words}")),
    };
    Some(meta.to_owned())
}

fn text_array_pattern() -> &'static Regex {
    static ARRAY: OnceLock<Regex> = OnceLock::new();
    ARRAY.get_or_init(|| {
        Regex::new(r"^(?:[Ss]tring ?\[ ?\]|std ?:: ?vector ?< ?std ?:: ?string ?>|Vec ?< ?String ?>|(?:List|Array) ?< ?String ?>|Array ?\[ ?String ?\]|seq ?\[ ?string ?\]|String ?\( ?\)|array of String|\[ ?\] ?string|\[ ?String ?\])$")
            .expect("valid text array pattern")
    })
}

/// The spellings of an array of integers: `int[]`, `std::vector<int>`,
/// `Vec<i64>`, `IntArray`, `[]int`, `[Int]`, `List<Long>`, `Array[Long]`,
/// `seq[int]` and `[n]i64`.
fn array_pattern() -> &'static Regex {
    static ARRAY: OnceLock<Regex> = OnceLock::new();
    ARRAY.get_or_init(|| {
        Regex::new(
            r"^((int|long|long long|Long|number|i64) ?\[ ?\]|std ?:: ?vector ?< ?(int|std ?:: ?int64_t) ?>|Vec ?< ?i64 ?>|IntArray|\[ ?\] ?int|\[ ?Int ?\]|List ?< ?(int|Long) ?>|Array ?\[ ?Long ?\]|seq ?\[ ?int ?\]|\[ ?(\d+ ?)?\] ?i64)$",
        )
        .expect("valid pattern")
    })
}

fn real_array_pattern() -> &'static Regex {
    static ARRAY: OnceLock<Regex> = OnceLock::new();
    ARRAY.get_or_init(|| {
        Regex::new(r"^(?:(?:double|Double|float|float64|f64)\[\]|\[\](?:float64|double)|\[Double\]|DoubleArray|(?:std::vector|Vec|List)<(?:double|Double|f64)>|(?:Array|seq|list)\[(?:Double|float)\]|\[\d*\]f64)$")
            .expect("valid pattern")
    })
}

/// Whether `words` spells `char *`, `std::string` or `&str` with at most one
/// space at each place the type pattern allows one.
fn is_spaced_variant(words: &str) -> bool {
    [
        "char*",
        "char *",
        "std::string",
        "std ::string",
        "std:: string",
        "std :: string",
        "&str",
        "& str",
    ]
    .contains(&words)
}
