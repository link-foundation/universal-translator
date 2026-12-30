const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const colors: i64 = common_library.mapCreate();
    common_library.mapSet(colors, "red", 3);
    common_library.mapSet(colors, "blue", 2);
    common_library.mapSet(colors, "amber", 1);
    const keys: []const []const u8 = common_library.mapKeys(colors);
    var index: i64 = 0;
    while (index < @as(i64, @intCast(keys.len))) : (index += 1) {
        const key: []const u8 = keys[@intCast(index)];
        out.print("{s} {d}\n", .{ key, common_library.mapGet(colors, key) }) catch {};
    }
}
