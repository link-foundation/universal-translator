// Reverse the scalar values in a text

const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

// Runtime storage for constructed text.
var utText_arena = std.heap.ArenaAllocator.init(std.heap.page_allocator);

fn utText(comptime format: []const u8, values: anytype) []const u8 {
    var writer = std.Io.Writer.Allocating.init(utText_arena.allocator());
    writer.writer.print(format, values) catch @panic("could not allocate text");
    const buffer: std.ArrayList(u8) = writer.toArrayList();
    return buffer.items;
}

// Universal Translator Unicode scalar operation: ut_scalar_characters
fn ut_scalar_characters(text: []const u8) []const []const u8 {
    return common_library.scalarCharacters(text);
}

pub fn main(init: std.process.Init) void {
    defer common_library.releaseInput();
    defer utText_arena.deinit();
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const input: []const u8 = "a😀é";
    var reversed: []const u8 = "";
    const characters: []const []const u8 = ut_scalar_characters(input);
    var index: i64 = 0;
    while (index < @as(i64, @intCast(characters.len))) : (index += 1) {
        const scalar: []const u8 = characters[@intCast(index)];
        reversed = utText("{s}{s}", .{scalar, reversed});
    }
    out.print("{s}\n", .{reversed}) catch {};
}
