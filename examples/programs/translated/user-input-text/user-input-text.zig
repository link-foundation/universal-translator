// Read and print one line supplied on standard input.

const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

pub fn main(init: std.process.Init) void {
    defer common_library.releaseInput();
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const line: []const u8 = common_library.readLine();
    out.print("{s}\n", .{line}) catch {};
}
