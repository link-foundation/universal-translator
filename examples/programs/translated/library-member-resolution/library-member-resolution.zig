const std = @import("std");

var out: *std.Io.Writer = undefined;

// Universal Translator UTF-16 operation: ut_utf16_length
fn ut_utf16_length(text: []const u8) i64 {
    var it = (std.unicode.Utf8View.init(text) catch unreachable).iterator();
    var count: i64 = 0;
    while (it.nextCodepoint()) |scalar| {
        count += if (scalar > 0xffff) @as(i64, 2) else 1;
    }
    return count;
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    // Find an absolute value and count the elements of an array and a string.
    const signed_value: i64 = -4;
    const items: [3]i64 = .{ 1, 2, 3 };
    const text: []const u8 = "a😀";
    out.print("{d}\n", .{@as(i64, @intCast(@abs(signed_value)))}) catch {};
    out.print("{d}\n", .{@as(i64, @intCast(items.len))}) catch {};
    out.print("{d}\n", .{ut_utf16_length(text)}) catch {};
}
