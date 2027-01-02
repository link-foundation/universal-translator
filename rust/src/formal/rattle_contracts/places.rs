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
    fields: Option<Vec<bool>>,
}

pub(super) fn permissions(binding: bool, ty: Option<&Node>) -> Permissions {
    let through = match ty {
        Some(t) if t.is("RattleChoice") => {
            permissions(binding, t.node("then")).through
                && permissions(binding, t.node("otherwise")).through
        }
        Some(t) if t.is("RattleReferenceType") || t.is("RattleBorrow") => {
            matches!(t.str("mode"), Some("&mut" | "&pin mut"))
        }
        _ => binding,
    };
    let fields = ty
        .filter(|item| item.is("RattleTuple") || item.is("RattleTupleType"))
        .map(|item| {
            item.nodes("elements")
                .into_iter()
                .map(|element| permissions(false, Some(element)).through)
                .collect()
        });
    Permissions {
        binding,
        through,
        fields,
    }
}

// Follow the storage of a lookup, including one unwrapped with ?.
fn lookup_root(value: &Node) -> Option<&Node> {
    let call = if value.is("RattleTry") {
        value.node("operand")?
    } else {
        value
    };
    if call.is("RattleInvocation")
        && call.flag("macro") != Some(true)
        && (!call.nodes("arguments").is_empty() || call.str("name")?.ends_with("_mut"))
    {
        return call.node("object");
    }
    None
}

// A mutable result from these library calls still requires writable storage.
fn reference_root(value: &Node) -> Option<&Node> {
    if !value.is("RattleInvocation") || value.flag("macro") == Some(true) {
        return None;
    }
    let args = value.nodes("arguments");
    match value.str("name")? {
        "Arc::make_mut" | "Rc::make_mut" if args.len() == 1 => {
            let borrow = args[0];
            if borrow.is("RattleBorrow") && borrow.str("mode") == Some("&mut") {
                return borrow.node("target");
            }
        }
        "or_default" if args.is_empty() => {
            let entry = value.node("object")?;
            if entry.is("RattleInvocation")
                && entry.str("name") == Some("entry")
                && entry.nodes("arguments").len() == 1
            {
                return entry.node("object");
            }
        }
        _ => {}
    }
    None
}

pub(super) fn local_permissions(
    local: &Node,
    writable: &HashMap<&str, Permissions>,
    receiver: &str,
) -> Permissions {
    let mutable = local.flag("mutable").unwrap_or(false);
    if let Some(annotation) = local.node("annotation") {
        return permissions(mutable, Some(annotation));
    }
    let value = local.node("value");
    if let Some(root) = value.and_then(|v| reference_root(v).or_else(|| lookup_root(v))) {
        // A builder called on a fresh constructor has no receiver binding.
        if root.is("RattleInvocation")
            && root.node("object").is_none()
            && root.str("name").is_some_and(|name| name.ends_with("::new"))
        {
            return permissions(mutable, value);
        }
        return Permissions {
            binding: mutable,
            fields: None,
            through: place(root, writable, receiver, true, true),
        };
    }
    permissions(mutable, value)
}

// A store through a reference in an immutable tuple need not replace
// the tuple element. Only look at the selected field on a dereference.
fn tuple_reference(field: &Node, writable: &HashMap<&str, Permissions>) -> Option<bool> {
    if !field.is("RattleProjection") {
        return None;
    }
    let root = field.node("object").filter(|object| object.is("Name"))?;
    let fields = writable.get(root.str("name")?)?.fields.as_ref()?;
    let index = field.str("name").filter(|name| integer(name))?;
    Some(
        index
            .parse::<usize>()
            .ok()
            .and_then(|i| fields.get(i))
            .copied()
            .unwrap_or(false),
    )
}

fn lock_guard(node: &Node) -> bool {
    node.is("RattleInvocation")
        && node.node("object").is_some()
        && node.str("name") == Some("lock")
        && node.nodes("arguments").is_empty()
}

pub(super) fn writable_place(
    node: &Node,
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
    place(node, writable, receiver, assignment, false)
}

fn place(
    mut node: &Node,
    writable: &HashMap<&str, Permissions>,
    receiver: &str,
    assignment: bool,
    mut projected: bool,
) -> bool {
    let mut reference_projection = false;
    let mut call_root = false;
    loop {
        let child = match node.kind.as_str() {
            "Name" => {
                let name = node.str("name").unwrap_or_default();
                if name == "self" && !writable.contains_key(name) {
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
            "RattleDeref" => {
                if let Some(access) = node
                    .node("operand")
                    .and_then(|field| tuple_reference(field, writable))
                {
                    return access;
                }
                if assignment && node.node("operand").is_some_and(lock_guard) {
                    return true;
                }
                node.node("operand")
            }
            "Index"
                if receiver == "self"
                    && !writable.contains_key("self")
                    && node.node("array").is_some_and(|base| {
                        base.is("Name") && base.str("name") == Some("self")
                    }) =>
            {
                return true;
            }
            "Index" => node.node("array"),
            "RattleProjection" => match node.node("object") {
                // Mutex::lock(&self) returns a writable guard, even for a shared receiver.
                Some(guard) if assignment && lock_guard(guard) => {
                    return true;
                }
                None => {
                    return writable
                        .get("self")
                        .map_or_else(|| receiver.ends_with("mut self"), |p| p.through);
                }
                Some(object) if assignment => Some(lookup_root(object).unwrap_or(object)),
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

// Follow only projections of the receiver. A call or pointer dereference
// can provide independent mutable storage, even inside a shared method.
fn receiver_place(target: &Node) -> bool {
    match target.kind.as_str() {
        "Name" => target
            .str("name")
            .is_some_and(|name| name == "self" || name.starts_with("self.")),
        "RattleProjection" => target.node("object").is_some_and(receiver_place),
        "Index" => target.node("array").is_some_and(receiver_place),
        "RattleTuple" => target.nodes("elements").into_iter().any(receiver_place),
        "RattleDeref" => target.node("operand").is_some_and(|op| op.is_name("self")),
        _ => false,
    }
}

pub(super) fn shared_receiver(method: &Node, owner: Option<&Node>) -> bool {
    let receiver = method.str("receiver").unwrap_or_default();
    let moved = owner.filter(|_| matches!(receiver, "self" | "mut self"));
    if let Some(ty) = method.node("receiverType").or(moved) {
        let reference = if ty.str("name") == Some("Pin") {
            ty.nodes("arguments").first().copied()
        } else {
            Some(ty)
        };
        if let Some(inner) = reference.filter(|inner| inner.is("RattleReferenceType")) {
            return matches!(inner.str("mode"), Some("&" | "&pin const"));
        }
    }
    receiver.starts_with('&') && !receiver.ends_with("mut self")
}

pub(super) fn writes_receiver(node: &Node, can_rebind: bool) -> bool {
    use crate::meta::Value;
    fn writes(value: &Value, can_rebind: bool) -> bool {
        match value {
            Value::Node(child) => writes_receiver(child, can_rebind),
            Value::List(items) => items.iter().any(|child| writes(child, can_rebind)),
            _ => false,
        }
    }
    if node.is("RattleMethod") {
        return false;
    }
    (!can_rebind && node.is("Assignment") && node.str("name") == Some("self"))
        || (matches!(node.kind.as_str(), "RattleStore" | "RattleUpdate")
            && node.node("target").is_some_and(receiver_place))
        || node.fields.values().any(|child| writes(child, can_rebind))
}
