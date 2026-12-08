const std = @import("std");

var out: *std.Io.Writer = undefined;

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    for (1..11) |index| {
        out.print("{d}", .{index}) catch {};
        if (@rem(index, 5) == 0) {
            out.print("\n", .{}) catch {};
            continue;
        }
        out.print(", ", .{}) catch {};
    }
}
