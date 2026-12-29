//! Check stores through bindings, projections and returned references.
use super::Node;
use std::collections::HashMap;

pub(super) fn integer(word: &str) -> bool {
    !word.is_empty() && word.bytes().all(|b| b.is_ascii_digit())
}

#[derive(Clone)]
pub(super) struct Permissions {
    binding: bool,
    through: bool,
}

pub(super) fn permissions(binding: bool, ty: Option<&Node>) -> Permissions {
    let through = match ty {
        Some(t) if t.is("RattleReferenceType") || t.is("RattleBorrow") => {
            matches!(t.str("mode"), Some("&mut" | "&pin mut"))
        }
        _ => binding,
    };
    Permissions { binding, through }
}

pub(super) fn writable_place(
    mut node: &Node,
    writable: &HashMap<&str, Permissions>,
    receiver: &str,
    assignment: bool,
) -> bool {
    if node.is("RattleTuple") {
        return assignment
            && node
                .nodes("elements")
                .iter()
                .all(|element| writable_place(element, writable, receiver, true));
    }
    let mut projected = false;
    let mut reference_projection = false;
    let mut call_root = false;
    loop {
        let child = match node.kind.as_str() {
            "Name" => {
                let name = node.str("name").unwrap_or_default();
                if name == "self" {
                    return if projected {
                        receiver.ends_with("mut self")
                    } else {
                        receiver == "mut self"
                    };
                }
                return writable
                    .get(name)
                    .is_some_and(|p| if projected { p.through } else { p.binding });
            }
            // Only plain stores may follow a projected call back to
            // its receiver or first argument. Compound stores also read.
            "RattleInvocation" if assignment && reference_projection => node
                .node("object")
                .or_else(|| node.nodes("arguments").first().copied()),
            "RattleBorrow" if call_root && permissions(false, Some(node)).through => {
                node.node("target")
            }
            "RattleDeref" => node.node("operand"),
            "Index"
                if receiver == "self"
                    && node.node("array").is_some_and(|base| {
                        base.is("Name") && base.str("name") == Some("self")
                    }) =>
            {
                return true;
            }
            "Index" => node.node("array"),
            "RattleProjection" => match node.node("object") {
                // Mutex::lock(&self) returns a writable guard, even for a shared receiver.
                Some(guard)
                    if assignment
                        && guard.is("RattleInvocation")
                        && guard.node("object").is_some()
                        && guard.str("name") == Some("lock")
                        && guard.nodes("arguments").is_empty() =>
                {
                    return true;
                }
                None => return receiver.ends_with("mut self"),
                object => object,
            },
            _ => return false,
        };
        let Some(inner) = child else {
            return false;
        };
        call_root = node.is("RattleInvocation");
        reference_projection = node.is("Index")
            || node.is("RattleDeref")
            || (node.is("RattleProjection") && node.str("name").is_some_and(integer));
        node = inner;
        projected = true;
    }
}
