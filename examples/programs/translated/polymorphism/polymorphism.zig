const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

fn ut_obj_new537175617265(side: i64) i64 {
    const ut_obj_self: i64 = common_library.mapCreate();
    common_library.mapSet(ut_obj_self, "tag", 0);
    common_library.mapSet(ut_obj_self, ".side", side);
    return ut_obj_self;
}

fn ut_obj_body0r61726561(ut_obj_self: i64) i64 {
    return common_library.mapGet(ut_obj_self, ".side") * common_library.mapGet(ut_obj_self, ".side");
}

fn ut_obj_new52656374616e676c65(width: i64, height: i64) i64 {
    const ut_obj_self: i64 = common_library.mapCreate();
    common_library.mapSet(ut_obj_self, "tag", 1);
    common_library.mapSet(ut_obj_self, ".width", width);
    common_library.mapSet(ut_obj_self, ".height", height);
    return ut_obj_self;
}

fn ut_obj_body1r61726561(ut_obj_self: i64) i64 {
    return common_library.mapGet(ut_obj_self, ".width") * common_library.mapGet(ut_obj_self, ".height");
}

fn ut_obj_call61726561(ut_obj_self: i64) i64 {
    if (common_library.mapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r61726561(ut_obj_self);
    }
    if (common_library.mapGet(ut_obj_self, "tag") == 1) {
        return ut_obj_body1r61726561(ut_obj_self);
    }
    return common_library.mapGet(ut_obj_self, "missing method");
}

fn showArea(shape: i64) void {
    out.print("{d}\n", .{ut_obj_call61726561(shape)}) catch {};
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    showArea(ut_obj_new537175617265(4));
    showArea(ut_obj_new52656374616e676c65(4, 5));
}
