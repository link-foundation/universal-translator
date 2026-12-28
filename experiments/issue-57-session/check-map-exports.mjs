// Feed the same shared dependency to the translated Rust module. Compare
// with the live JS exports before and after mutations to the rows and maps.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  ioOperations,
  systemMetaTypes,
  systemRustTypes,
} from '../../js/src/meta/io.js';
import { readSource } from './module-bindings.mjs';
import { translateTextModule } from './text-functions.mjs';

const path = 'js/src/meta/io.js';
const { output } = translateTextModule(readSource(path), 'javascript', path);
const rows = Object.entries(JSON.parse(readSource('data/io-operations.json')));
assert.deepEqual([...ioOperations], rows);
const quote = JSON.stringify;
const setup = rows
  .map(
    ([key, { result, rustType }]) =>
      `    add(&mut source, ${quote(key)}, ${quote(result)}, ${rustType === undefined ? 'None' : `Some(${quote(rustType)})`});`
  )
  .join('\n');
const input = `${output}
struct Row { result: String, kind: Option<String> }
impl TextFields for Row {
    fn text(&self, key: &str) -> Option<&str> {
        match key {
            "result" => Some(&self.result),
            "rustType" => self.kind.as_deref(),
            _ => None,
        }
    }
}
type Rows = Entries<Rc<RefCell<Row>>>;
fn add(rows: &mut Rows, key: &str, result: &str, kind: Option<&str>) {
    rows.set(key.into(), Rc::new(RefCell::new(Row { result: result.into(), kind: kind.map(str::to_owned) })));
}
fn load(source: &Rows) -> Exports<Row> {
    instantiate(|path| {
        assert_eq!(path, "../../../data/io-operations.json");
        let mut entries = Entries::new();
        for (key, row) in source.entries() {
            entries.set(key.clone(), Rc::clone(row));
        }
        entries
    })
}
fn main() {
    let mut source = Entries::new();
${setup}
    let mut api = load(&source);
    for (key, row) in api.io_operations.entries() {
        let row = row.borrow();
        println!("{}|{}|{}", key, row.result, row.kind.as_deref().unwrap_or_default());
    }
    for table in [&api.system_rust_types, &api.system_meta_types] {
        for (k,v) in table.entries() { println!("{}|{}", k, v); }
    }
    let row = source.remove("ThreadStart").unwrap();
    row.borrow_mut().kind = Some("updated".into());
    assert_eq!(api.io_operations.get("ThreadStart").unwrap().borrow().kind.as_deref(), Some("updated"));
    let handle = api.system_rust_types.remove("thread-handle").unwrap();
    assert_eq!(handle, "common_library::ThreadHandle");
    assert_eq!(api.system_meta_types.get(&handle).unwrap(), "thread-handle");

    let mut duplicates = Entries::new();
    add(&mut duplicates, "1", "x", Some("old"));
    add(&mut duplicates, "2", "y", Some("same"));
    add(&mut duplicates, "3", "x", Some("same"));
    add(&mut duplicates, "4", "z", Some(""));
    let api = load(&duplicates);
    assert_eq!(api.system_rust_types.entries(), &[("x".into(), "same".into()), ("y".into(), "same".into())]);
    assert_eq!(api.system_meta_types.entries(), &[("same".into(), "y".into())]);
}
`;
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const directory = mkdtempSync(join(tmpdir(), 'map-exports-'));
  try {
    const binary = join(directory, 'probe');
    execFileSync(
      'rustc',
      ['--edition=2021', '-Dwarnings', '-C', 'debuginfo=0', '-', '-o', binary],
      { input }
    );
    const result = execFileSync(binary, [], { encoding: 'utf8' });
    const expected = [
      ...[...ioOperations].map(([key, row]) => [key, row.result, row.rustType]),
      ...systemRustTypes,
      ...systemMetaTypes,
    ].map((row) => row.join('|'));
    assert.equal(result, [...expected, ''].join('\n'));
    console.log(
      `Matched ${rows.length} shared rows, both ordered maps, mutation and duplicate keys.`
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
