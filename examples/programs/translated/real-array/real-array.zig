const std = @import("std");

var out: *std.Io.Writer = undefined;

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    // Real array values retain their fractional part when stored and read.
    var measurements: [2]f64 = .{ 1.0, 2.5 };
    measurements[0] = measurements[0] + 2.75;
    measurements[1] = measurements[1] - 43.0;
    out.print("{d}\n", .{@as(i64, @intCast(measurements.len))}) catch {};
    out.print("{d}\n", .{measurements[0]}) catch {};
    out.print("{d}\n", .{measurements[1]}) catch {};
}
