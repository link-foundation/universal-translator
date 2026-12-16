// Check if a text reads the same in both directions

const std = @import("std");

var out: *std.Io.Writer = undefined;

// Universal Translator Unicode scalar operation: ut_scalar_length
fn ut_scalar_length(text: []const u8) i64 {
    return @intCast(std.unicode.utf8CountCodepoints(text) catch unreachable);
}

// Universal Translator Unicode scalar operation: ut_scalar_at
fn ut_scalar_at(text: []const u8, index: i64) []const u8 {
    const view = std.unicode.Utf8View.init(text) catch unreachable;
    var it = view.iterator();
    var position: i64 = 0;
    while (it.nextCodepointSlice()) |scalar| : (position += 1) {
        if (index == position) return scalar;
    }
    return "";
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
fn ut_scalar_compare(left: []const u8, right: []const u8) i64 {
    return switch (std.mem.order(u8, left, right)) {
        .lt => -1,
        .eq => 0,
        .gt => 1,
    };
}

fn palindrome(input: []const u8) []const u8 {
    const size: i64 = ut_scalar_length(input);
    var index: i64 = 0;
    while (index < size) : (index += 1) {
        const first: []const u8 = ut_scalar_at(input, index);
        const last: []const u8 = ut_scalar_at(input, size - index - 1);
        if (ut_scalar_compare(first, last) != 0) {
            return "no";
        }
    }
    return "yes";
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    out.print("{s}\n", .{palindrome("😀a😀")}) catch {};
    out.print("{s}\n", .{palindrome("😀ab")}) catch {};
    out.print("{s}\n", .{palindrome("")}) catch {};
}
