const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

fn count() i64 {
    return 6 * 7;
}

fn double() i64 {
    return 2 * 11;
}

fn startCount() common_library.UtThreadHandle {
    return common_library.threadStart(count);
}

fn collect(worker: common_library.UtThreadHandle) i64 {
    return common_library.threadJoin(worker);
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const first: common_library.UtThreadHandle = startCount();
    const second: common_library.UtThreadHandle = common_library.threadStart(double);
    out.print("{d}\n", .{collect(first)}) catch {};
    out.print("{d}\n", .{common_library.threadJoin(second)}) catch {};
}
