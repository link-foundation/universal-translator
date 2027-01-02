//! Storage for bounded rows of integer arguments and compact byte batches.
use super::super::sqlite_vector::ARRAY_ARITY;
use super::{
    DATA, Node, OFFSETS, ROW, SIZE, at, binary, block, counted, declare, name, number, vector,
};

// Use the SQLite writer's full JSON array arity to save state columns. A row
// can span the split, so choose its source by absolute element position.
pub(super) fn chunks(key: &str, values: Vec<Node>) -> Vec<Node> {
    // inputs() has proved that each of these arguments is a byte.
    // Six fit exactly in a binary64 cell. Keep offsets in bytes throughout.
    if values.len() > 1024 {
        let powers = std::array::from_fn::<_, 6, _>(|i| 256_f64.powi(i as i32));
        let cells = values
            .chunks(6)
            .map(|part| {
                number(
                    part.iter()
                        .zip(powers)
                        .map(|(v, power)| v.number("value").expect("validated byte") * power)
                        .sum(),
                )
            })
            .collect();
        let mut arrays = vec![vector(
            &format!("{key}powers"),
            powers.into_iter().map(number).collect(),
        )];
        arrays.extend(chunks(key, cells));
        return arrays;
    }
    let mut groups = values.chunks(ARRAY_ARITY);
    let mut arrays = vec![vector(key, groups.next().unwrap_or_default().to_vec())];
    for (i, group) in groups.enumerate() {
        arrays.push(vector(
            &format!("{key}tail{}", (i + 1) * ARRAY_ARITY),
            group.to_vec(),
        ));
    }
    arrays
}

pub(super) fn copy_input(key: &str, count: usize, suffix: &str) -> Vec<Node> {
    // Named lengths support empty fills, so input arrays need no padding.
    let data = format!("{DATA}{suffix}");
    let offsets = format!("{OFFSETS}{suffix}");
    let start = at(&offsets, name(ROW));
    let size = format!("{SIZE}{suffix}");
    let cursor = format!("utarraycursor{suffix}");
    let end = at(&offsets, binary("add", name(ROW), number(1.0)));
    let array = Node::new("NewArray")
        .with("length", name(&size))
        .with("fill", number(0.0));
    let index = binary("add", start.clone(), name(&cursor));
    let packed = count > 1024;
    let pos = if packed {
        binary("divide", index.clone(), number(6.0))
    } else {
        index.clone()
    };
    let assign = |cell: Node| {
        let value = if packed {
            let power = at(
                &format!("{data}powers"),
                binary("remainder", index.clone(), number(6.0)),
            );
            binary("remainder", binary("divide", cell, power), number(256.0))
        } else {
            cell
        };
        Node::new("IndexAssignment")
            .with("name", key)
            .with("index", name(&cursor))
            .with("value", value)
    };
    // At most four guards for eleven chunks. A branch never reads a
    // chunk unless it owns the selected element.
    fn select(
        data: &str,
        pos: &Node,
        assign: &impl Fn(Node) -> Node,
        lo: usize,
        hi: usize,
    ) -> Node {
        if hi - lo <= 1 {
            if lo == 0 {
                return assign(at(data, pos.clone()));
            }
            let offset = lo * ARRAY_ARITY;
            let index = binary("subtract", pos.clone(), number(offset as f64));
            return assign(at(&format!("{data}tail{offset}"), index));
        }
        let mid = (lo + hi).div_ceil(2);
        Node::new("If")
            .with(
                "condition",
                binary("less", pos.clone(), number((mid * ARRAY_ARITY) as f64)),
            )
            .with("then", block(vec![select(data, pos, assign, lo, mid)]))
            .with("otherwise", block(vec![select(data, pos, assign, mid, hi)]))
    }
    let copy = select(
        &data,
        &pos,
        &assign,
        0,
        count.div_ceil(if packed { 6 * ARRAY_ARITY } else { ARRAY_ARITY }),
    );
    vec![
        declare(&size, "integer", binary("subtract", end, start)),
        declare(key, "array", array).with("elementsAssigned", true),
        counted(&cursor, name(&size), vec![copy]),
    ]
}
