const std = @import("std");

var out: *std.Io.Writer = undefined;

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    var root: i64 = 1;
    while (root <= 10) {
        out.print("{d}\n", .{root * root}) catch {};
        root += 1;
    }
}
