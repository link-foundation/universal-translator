// Count the scalar values in a text

const std = @import("std");

var out: *std.Io.Writer = undefined;

// Universal Translator Unicode scalar operation: ut_scalar_length
fn ut_scalar_length(text: []const u8) i64 {
    return @intCast(std.unicode.utf8CountCodepoints(text) catch unreachable);
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const input: []const u8 = "a😀é";
    out.print("{d}\n", .{ut_scalar_length(input)}) catch {};
    out.print("{d}\n", .{ut_scalar_length("")}) catch {};
}
