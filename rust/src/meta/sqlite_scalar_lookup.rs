//! Lower pure scalar searches and fixed-width comparisons before vector
//! planning. No helper argument or caller control flow is evaluated here.
use super::{Node, binary, block, name, number, rewrite, tree::MAX_SAFE_INTEGER, walk};
use std::collections::{BTreeMap, BTreeSet};

fn named(v: &Node, key: &str) -> bool {
    v.is("Name") && v.str("name") == Some(key)
}

fn integer(v: &Node) -> Option<f64> {
    let n = v.number("value")?;
    (v.is("Number")
        && v.str("type")? == "integer"
        && n.fract() == 0.0
        && n.abs() <= MAX_SAFE_INTEGER
        && n.to_bits() != (-0.0f64).to_bits())
    .then_some(n)
}

fn range(v: &Node, n: usize) -> Option<()> {
    (v.is("CountingLoop")
        && v.get("step").is_none()
        && integer(v.node("start")?)? == 0.0
        && integer(v.node("end")?)? == n as f64)
        .then_some(())
}

fn equality(test: &Node) -> Option<(&Node, &Node)> {
    let left = test.node("left")?;
    let [a, b] = *left.nodes("arguments").as_slice() else {
        return None;
    };
    (test.is("Binary")
        && test.str("operator")? == "equal"
        && integer(test.node("right")?)? == 0.0
        && left.is("TextCompare"))
    .then_some((a, b))
}

fn alphabet(leaf: &Node) -> Option<(&str, f64)> {
    let [param] = *leaf.nodes("parameters").as_slice() else {
        return None;
    };
    let [table, counted, fallback] = *leaf.node("body")?.nodes("statements").as_slice() else {
        return None;
    };
    let literal = table.node("value")?;
    let symbols = literal.str("value")?;
    let key = param.str("name")?;
    let slot = table.str("name")?;
    let variable = counted.str("variable")?;
    if leaf.str("returnType")? != "integer"
        || param.str("type")? != "text"
        || !table.is("Declaration")
        || table.flag("mutable") == Some(true)
        || !literal.is("Text")
        || symbols.encode_utf16().count() > 128
        || key == slot
        || key == variable
        || slot == variable
        || !fallback.is("Return")
    {
        return None;
    }
    range(counted, symbols.chars().count())?;
    let [guard] = *counted.node("body")?.nodes("statements").as_slice() else {
        return None;
    };
    let [result] = *guard.node("then")?.nodes("statements").as_slice() else {
        return None;
    };
    let (item, arg) = equality(guard.node("condition")?)?;
    let [source, index] = *item.nodes("arguments").as_slice() else {
        return None;
    };
    (guard.is("If")
        && guard.get("otherwise").is_none()
        && item.is("TextItem")
        && named(source, slot)
        && named(index, variable)
        && named(arg, key)
        && result.is("Return")
        && named(result.node("value")?, variable))
    .then_some((symbols, integer(fallback.node("value")?)?))
}

pub(super) fn search(root: &Node, leaf: &Node) -> Option<Node> {
    let (symbols, missing) = alphabet(leaf)?;
    let callee = leaf.str("name")?;
    let mut used = false;
    let body = rewrite(root.node("body")?.clone(), |v| {
        if v.is("Call")
            && v.str("callee") == Some(callee)
            && let [key] = *v.nodes("arguments").as_slice()
        {
            used = true;
            return Node::new("ScalarLookup")
                .with("symbols", symbols)
                .with("missing", missing)
                .with("key", key.clone());
        }
        v
    });
    used.then(|| root.clone().with("body", body))
}

fn stride(v: &Node, variable: &str) -> Option<()> {
    (v.is("Binary")
        && v.str("operator")? == "multiply"
        && integer(v.node("left")?)? == 2.0
        && named(v.node("right")?, variable))
    .then_some(())
}

// Two nonempty scalars have nonzero ranks. A missing part in the key
// necessarily differs from the complete literal pair, even after packing.
fn pair_test(counted: &Node) -> Option<(&str, Node)> {
    let guard = *counted.node("body")?.nodes("statements").first()?;
    let (slice, key) = equality(guard.node("condition")?)?;
    let [literal, start, end] = *slice.nodes("arguments").as_slice() else {
        return None;
    };
    let length = literal.str("value")?.chars().count();
    if !guard.is("If")
        || !slice.is("TextSlice")
        || !key.is("Name")
        || !literal.is("Text")
        || !length.is_multiple_of(2)
        || !end.is("Binary")
        || end.str("operator")? != "add"
        || integer(end.node("right")?)? != 2.0
    {
        return None;
    }
    range(counted, length / 2)?;
    let variable = counted.str("variable")?;
    stride(start, variable)?;
    stride(end.node("left")?, variable)?;
    let item = |index| Node::new("TextItem").with("arguments", vec![literal.clone(), index]);
    let parts = vec![
        item(start.clone()),
        item(binary("add", start.clone(), number(1.0))),
    ];
    let key = key.str("name")?;
    Some((
        key,
        binary(
            "equal",
            Node::new("ScalarPair").with("parts", parts),
            name(key),
        ),
    ))
}

pub(super) fn pairs(body: &Node) -> Option<Node> {
    let mut pairs = BTreeSet::new();
    let mut uses = BTreeMap::<String, usize>::new();
    let mut written = BTreeSet::new();
    walk(body, |v| {
        let Some(key) = v.str("name") else { return };
        if v.is("Name") {
            *uses.entry(key.to_owned()).or_default() += 1;
        } else if v.is("Assignment") || v.is("AssignmentExpression") {
            written.insert(key.to_owned());
        } else if v.is("Declaration")
            && v.flag("mutable") != Some(true)
            && let Some(value) = v.node("value")
            && value.is("Interpolation")
            && let [a, b] = *value.nodes("parts").as_slice()
            && a.is("TextItem")
            && b.is("TextItem")
        {
            pairs.insert(key.to_owned());
        }
    });
    if pairs.is_empty() {
        return None;
    }
    let mut matched = BTreeSet::new();
    let transformed = rewrite(body.clone(), |v| {
        if v.is("CountingLoop")
            && let Some((key, test)) = pair_test(&v)
            && uses.get(key) == Some(&1)
            && pairs.contains(key)
            && !written.contains(key)
            && !v.str("variable").is_some_and(|s| written.contains(s))
            && let Some(body) = v.node("body")
        {
            matched.insert(key.to_owned());
            let mut items = body.node_list("statements");
            items[0].set("condition", test);
            return v.with("body", block(items));
        }
        v
    });
    if matched.is_empty() {
        return None;
    }
    Some(rewrite(transformed, |v| {
        if v.is("Declaration")
            && v.str("name").is_some_and(|s| matched.contains(s))
            && let Some(value) = v.node("value")
            && value.is("Interpolation")
        {
            let parts = value.node_list("parts");
            return v
                .with("type", "integer")
                .with("value", Node::new("ScalarPair").with("parts", parts));
        }
        v
    }))
}
