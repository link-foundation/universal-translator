import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';

const fixture = { input: '' };
assert.equal(observeProgram('// Empty script.\n', 'gml', fixture).stdout, '');
assert.equal(
  observeProgram('show_debug_message("café 🌍");\n', 'gml', fixture).stdout,
  'café 🌍\n'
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
console.log('OpenGML executes piped scripts and reports runtime errors');
