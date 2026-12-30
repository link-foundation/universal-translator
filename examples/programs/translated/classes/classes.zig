const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

fn ut_obj_new436f756e746572(value: i64) i64 {
    const ut_obj_self: i64 = common_library.mapCreate();
    common_library.mapSet(ut_obj_self, "tag", 0);
    common_library.mapSet(ut_obj_self, ".value", value);
    return ut_obj_self;
}

fn ut_obj_body0v696e637265617365(ut_obj_self: i64, amount: i64) i64 {
    common_library.mapSet(ut_obj_self, ".value", (common_library.mapGet(ut_obj_self, ".value") + amount));
    return 0;
}

fn ut_obj_body0r72656164(ut_obj_self: i64) i64 {
    return common_library.mapGet(ut_obj_self, ".value");
}

fn ut_obj_call696e637265617365(ut_obj_self: i64, ut_obj_arg1: i64) i64 {
    if (common_library.mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
    }
    return common_library.mapGet(ut_obj_self, "missing method");
}

fn ut_obj_call72656164(ut_obj_self: i64) i64 {
    if (common_library.mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r72656164(ut_obj_self);
    }
    return common_library.mapGet(ut_obj_self, "missing method");
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const first: i64 = ut_obj_new436f756e746572(3);
    const second: i64 = ut_obj_new436f756e746572(7);
    _ = ut_obj_call696e637265617365(first, 2);
    out.print("{d}\n", .{ut_obj_call72656164(first)}) catch {};
    out.print("{d}\n", .{ut_obj_call72656164(second)}) catch {};
}
