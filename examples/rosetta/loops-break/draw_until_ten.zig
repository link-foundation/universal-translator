const std = @import("std");

var out: *std.Io.Writer = undefined;

// Universal Translator bounded random operation: ut_random_below2
fn ut_random_below2(limit: i64) i64 {
    if (limit < 1 or limit > 2147483647) @panic("invalid bounded random draw");
    const root = @import("root");
    if (@This() != root and @hasDecl(root, "utReplayRandomBelow")) {
        return root.utReplayRandomBelow(limit);
    }
    const source = std.Random.IoSource{ .io = std.Io.Threaded.global_single_threaded.io() };
    return source.interface().intRangeLessThan(i64, 0, limit);
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    while (true) {
        const chosen: i64 = ut_random_below2(20);
        out.print("{d}\n", .{chosen}) catch {};
        if (chosen == 10) {
            break;
        }
        const other: i64 = ut_random_below2(20);
        out.print("{d}\n", .{other}) catch {};
    }
}
