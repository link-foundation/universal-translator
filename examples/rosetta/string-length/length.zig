const std = @import("std");

var out: *std.Io.Writer = undefined;

fn report(sample: []const u8) void {
    const scalars = std.unicode.utf8CountCodepoints(sample) catch unreachable;
    out.print("{d}\n{d}\n", .{ scalars, sample.len }) catch {};
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};
    report("møøse");
    report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢");
    report("J̲o̲s̲é̲");
    report("");
}
