use super::{
    Node, Source, Tables, at, binary, branch, counted, declare, name, number, text_value, vector,
};

impl Tables {
    // Copy only this row's characters. Even the end sentinel must not
    // expose the next call's input through the shared backing vector.
    pub(super) fn column(
        &mut self,
        key: &str,
        storage: &str,
        param: &str,
        values: &[&Node],
        position: Node,
    ) -> Option<()> {
        let mut starts = vec![number(0.0)];
        let mut data = Vec::new();
        for value in values {
            data.extend(self.codes(text_value(value)?)?);
            if data.len() > 1024 {
                return None;
            }
            starts.push(number(data.len() as f64));
        }
        let pos = format!("{storage}pos");
        let off = format!("{key}off");
        let size = format!("{key}size");
        let j = format!("{key}j");
        let slot = format!("{key}slot");
        // Pack four base-100 ranks into each signed 32-bit cell. Offsets
        // still count scalars so two calls may share a cell at the boundary.
        let compact = data.len() > 64;
        if compact {
            data = data
                .chunks(4)
                .map(|chunk| {
                    chunk
                        .iter()
                        .rev()
                        .try_fold(0.0, |v, rank| Some(v * 100.0 + rank.number("value")?))
                        .map(number)
                })
                .collect::<Option<Vec<_>>>()?;
        }
        let mut chunks = data.chunks(64);
        // Each traversal owns its own scratch space, but reads the same
        // immutable data, offsets and powers as the first traversal.
        let before = self.outer.len();
        self.outer.push(vector(
            storage,
            "array",
            chunks.next().unwrap_or_default().to_vec(),
        ));
        self.outer.push(vector(&pos, "array", starts));
        self.inner
            .push(declare(&off, "integer", at(&pos, position.clone())));
        let end = at(&pos, binary("add", position, number(1.0)));
        self.inner.push(declare(
            &size,
            "integer",
            binary("subtract", end, name(&off)),
        ));
        let array = Node::new("NewArray")
            .with("length", binary("add", name(&size), number(1.0)))
            .with("fill", number(0.0));
        self.inner
            .push(declare(&slot, "array", array).with("elementsAssigned", true));
        let index = binary("add", name(&off), name(&j));
        let read = if compact {
            let powers = format!("{storage}powers");
            self.outer.push(vector(
                &powers,
                "array",
                [1.0, 100.0, 10000.0, 1000000.0]
                    .into_iter()
                    .map(number)
                    .collect(),
            ));
            let divisor = at(&powers, binary("remainder", index.clone(), number(4.0)));
            let position = binary("divide", index, number(4.0));
            self.packed_read(storage, &data, &slot, &j, position, |cell| {
                binary(
                    "remainder",
                    binary("divide", cell, divisor.clone()),
                    number(100.0),
                )
            })
        } else {
            self.packed_read(storage, &data, &slot, &j, index, std::convert::identity)
        };
        if storage != key {
            self.outer.truncate(before);
        }
        self.inner
            .push(counted(&j, number(0.0), name(&size), vec![read]));
        self.inputs.insert(
            param.to_owned(),
            Source {
                bounds: None,
                slot,
                size: name(size),
            },
        );
        Some(())
    }

    pub(super) fn packed_read(
        &mut self,
        key: &str,
        data: &[Node],
        slot: &str,
        j: &str,
        index: Node,
        unpack: impl Fn(Node) -> Node,
    ) -> Node {
        let copy = |value: Node| {
            Node::new("IndexAssignment")
                .with("name", slot)
                .with("index", name(j))
                .with("value", unpack(value))
        };
        let mut read = copy(at(key, index.clone()));
        for (part, chunk) in data.chunks(64).skip(1).enumerate() {
            let start = (part + 1) * 64;
            let tail = format!("{key}tail{start}");
            self.outer.push(vector(&tail, "array", chunk.to_vec()));
            read = branch(
                binary("less", index.clone(), number(start as f64)),
                vec![read],
                Some(vec![copy(at(
                    &tail,
                    binary("subtract", index.clone(), number(start as f64)),
                ))]),
            );
        }
        read
    }
}
