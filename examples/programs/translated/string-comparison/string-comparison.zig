// Compare texts in Unicode scalar order

const std = @import("std");

var out: *std.Io.Writer = undefined;

// Universal Translator Unicode scalar operation: ut_scalar_compare
fn ut_scalar_compare(left: []const u8, right: []const u8) i64 {
    return switch (std.mem.order(u8, left, right)) {
        .lt => -1,
        .eq => 0,
        .gt => 1,
    };
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    out.print("{d}\n", .{ut_scalar_compare("😀", "")}) catch {};
    out.print("{d}\n", .{ut_scalar_compare("cat", "catalog")}) catch {};
    out.print("{d}\n", .{ut_scalar_compare("café", "café")}) catch {};
    out.print("{d}\n", .{ut_scalar_compare("é", "é")}) catch {};
}
