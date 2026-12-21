const std = @import("std");

var out: *std.Io.Writer = undefined;

fn showHalves(start: i64) void {
    var remaining = start;
    while (remaining >= 1) {
        out.print("{d}\n", .{remaining}) catch {};
        remaining = @divTrunc(remaining, 2);
    }
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};
    showHalves(1024);
}
