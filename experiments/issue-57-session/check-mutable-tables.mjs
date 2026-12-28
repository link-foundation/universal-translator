// Compare dense rows, ordered own properties and writes through aliases.
// Read each derived index for the first time *after* mutating its input.
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSource } from './module-bindings.mjs';
import { translateTableModule } from './table-exports.mjs';

const source = readSource('js/src/natural/levels.js');
const { output } = translateTableModule(source, 'javascript');
// Use an independent module instance to keep mutations local to the probe.
const api = await import(
  `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`
);
const maps = [
  ['binaryTemplates', 'BINARY_TEMPLATES'],
  ['unaryTemplates', 'UNARY_TEMPLATES'],
  ['levelIndex', 'LEVEL_INDEX'],
  ['levelOfTemplate', 'LEVEL_OF_TEMPLATE'],
  ['operatorOfTemplate', 'OPERATOR_OF_TEMPLATE'],
];
assert.deepEqual(
  Object.keys(api).sort(),
  ['levels', ...maps.map(([key]) => key)].sort()
);
const expected = [];
const record = () => {
  for (const row of api.levels) {
    expected.push(
      [row.name, row.templates.join(','), row.associativity].join('|')
    );
  }
};
const entries = (name) => {
  for (const pair of Object.entries(api[name])) {
    expected.push([name, ...pair].join('|'));
  }
};
record();
entries('binaryTemplates');
entries('unaryTemplates');
const alias = api.levels[0];
const nested = alias.templates;
api.levels.push(alias);
api.levels.push({ name: 'custom', templates: nested, associativity: 'none' });
alias.name = 'edited';
nested.push('extra');
api.binaryTemplates.divide = 'changed';
delete api.unaryTemplates.not;
record();
for (const [key] of maps) {
  entries(key);
}
assert.equal(api.operatorOfTemplate.divide, 'divide');
assert.equal(api.levelIndex.join, 0);
assert.equal(api.levelIndex.missing, undefined);
api.levelIndex.join = 50;
delete api.levelIndex.or;
api.levelIndex.or = 99;
entries('levelIndex');

const printEntries = ([name, binding]) => `
    ${binding}.with_borrow(|table| {
        for (k,v) in table.entries() {
            println!("${name}|{}|{}",k,v);
        }
    });`;
const input = `pub mod tables {
${output}}
use tables::*;
fn rows() {
    LEVELS.with_borrow(|levels|{
        for row in levels {
            let item=row.borrow();
            println!("{}|{}|{}",item.name,item.templates.borrow().join(","),item.associativity);
        }
    });
}
fn main(){
    rows();
    ${maps.slice(0, 2).map(printEntries).join('')}
    let alias = LEVELS.with_borrow(|rows| rows[0].clone());
    let nested = alias.borrow().templates.clone();
    LEVELS.with_borrow_mut(|rows| rows.push(alias.clone()));
    LEVELS.with_borrow_mut(|rows| {
        let custom = (String::from("custom"), nested.clone(), String::from("none"));
        rows.push(std::rc::Rc::new(std::cell::RefCell::new(custom.into())));
    });
    alias.borrow_mut().name = "edited".into();
    nested.borrow_mut().push("extra".into());
    BINARY_TEMPLATES.with_borrow_mut(|table| table.set("divide".into(), "changed".into()));
    UNARY_TEMPLATES.with_borrow_mut(|table| {table.remove("not");});
    rows();
    ${maps.map(printEntries).join('')}
    OPERATOR_OF_TEMPLATE.with_borrow(|table| assert_eq!(table.get("divide").map(String::as_str), Some("divide")));
    LEVEL_INDEX.with_borrow_mut(|table| {
        assert_eq!(table.get("join"), Some(&0));
        assert_eq!(table.get("missing"), None);
        table.set("join".into(), 50);
        table.remove("or");
        table.set("or".into(), 99);
    });
    ${printEntries(maps[2])}
}
`;
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const directory = mkdtempSync(join(tmpdir(), 'mutable-tables-'));
  try {
    const binary = join(directory, 'probe');
    execFileSync('rustc', ['--edition=2021', '-Dwarnings', '-', '-o', binary], {
      input,
      timeout: 30000,
    });
    const result = execFileSync(binary, [], {
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(result, `${expected.join('\n')}\n`);
    console.log(
      `Matched ${expected.length} mutable rows and ordered entries before and after updates.`
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
