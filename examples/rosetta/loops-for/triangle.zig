const std = @import("std");

var out: *std.Io.Writer = undefined;

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    for (1..6) |length| {
        for (0..length) |_| {
            out.print("*", .{}) catch {};
        }
        out.print("\n", .{}) catch {};
    }
}
