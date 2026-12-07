const std = @import("std");

var out: *std.Io.Writer = undefined;

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    var term: i64 = -4;
    while (term <= 7) {
        out.print("{d}\n", .{term}) catch {};
        term += 3;
    }

    term = 0;
    while (term <= 10) {
        out.print("{d}\n", .{term}) catch {};
        term += 5;
    }
}
