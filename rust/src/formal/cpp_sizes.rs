//! std::string stores char elements. Their size is one on every C++ ABI.
use crate::meta::{Node, rewrite};

pub(crate) fn lower(program: Node, to: &str) -> Node {
    let imports = program.texts("imports");
    if to == "cpp" || !imports.iter().any(|line| line == "#include <string>") {
        return program;
    }
    let imported = imports.iter().any(|line| line == "using std::string");
    rewrite(program, |item| {
        if item.is("SizeOf")
            && let Some(operand) = item.node("operand").filter(|x| x.is("Name"))
            && let Some(name) = operand.str("name")
            && (name == "std::string::value_type" || (imported && name == "string::value_type"))
        {
            return Node::new("Number")
                .with("type", "integer")
                .with("value", 1.0);
        }
        item
    })
}
