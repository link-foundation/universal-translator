//! Ranges in closed text inputs are immutable views into scalar tables.
use super::{
    Node, Source, Tables, assign, at, binary, branch, counted, declare, jump, name, number,
};

impl Tables {
    pub(super) fn capture(&mut self, item: &Node, statements: &mut Vec<Node>) -> Option<()> {
        // A word cursor reuses its storage on the next pass.
        if item.flag("mutable") == Some(true) || !self.word_setup.is_empty() {
            return None;
        }
        let prefix = format!("utinputspan{}", self.inputs.len() + self.plain.len());
        let view = self.slice_range(item.node("value")?, &prefix, statements, false)?;
        self.inputs.insert(item.str("name")?.to_owned(), view);
        Some(())
    }

    // Snapshot both endpoints before later statements can change the bounds.
    fn slice_range(
        &self,
        slice: &Node,
        prefix: &str,
        statements: &mut Vec<Node>,
        immediate: bool,
    ) -> Option<Source> {
        let [input, start, end]: [&Node; 3] = slice.nodes("arguments").try_into().ok()?;
        // A comparison finishes before another write can change the slot.
        // Captured slices must continue to borrow immutable storage only.
        let local;
        let data = if immediate
            && let Some(key) = input.str("name")
            && self.indexed.iter().any(|k| k == key)
        {
            let length = self.lengths.get(key)?;
            local = Source {
                slot: format!("{length}slot"),
                size: name(length),
                bounds: None,
            };
            &local
        } else {
            self.source(input)?
        };
        if data.bounds.is_some() {
            return None;
        }
        let lo = format!("{prefix}lo");
        let hi = format!("{prefix}hi");
        statements.push(declare(&lo, "integer", start.clone()).with("mutable", true));
        statements.push(branch(
            binary("less", name(&lo), number(0.0)),
            vec![assign(&lo, number(0.0))],
            None,
        ));
        statements.push(declare(&hi, "integer", end.clone()).with("mutable", true));
        statements.push(branch(
            binary("greater", name(&hi), data.size.clone()),
            vec![assign(&hi, data.size.clone())],
            None,
        ));
        statements.push(branch(
            binary("less", name(&hi), name(&lo)),
            vec![assign(&hi, name(&lo))],
            None,
        ));
        Some(Source {
            slot: data.slot.clone(),
            size: binary("subtract", name(&hi), name(&lo)),
            bounds: Some((name(lo), name(hi))),
        })
    }

    pub(super) fn condition(&mut self, test: &Node, statements: &mut Vec<Node>) -> Option<Node> {
        if test.is("Binary") && matches!(test.str("operator")?, "and" | "or") {
            // Do not evaluate a guarded index until the left operand allows it.
            let left = self.condition(test.node("left")?, statements)?;
            let key = format!("utinputguard{}", self.comparisons);
            self.comparisons += 1;
            let mut right = Vec::new();
            let value = self.condition(test.node("right")?, &mut right)?;
            let yes = vec![assign(&key, number(1.0))];
            right.push(branch(value, yes.clone(), None));
            statements.push(declare(&key, "integer", number(0.0)).with("mutable", true));
            statements.push(if test.str("operator")? == "and" {
                branch(left, right, None)
            } else {
                branch(left, yes, Some(right))
            });
            return Some(binary("equal", name(key), number(1.0)));
        }
        if !test.is("Binary") || !test.node("left")?.is("TextCompare") {
            return Some(test.clone());
        }
        let [slice, word]: [&Node; 2] = test.node("left")?.nodes("arguments").try_into().ok()?;
        if !slice.is("TextSlice") || !(word.is("Name") || word.is("Text")) {
            return None;
        }
        let prefix = format!("utinputcmp{}", self.comparisons);
        self.comparisons += 1;
        let data = self.slice_range(slice, &prefix, statements, true)?;
        let (lo, _) = data.bounds?;
        let other = self.source(word)?;
        let i = format!("{prefix}i");
        let offset = other.bounds.as_ref().map_or_else(
            || name(&i),
            |(start, _)| binary("add", start.clone(), name(&i)),
        );
        statements.push(declare(&prefix, "integer", number(1.0)).with("mutable", true));
        let mismatch = binary(
            "notEqual",
            at(&data.slot, binary("add", lo, name(&i))),
            at(&other.slot, offset),
        );
        let stop = branch(mismatch, vec![assign(&prefix, number(1.0)), jump(1)], None);
        let scan = counted(&i, number(0.0), other.size.clone(), vec![stop]);
        statements.push(branch(
            binary("equal", data.size, other.size.clone()),
            vec![assign(&prefix, number(0.0)), scan],
            None,
        ));
        Some(binary(test.str("operator")?, name(prefix), number(0.0)))
    }
}
