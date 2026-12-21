// Print each line of a UTF-8 file.

const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

pub fn main(init: std.process.Init) void {
    defer common_library.releaseInput();
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const lines: []const []const u8 = common_library.readFileLines("input.txt");
    var index: i64 = 0;
    while (index < @as(i64, @intCast(lines.len))) : (index += 1) {
        const line: []const u8 = lines[@intCast(index)];
        out.print("{s}\n", .{line}) catch {};
    }
}
