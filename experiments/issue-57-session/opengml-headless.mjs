import assert from 'node:assert/strict';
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
