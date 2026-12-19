import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

import { observeProgram } from '../../examples/programs/verify-native.mjs';
import {
  assertBehavior,
  javascriptEngine,
  rustEngine,
} from '../../scripts/check-rosetta.mjs';

const bytes = (...parts) =>
  Buffer.concat(
    parts.map((part) => (Buffer.isBuffer(part) ? part : Buffer.from([part])))
  );
const u2 = (value) => bytes(value >> 8, value & 0xff);
const u4 = (value) => bytes(u2(value >>> 16), u2(value & 0xffff));
const utf8 = (text) => bytes(1, u2(Buffer.byteLength(text)), Buffer.from(text));
const constant = (tag, ...indices) => bytes(tag, ...indices.map(u2));
const attribute = (name, body) => bytes(u2(name), u4(body.length), body);

function stackMapFixture() {
  const pool = [
    utf8('Main'),
    constant(7, 1),
    utf8('java/lang/Object'),
    constant(7, 3),
    utf8('main'),
    utf8('([Ljava/lang/String;)V'),
    utf8('Code'),
    utf8('StackMapTable'),
    utf8('java/lang/System'),
    constant(7, 9),
    utf8('out'),
    utf8('Ljava/io/PrintStream;'),
    constant(12, 11, 12),
    constant(9, 10, 13),
    utf8('java/io/PrintStream'),
    constant(7, 15),
    utf8('println'),
    utf8('(I)V'),
    constant(12, 17, 18),
    constant(10, 16, 19),
    utf8('[Ljava/lang/String;'),
    constant(7, 21),
  ];
  const instructions = bytes(
    0x05,
    0x3c,
    0x0a,
    0x41,
    0xb2,
    u2(14),
    0x1b,
    0xb6,
    u2(20),
    0xb1
  );
  const frames = bytes(
    u2(7),
    0, // At iconst_2, the initial locals and an empty operand stack.
    64,
    1, // At istore_1, same locals and one int on the stack.
    252,
    u2(0),
    1, // At lconst_1, append the int local.
    247,
    u2(0),
    4, // At lstore_2, one two-slot long on the stack.
    252,
    u2(0),
    4, // At getstatic, append the long local.
    255,
    u2(2),
    u2(3),
    7,
    u2(22),
    1,
    4,
    u2(1),
    7,
    u2(16), // At iload_1.
    250,
    u2(3) // At return, drop the trailing long local from the frame.
  );
  const code = bytes(
    u2(2),
    u2(4),
    u4(instructions.length),
    instructions,
    u2(0),
    u2(1),
    attribute(8, frames)
  );
  return bytes(
    u4(0xcafebabe),
    u2(0),
    u2(52),
    u2(pool.length + 1),
    ...pool,
    u2(0x21),
    u2(2),
    u2(4),
    u2(0),
    u2(0),
    u2(1),
    u2(9),
    u2(5),
    u2(6),
    u2(1),
    attribute(7, code),
    u2(0)
  );
}

const file = new URL(
  '../../examples/programs/binary/StackFrames.class',
  import.meta.url
);
const fixture = stackMapFixture();
const [argument] = process.argv.slice(2);
if (argument === '--write-fixture') {
  writeFileSync(file, fixture);
} else {
  assert.deepEqual(readFileSync(file), fixture);
  const runs = [{ stdout: '2\n' }];
  assertBehavior(observeProgram, fixture, 'jvm-class', runs);
  console.log('The JVM verifies all seven stack map frames and prints 2.');
  if (argument !== '--native-only') {
    const engines = [
      javascriptEngine(),
      ...(argument ? [rustEngine(argument)] : []),
    ];
    for (const engine of engines) {
      const source = engine.binary(fixture, 'jvm-class');
      engine.assertMeaning(fixture, source, 'jvm-class');
      assertBehavior(observeProgram, source, 'javascript', runs);
      console.log(
        `${engine.name} verifies JVM stack map frames and ontology read-back`
      );
    }
  }
}
