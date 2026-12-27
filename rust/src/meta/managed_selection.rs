//! A fixed array of string-keyed maps supplies nullable cells. The same
//! projection instructions run at construction for SQL or on get for LINQ.
use regex::Regex;
use std::collections::BTreeMap;
use std::sync::LazyLock;

const JVM: &str = ".class public Selection\n.super java/util/AbstractList";
const CIL: &str = ".assembly extern mscorlib {}\n.assembly Selection {}\n.class public auto ansi Selection extends [mscorlib]System.Object\n{";
static OPS: LazyLock<BTreeMap<String, [String; 2]>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/managed-selection.json"))
        .expect("managed projection instructions")
});
static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r" table_([A-Za-z][A-Za-z0-9_]*)").unwrap());
static ROW: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r" lookup_([A-Za-z][A-Za-z0-9_]*)\(").unwrap());
static KEY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#"(?:ldc|ldstr) "([A-Za-z_][A-Za-z_0-9 ]*)""#).unwrap());

fn operations(eager: bool) -> [Vec<&'static str>; 4] {
    let mut init = vec!["this", "init", "this", "rowsArg"];
    let mut get = vec!["this", "load", "indexArg", "read"];
    if eager {
        init.extend([
            "length",
            "allocate",
            "store",
            "zero",
            "saveIndex",
            "loop",
            "index",
            "rowsArg",
            "length",
            "endIfGe",
            "this",
            "load",
            "index",
            "rowsArg",
            "index",
            "read",
            "project",
            "write",
            "increment",
            "repeat",
            "done",
        ]);
    } else {
        init.push("store");
        get.push("project");
    }
    init.push("return");
    get.push("returnValue");
    [
        init,
        vec!["rowArg", "key", "field", "returnValue"],
        vec!["this", "load", "length", "returnSize"],
        get,
    ]
}

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, id: &str) -> String {
    let jvm = id == "jvm";
    let op = |name: &str| OPS[name][usize::from(!jvm)].as_str();
    let kind = op(if eager { "values" } else { "rows" });
    let name = format!("table_{input}");
    let rows = op("rows");
    let (mut lines, methods, load, store, project, key) = if jvm {
        let signature = format!("lookup_{row}(Ljava/util/Map;)Ljava/lang/Object;");
        let field = format!("Selection/{name} {kind}");
        (
            vec![JVM.to_owned(), format!(".field private {name} {kind}")],
            [
                format!("public <init>({rows})V"),
                format!("private static {signature}"),
                "public size()I".to_owned(),
                "public get(I)Ljava/lang/Object;".to_owned(),
            ],
            format!("getfield {field}"),
            format!("putfield {field}"),
            format!("invokestatic Selection/{signature}"),
            format!("ldc \"{key}\""),
        )
    } else {
        let signature = format!("lookup_{row}(class [mscorlib]System.Collections.IDictionary)");
        let field = format!("{kind} Selection::{name}");
        (
            vec![CIL.to_owned(), format!(".field private {kind} {name}")],
            [
                format!("public specialname rtspecialname instance void .ctor({rows})"),
                format!("private static object {signature}"),
                "public instance int32 'size'()".to_owned(),
                "public instance object 'get'(int32)".to_owned(),
            ],
            format!("ldfld {field}"),
            format!("stfld {field}"),
            format!("call object Selection::{signature}"),
            format!("ldstr \"{key}\""),
        )
    };
    for (index, (signature, body)) in methods.into_iter().zip(operations(eager)).enumerate() {
        let counter = index == 0 && eager;
        lines.push(String::new());
        if jvm {
            lines.push(format!(".method {signature}"));
            lines.push(".limit stack 4".into());
            lines.push(format!(".limit locals {}", if counter { 3 } else { 2 }));
        } else {
            lines.push(format!(".method {signature} cil managed"));
            lines.push("{".into());
            lines.push(".maxstack 4".into());
            if counter {
                lines.push(".locals init (int32)".into());
            }
        }
        for code in body {
            let instruction: &str = match code {
                "load" => &load,
                "store" => &store,
                "project" => &project,
                "key" => &key,
                _ => op(code),
            };
            lines.extend(instruction.lines().map(|line| format!("    {line}")));
        }
        lines.push(if jvm { ".end method" } else { "}" }.into());
    }
    if !jvm {
        lines.push("}".into());
    }
    lines.join("\n") + "\n"
}

pub(super) fn read<'a>(source: &'a str, id: &str) -> Option<(&'a str, &'a str, &'a str, bool)> {
    let code = source.strip_prefix(if id == "jvm" { JVM } else { CIL })?;
    let (_, [input]) = INPUT.captures(code)?.extract();
    let (_, [row]) = ROW.captures(code)?.extract();
    let (_, [key]) = KEY.captures(code)?.extract();
    let eager = code.contains("    Loop:");
    (render(input, row, key, eager, id) == source).then_some((input, row, key, eager))
}
