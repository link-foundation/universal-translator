import assert from 'node:assert/strict';
import { createTranslator } from '../../js/src/index.js';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const fixture = { input: '' };
assert.equal(observeProgram('// Empty script.\n', 'gml', fixture).stdout, '');
assert.equal(
  observeProgram('show_debug_message("café 🌍");\n', 'gml', fixture).stdout,
  'café 🌍\n'
);
const declaration = `function report(sample) {
    show_debug_message(sample);
}
report("test");
`;
assert.equal(observeProgram(declaration, 'gml', fixture).stdout, 'test\n');
const expression = `var report = function(sample) {
    show_debug_message(sample);
};
report("test");
`;
assert.equal(observeProgram(expression, 'gml', fixture).stdout, 'test\n');
const ordering = `function check_names() {
    if ("a" < "é" && "é" <= "é" && "é" > "a" && "z" >= "a") return;
    show_error("unexpected order", true);
}
check_names();
show_debug_message("ordered");`;
assert.equal(observeProgram(ordering, 'gml', fixture).stdout, 'ordered\n');
assert.throws(
  () => observeProgram('show_error("missing key", true);', 'gml', fixture),
  /fatal error[\s\S]*missing key/u
);
assert.throws(
  () =>
    observeProgram(
      'show_debug_message("before");\nshow_debug_message(undefined_variable);\n',
      'gml',
      fixture
    ),
  /fatal error[\s\S]*undefined_variable/u
);
console.log(
  'OpenGML executes piped scripts and named functions and reports runtime errors'
);
const input = `var stream = file_text_open_read("/dev/stdin");
show_debug_message(file_text_readln(stream));
show_debug_message(file_text_readln(stream));
file_text_close(stream);
`;
assert.equal(
  observeProgram(input, 'gml', { input: 'first\n😀\0last' }).stdout,
  'first\n😀\0last\n'
);
const mixed = createTranslator().translate(
  `import { readCharacter, readLine } from './common-library.mjs';
console.log(readCharacter());
console.log(readLine());
console.log(readCharacter());
console.log(readCharacter());
console.log(readCharacter());
console.log(readLine());
console.log(readCharacter());`,
  'javascript',
  'gml'
);
assert.equal(
  observeProgram(mixed, 'gml', { input: '😀hé\0\r\n\r\n\0終\r' }).stdout,
  '😀\nhé\0\n\r\n\n\n\0\n終\r\n\n'
);
// Exercise sorted names and byte counts on files created by the observer.
const paths = createTranslator().translate(
  `import { appendFile, fileSize, listDirectory, renamePath, tryTruncateFile } from './common-library.mjs';
appendFile("dir/b", "é");
renamePath("dir/b", "dir/a");
const paths = listDirectory("dir");
console.log(paths[0]);
console.log(paths[1]);
console.log(fileSize("dir/a"));
if (tryTruncateFile("dir/a", 1)) {
  console.log(fileSize("dir/a"));
}`,
  'javascript',
  'gml'
);
assert.equal(
  observeProgram(paths, 'gml', {
    input: '',
    files: { 'dir/b': 'x', 'dir/é': 'y' },
  }).stdout,
  'a\né\n3\n1\n'
);

// Seeking to offset zero in an empty growable buffer can allocate 64 bytes.
const loaded = `var data = buffer_load("input.txt");
show_debug_message(buffer_get_size(data));
buffer_delete(data);
`;
for (const size of [0, 1, 64]) {
  const files = { 'input.txt': Buffer.alloc(size) };
  assert.equal(
    observeProgram(loaded, 'gml', { ...fixture, files }).stdout,
    `${size}\n`
  );
}
