import assert from 'node:assert/strict';
import { observeProgram } from '../../examples/programs/verify-native.mjs';
import { javascriptEngine, rustEngine } from '../../scripts/check-rosetta.mjs';

const source = String.raw`const std = @import("std");
var out: *std.Io.Writer = undefined;
pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    var passes: i64 = 0;
    var index: i64 = 1;
    while (passes < 4 and index < 7) : (index += 2) {
        passes += 1;
        for (0..3) |inner| {
            if (inner == 0) {
                continue;
            } else if (inner == 2) {
                break;
            }
            out.print("{d}\n", .{inner}) catch {};
        }
        if (index < 5) {
            if (index == 3) {
                continue;
            }
        } else {
            break;
        }
        out.print("{d}\n", .{index}) catch {};
    }
    out.print("{d}\n", .{index}) catch {};
    out.print("{d}\n", .{passes}) catch {};
}
`;

const expected = '1\n1\n1\n1\n5\n3\n';
assert.equal(observeProgram(source, 'zig', {}).stdout, expected);
const [, , rust] = process.argv;
const engines = [javascriptEngine(), ...(rust ? [rustEngine(rust)] : [])];
let failures = 0;
for (const engine of engines) {
  try {
    const translated = engine.translate(source, 'zig', 'javascript');
    assert.equal(observeProgram(translated, 'javascript', {}).stdout, expected);
    engine.assertMeaning(source, translated, 'zig', 'javascript');
    const restored = engine.translate(translated, 'javascript', 'zig');
    assert.equal(observeProgram(restored, 'zig', {}).stdout, expected);
    engine.assertMeaning(translated, restored, 'javascript', 'zig');
    console.log(`PASS ${engine.name} Zig while updates and loop transfers`);
  } catch (error) {
    console.error(`FAIL ${engine.name} Zig loop transfers: ${error.message}`);
    failures += 1;
  }
}
process.exitCode = failures ? 1 : 0;
