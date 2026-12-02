const std = @import("std");

var out: *std.Io.Writer = undefined;

// Runtime storage for constructed text.
var utText_arena = std.heap.ArenaAllocator.init(std.heap.page_allocator);

fn utText(comptime format: []const u8, values: anytype) []const u8 {
    var writer = std.Io.Writer.Allocating.init(utText_arena.allocator());
    writer.writer.print(format, values) catch @panic("could not allocate text");
    const buffer: std.ArrayList(u8) = writer.toArrayList();
    return buffer.items;
}

// Repeat a text a given number of times
fn repeat(text: []const u8, count: i64) []const u8 {
    var result: []const u8 = "";
    var index: i64 = 0;
    while (index < count) : (index += 1) {
        result = utText("{s}{s}", .{result, text});
    }
    return result;
}

pub fn main(init: std.process.Init) void {
    defer utText_arena.deinit();
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    out.print("{s}\n", .{repeat("ha", 5)}) catch {};
    out.print("{s}\n", .{repeat("*", 3)}) catch {};
}
