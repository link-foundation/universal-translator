"""Check the two SQLite planners on the same input trees without building the full crate.

The JS reader supplies the trees. Compile the Rust planner and its dependencies
alone, omitting the JSON reader, source positions, and SQL readback. Compare
the resulting executable statement trees, including all array entries.
With --flow, time one unoptimized Rust preflight of page 13005 instead.
With --test, run the isolated vector memory regression.
"""
import json
from pathlib import Path
import resource
import subprocess
import sys
import tempfile


def part(module, start=None, stop=None):
    source = Path(f'rust/src/meta/{module}.rs').read_text()
    first = source.index(start) if start else 0
    return source[first:source.index(stop, first) if stop else None]


def module(name, source=None):
    return f'mod {name} {{\n{source or part(name)}\n}}\n'


def value(item):
    if isinstance(item, dict):
        terms = ''.join(
            f'.with("{key}",{value(v)})'
            for key, v in item.items() if key != 'kind'
        )
        return f'Value::Node(Node::new("{item.get("kind", "Parameter")}"){terms})'
    if isinstance(item, list):
        return 'Value::List(vec![' + ','.join(map(value, item)) + '])'
    if isinstance(item, str):
        return f'Value::from({json.dumps(item, ensure_ascii=False)})'
    if isinstance(item, bool):
        return f'Value::Bool({str(item).lower()})'
    assert isinstance(item, int)
    return f'Value::Number({item}.0)'


def statements(rows):
    # Number and Name builders in JS add inferred types before type checking.
    for row in rows:
        if isinstance(row, dict):
            if row.get("kind") in ('Number', 'Name') and row.get('type') == 'integer':
                del row['type']
            statements(row.values())
        elif isinstance(row, list):
            statements(row)
    return rows


flow = sys.argv[1:] == ['--flow']
test = sys.argv[1:] == ['--test']
driver = '''
import {readFileSync} from 'node:fs';
import {createTranslator} from './js/src/index.js';
import {lowerSqlOutput} from './js/src/meta/sql-values.js';
import {planIntegerFlow} from './js/src/meta/sqlite-flow.js';
const t = createTranslator();
const flow = process.argv[1] === 'flow';
for (const id of flow ? [13005] : [961, 2006, 7978, 9910, 9983, 12109, 13648, 13784, 18580, 18599, 18638, 18691, 20200]) {
  const {source} = JSON.parse(readFileSync('examples/rosetta/' + id + '.json'));
  const tree = t.toMeta(source, 'javascript');
  const result = lowerSqlOutput(tree, 'sql');
  if (result.functions.length) throw Error('Not expanded');
  if (flow) {
    const {names, steps, grouped} = planIntegerFlow(result);
    console.log(JSON.stringify([id, result, [names, steps.length, grouped]]));
  } else {
    console.log(JSON.stringify([id, tree, result.main.statements]));
  }
}
'''
cases = [] if test else list(map(json.loads, subprocess.check_output(
    ['node', '--max-old-space-size=192', '--input-type=module', '-e', driver,
     'flow' if flow else 'statements'],
    text=True).splitlines()))

src = '''#![allow(dead_code, unused_imports)]
mod source_origins {
    #[derive(Debug)]
    pub struct SourceOrigin;
    pub fn inherit(node:super::Node, _: &super::Node)->super::Node {node}
}
'''
src += module('tree', part('tree', stop='/// Read a typed node') +
              part('tree', 'impl From<Node> for Value'))
src += 'use tree::*;\n' + part('mod', '/// A failure to read', 'impl fmt::Display')
src += module('counted_line_output')
src += module('sql_values', part('sql_values', 'pub(crate) fn writes_unescaped',
                                 'pub(crate) fn printed_literal'))
src += module('sqlite_recurrence', part('sqlite_recurrence', stop='pub(crate) fn normalize'))
src += module('sqlite_vector') + module('sqlite_fixed')
src += module('sqlite_flow', part('sqlite_flow', stop='#[derive(Clone, Default)]\nstruct Bindings'))
src += module('sqlite_helper', 'use super::*;\n' +
              'use std::collections::{BTreeMap,BTreeSet};\n' +
              part('sqlite_helper', 'pub(super) fn declare', 'fn leaf_value') +
              '''pub fn single(tree: &Node) -> Option<Vec<Node>> {
                    let main = tree.node("main")?;
                    let isolated = bindings(tree.nodes("functions")[0], main, false)?;
                    let mut used = false;
                    let body = visit(main, &isolated, &mut used, false, 0)?;
                    used.then_some(body.node_list("statements"))
                }''' +
              part('sqlite_helper', 'pub(super) fn integer_function', 'fn inert_operand') +
              part('sqlite_helper', 'pub(super) fn lower_text_exits', 'fn branch_body'))
src += module('sqlite_eager')
src += 'fn main(){\n'
for page, tree, _ in cases:
    src += f'let Value::Node(tree)={value(tree)} else {{panic!()}};\n'
    if flow:
        src += '''
        let start = std::time::Instant::now();
        let p = sqlite_flow::plan(&tree).unwrap();
        eprintln!("Rust flow preflight: {:?}",start.elapsed());
        println!("[{:?},{},{}]",p.names,p.steps.len(),p.grouped);
        '''
        continue
    planner = 'sqlite_helper::single' if page in (2006, 7978) else 'sqlite_eager::inline'
    src += f'let rows={planner}(&tree).expect("page {page}");\n'
    src += 'println!("{}",to_json(Some(&Value::from(rows))));\n'
src += '}\n'
with tempfile.TemporaryDirectory() as tmp:
    exe = Path(tmp) / 'planner'
    subprocess.run(['rustc', '--edition=2024', '-Cdebuginfo=0', '-Ccodegen-units=1',
                    *(['--test'] if test else []),
                    '-o', exe, '-'], input=src, text=True, check=True)
    if test:
        subprocess.run([exe, 'sqlite_vector::'], check=True)
        output = ''
    else:
        output = subprocess.check_output([exe], text=True)
    for (page, _, expected), line in zip(cases, output.splitlines(), strict=True):
        actual = statements(json.loads(line))
        if flow:
            assert actual == expected, (actual, expected)
            print(page, len(actual[0]), 'columns and', actual[1], 'steps match')
            continue
        for i, (a, b) in enumerate(zip(actual, statements(expected), strict=True)):
            assert a == b, (page, i, str(a)[:300], str(b)[:300])
        print(page, len(actual), 'statements match')
print('Peak subprocess RSS (KiB)', resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss)
