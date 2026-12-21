// Extract a range by scalar position

const std = @import("std");

var out: *std.Io.Writer = undefined;

// Universal Translator Unicode scalar operation: ut_scalar_slice
fn ut_scalar_slice(text: []const u8, first: i64, last: i64) []const u8 {
    var position: i64 = 0;
    var start: usize = text.len;
    for (text, 0..) |octet, i| {
        if ((octet & 192) == 128) continue;
        if (position >= last) return text[@min(start, i)..i];
        if (position >= first and start == text.len) start = i;
        position += 1;
    }
    return text[start..];
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const input: []const u8 = "a😀éz";
    out.print("{s}\n", .{ut_scalar_slice(input, 1, 4)}) catch {};
    out.print("{s}\n", .{ut_scalar_slice(input, -2, 2)}) catch {};
    out.print("{s}\n", .{ut_scalar_slice(input, 4, 2)}) catch {};
}
