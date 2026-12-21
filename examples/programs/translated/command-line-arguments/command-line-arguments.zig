// Print each command-line argument in order.

const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

pub fn main(utNativeArgs: std.process.Init) void {
    common_library.setProcessArguments(utNativeArgs);
    defer common_library.releaseInput();
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(utNativeArgs.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const arguments_list: []const []const u8 = common_library.processArguments(false);
    var index: i64 = 0;
    while (index < @as(i64, @intCast(arguments_list.len))) : (index += 1) {
        const argument: []const u8 = arguments_list[@intCast(index)];
        out.print("{s}\n", .{argument}) catch {};
    }
}
