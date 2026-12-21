const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");
// Immutable unary integer closures.
const ut_fn = struct {
    plain: ?*const fn (i64) i64 = null,
    eval: ?*const fn (ut_fn, i64) i64 = null,
    slots: ?*const ut_fn_node = null,
    value: i64 = 0,
};
const ut_fn_node = struct { item: ut_fn, next: ?*const ut_fn_node };
const ut_fn_nil: ?*const ut_fn_node = null;

fn ut_fn_cons(item: ut_fn, next: ?*const ut_fn_node) *const ut_fn_node {
    return &common_library.copyNumbers(ut_fn_node, &.{.{ .item = item, .next = next }})[0];
}

fn ut_fn_named(entry: *const fn (i64) i64) ut_fn {
    return .{ .plain = entry };
}

fn ut_fn_bind(entry: *const fn (ut_fn, i64) i64, slots: ?*const ut_fn_node) ut_fn {
    return .{ .eval = entry, .slots = slots };
}

fn ut_fn_box(value: i64) ut_fn {
    return .{ .value = value };
}

fn ut_fn_at(env: ut_fn, index: i64) ut_fn {
    var slot = env.slots;
    var i: i64 = 0;
    while (i < index) : (i += 1) slot = slot.?.next;
    return slot.?.item;
}

fn ut_fn_value(env: ut_fn, index: i64) i64 {
    return ut_fn_at(env, index).value;
}

fn ut_fn_apply(env: ut_fn, x: i64) i64 {
    if (env.plain) |entry| return entry(x);
    return env.eval.?(env, x);
}


fn ut_fn_eval0(ut_fn_env: ut_fn, value: i64) i64 {
    _ = ut_fn_env;
    return value * 3;
}

fn applyToEach(callback: ut_fn) void {
    const values: [3]i64 = .{ 1, 2, 3 };
    var index: i64 = 0;
    while (index < @as(i64, @intCast(values.len))) : (index += 1) {
        const value: i64 = values[@intCast(index)];
        out.print("{d}\n", .{ut_fn_apply(callback, value)}) catch {};
    }
}

pub fn main(init: std.process.Init) void {
    defer common_library.releaseInput();
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    applyToEach(ut_fn_bind(&ut_fn_eval0, ut_fn_nil));
}
