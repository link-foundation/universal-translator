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
    return value + ut_fn_value(ut_fn_env, 0) * ut_fn_value(ut_fn_env, 1);
}

fn makeAdder(offset: i64) ut_fn {
    const scale: i64 = 2;
    const add: ut_fn = ut_fn_bind(&ut_fn_eval0, ut_fn_cons(ut_fn_box(offset), ut_fn_cons(ut_fn_box(scale), ut_fn_nil)));
    return add;
}

pub fn main(init: std.process.Init) void {
    defer common_library.releaseInput();
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const add_six: ut_fn = makeAdder(3);
    const add_ten: ut_fn = makeAdder(5);
    out.print("{d}\n", .{ut_fn_apply(add_six, 10)}) catch {};
    out.print("{d}\n", .{ut_fn_apply(add_ten, 10)}) catch {};
    out.print("{d}\n", .{ut_fn_apply(add_six, 20)}) catch {};
}
