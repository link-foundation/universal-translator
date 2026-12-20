// Count non-overlapping occurrences of a substring

const std = @import("std");

var out: *std.Io.Writer = undefined;

// Universal Translator Unicode scalar operation: ut_scalar_length
fn ut_scalar_length(text: []const u8) i64 {
    return @intCast(std.unicode.utf8CountCodepoints(text) catch unreachable);
}

// Universal Translator Unicode scalar operation: ut_scalar_slice
fn ut_scalar_slice(text: []const u8, first: i64, last: i64) []const u8 {
    var position: i64 = 0;
    var start: usize = text.len;
    for (text, 0..) |octet, i| {
        if ((octet & 192) == 128) continue;
        if (position >= last) return text[@min(start, i)..i];
        if (position >= first and start == text.len) start = i;
        position += 1;
    }
    return text[start..];
}

// Universal Translator Unicode scalar operation: ut_scalar_compare
fn ut_scalar_compare(lhs: []const u8, rhs: []const u8) i64 {
    return switch (std.mem.order(u8, lhs, rhs)) {
        .lt => -1,
        .eq => 0,
        .gt => 1,
    };
}

fn occurrences(haystack: []const u8, needle: []const u8) i64 {
    const width: i64 = ut_scalar_length(needle);
    if (width == 0) {
        return 0;
    }
    var count: i64 = 0;
    var index: i64 = 0;
    const size: i64 = ut_scalar_length(haystack);
    while (index + width <= size) {
        if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) {
            count += 1;
            index += width;
        } else {
            index += 1;
        }
    }
    return count;
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    out.print("{d}\n", .{occurrences("😀a😀a😀", "😀a")}) catch {};
    out.print("{d}\n", .{occurrences("aaaaa", "aa")}) catch {};
    out.print("{d}\n", .{occurrences("😀", "")}) catch {};
}
