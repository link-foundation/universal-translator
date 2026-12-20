// A counterexample to forwarding the entire Rust common library. Validate
// both real interfaces independently. Never promote a module on this basis.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as facade from '../../js/src/common-library.mjs';
import * as implementation from '../../common-library/common-library.mjs';
import { bindingLinks, linkModules, readSource } from './module-bindings.mjs';
import { ASPECTS } from '../../js/src/meta/question-aspects.js';
import { translateTextModule } from './text-functions.mjs';
import { forwardingRequests } from './forwarding-exports.mjs';
import { parseModule } from '../issue-32/source-obligations.mjs';

const path = 'js/src/common-library.mjs';
const types = 'js/src/common-library.d.mts';
const declaration = 'common-library/common-library.d.mts';
function requests(file) {
  return forwardingRequests(parseModule(readSource(file), file).program);
}
assert.ok(requests(path));
assert.equal(requests(types), requests(path));
const graph = linkModules([path, declaration]);
assert.ok(bindingLinks(graph));
const names = Object.keys(facade).sort();
assert.deepEqual(names, [...graph.get(declaration).exports.keys()].sort());
assert.deepEqual(names, [...graph.get(path).exports.keys()].sort());
for (const name of names) {
  assert.deepEqual(graph.get(path).exports.get(name), {
    path: 'common-library/common-library.mjs',
    name,
    external: false,
  });
  assert.equal(facade[name], implementation[name]);
}
assert.equal(facade.stackPush, facade.queueEnqueue);
assert.equal(facade.stackSize, facade.queueSize);
const items = facade.stackCreate();
facade.queueEnqueue(items, 7);
assert.equal(facade.stackPop(items), 7);
assert.ok(!names.includes('ThreadHandle'));
console.log(
  `JavaScript forwards ${names.length} declared bindings. Stack and queue operations alias and share storage.`
);

const directory = mkdtempSync(join(tmpdir(), 'forwarding-'));
try {
  // Check visibility and values from outside each generated module.
  const owner = 'js/src/meta/questions.js';
  const dependency = readSource('rust/src/meta/questions.rs');
  const forwarded = (spec) => {
    const source = `export ${spec} from './question-aspects.js';\n`;
    return translateTextModule(source, 'javascript', owner).output;
  };
  const expected = JSON.stringify(ASPECTS);
  const input = `mod questions {
${dependency}}
mod renamed {
${forwarded('{ ASPECTS as allNames }')}}
mod named {
${forwarded('{ ASPECTS }')}}
mod wildcard {
${forwarded('*')}}
fn main() {
    assert_eq!(renamed::ALL_NAMES, ${expected});
    assert_eq!(named::ASPECTS, ${expected});
    assert_eq!(wildcard::ASPECTS, ${expected});
}
`;
  const binary = join(directory, 'probe');
  execFileSync('rustc', ['--edition=2021', '-Dwarnings', '-', '-o', binary], {
    input,
    timeout: 30000,
  });
  execFileSync(binary, [], { timeout: 30000 });
  console.log(
    'Renamed, named and wildcard reexports compiled and matched the JS dependency.'
  );
  const library = fileURLToPath(
    new URL('../../common-library/common_library.rs', import.meta.url)
  );
  function compile(expression) {
    const input = `#[path=${JSON.stringify(library)}] mod library;
mod facade {pub use super::library::*;}
fn main() {
    let _:Option<facade::ThreadHandle>=None;
    let mut items=facade::stack_create::<i64>();
    ${expression}
    assert_eq!(facade::stack_pop(&mut items),7);
}`;
    const result = spawnSync(
      'rustc',
      [
        '--edition=2021',
        '--emit=metadata',
        '--crate-name',
        'forwarding',
        '--out-dir',
        directory,
        '-',
      ],
      { input, encoding: 'utf8', timeout: 30000 }
    );
    if (result.error) {
      throw result.error;
    }
    return result;
  }
  const control = compile('facade::stack_push(&mut items,7);');
  assert.equal(control.status, 0, control.stderr);
  const mixed = compile('facade::queue_enqueue(&mut items,7);');
  assert.equal(mixed.status, 1);
  assert.match(mixed.stderr, /E0308/u);
  assert.match(mixed.stderr, /VecDeque/u);
  assert.match(mixed.stderr, /Vec<i64>/u);
  console.log(
    'Rust wildcard adds ThreadHandle. Matching stack use compiles, but enqueue into a stack fails with E0308 (VecDeque versus Vec).'
  );
} finally {
  rmSync(directory, { recursive: true, force: true });
}
