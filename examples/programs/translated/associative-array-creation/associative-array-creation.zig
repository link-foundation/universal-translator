const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const colors: i64 = common_library.mapCreate();
    common_library.mapSet(colors, "blue", 2);
    common_library.mapSet(colors, "red", 1);
    common_library.mapSet(colors, "blue", 3);
    out.print("{d}\n", .{common_library.mapSize(colors)}) catch {};
    out.print("{d}\n", .{common_library.mapGet(colors, "blue")}) catch {};
}
