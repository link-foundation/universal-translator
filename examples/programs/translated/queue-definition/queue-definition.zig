const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const queue: i64 = common_library.queueCreate();
    common_library.queueEnqueue(queue, 1);
    common_library.queueEnqueue(queue, 2);
    out.print("{d}\n", .{common_library.queuePeek(queue)}) catch {};
    out.print("{d}\n", .{common_library.queueDequeue(queue)}) catch {};
    out.print("{d}\n", .{common_library.queueDequeue(queue)}) catch {};
    out.print("{d}\n", .{common_library.queueSize(queue)}) catch {};
}
