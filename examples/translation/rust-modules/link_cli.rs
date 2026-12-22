// Small in-memory implementation of the storage API for the translation example.
// The query returns the matching rows in ascending index order.
pub struct LinkStorage {
    pairs: Vec<[u32; 2]>,
}

pub struct Row {
    pub index: u32,
}

impl LinkStorage {
    pub fn in_memory(_persistent: bool) -> Self {
        Self {
            pairs: vec![[0, 0]],
        }
    }

    pub fn with_indexed_lookups(self) -> Self {
        self
    }

    pub fn ensure_created(&mut self, id: u32) {
        while self.pairs.len() <= id as usize {
            self.pairs.push([0, 0]);
        }
    }

    pub fn update_raw(&mut self, id: u32, a: u32, b: u32) -> Result<(), ()> {
        self.pairs[id as usize] = [a, b];
        Ok(())
    }

    pub fn query(&self, id: Option<u32>, a: Option<u32>, b: Option<u32>) -> Vec<Row> {
        let mut rows = Vec::new();
        for (i, pair) in self.pairs.iter().enumerate().skip(1) {
            let index = i as u32;
            if (id == None || id == Some(index))
                && (a == None || a == Some(pair[0]))
                && (b == None || b == Some(pair[1]))
            {
                rows.push(Row { index });
            }
        }
        rows
    }
}
