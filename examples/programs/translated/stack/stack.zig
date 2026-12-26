const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const stack: i64 = common_library.stackCreate();
    common_library.stackPush(stack, 1);
    common_library.stackPush(stack, 2);
    out.print("{d}\n", .{common_library.stackPeek(stack)}) catch {};
    out.print("{d}\n", .{common_library.stackPop(stack)}) catch {};
    out.print("{d}\n", .{common_library.stackPop(stack)}) catch {};
    out.print("{d}\n", .{common_library.stackSize(stack)}) catch {};
}
