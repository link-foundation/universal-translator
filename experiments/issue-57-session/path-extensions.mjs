// Compare the native path routines separately from the page 10608 grammar.
import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const paths = ['.desktop', 'file.txt_backup', 'file.', 'file.3DS'];
const args = paths.map((path) => JSON.stringify(path)).join(', ');
const common = ['', '.txt_backup', '.', '.3DS'];
for (const [language, code, expected] of [
  [
    'javascript',
    `import { extname } from 'node:path';
for (const path of [${args}]) console.log(extname(path));`,
    common,
  ],
  [
    'python',
    `from os.path import splitext
for path in [${args}]:
    print(splitext(path)[1])`,
    common,
  ],
  [
    'go',
    `package main
import ("fmt"; "path/filepath")
func main() {
    for _, path := range []string{${args}} {
        fmt.Println(filepath.Ext(path))
    }
}`,
    ['.desktop', ...common.slice(1)],
  ],
  [
    'rust',
    `use std::path::Path;
fn main() {
    for path in [${args}] {
        println!("{}", Path::new(path).extension().unwrap_or_default().to_string_lossy());
    }
}`,
    ['', 'txt_backup', '', '3DS'],
  ],
]) {
  const { stdout } = observeProgram(`${code}\n`, language, { written: [] });
  assert.equal(stdout, `${expected.join('\n')}\n`);
  console.log(language, JSON.stringify(expected));
}
