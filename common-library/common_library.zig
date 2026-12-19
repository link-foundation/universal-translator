// Input and output operations of the common library for Zig.

const std = @import("std");

// Each operation writes straight to standard output, so the output of the
// library and of the program never wait in separate buffers.
fn write(bytes: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    std.Io.File.stdout().writeStreamingAll(io, bytes) catch {};
}

pub fn printLine(text: []const u8) void {
    write(text);
    write("\n");
}

pub fn writeText(text: []const u8) void {
    write(text);
}

pub fn writeInteger(integer: i64) void {
    var buffer: [24]u8 = undefined;
    write(std.fmt.bufPrint(&buffer, "{d}", .{integer}) catch unreachable);
}

pub fn endLine() void {
    write("\n");
}

// A later read must not invalidate earlier lines or mutable slices.
var input = std.heap.ArenaAllocator.init(std.heap.page_allocator);
var unread: []const u8 = "";
var buffer_in: [4096]u8 = undefined;

pub fn releaseInput() void {
    input.deinit();
    input = std.heap.ArenaAllocator.init(std.heap.page_allocator);
}

pub fn readLine() []const u8 {
    var line: std.ArrayList(u8) = .empty;
    const io = std.Io.Threaded.global_single_threaded.io();
    while (true) {
        if (unread.len == 0) {
            const count = std.Io.File.stdin().readStreaming(io, &.{&buffer_in}) catch |err| switch (err) {
                error.EndOfStream => return line.items,
                else => @panic("cannot read stdin"),
            };
            unread = buffer_in[0..count];
        }
        const end = std.mem.indexOfScalar(u8, unread, '\n') orelse unread.len;
        line.appendSlice(input.allocator(), unread[0..end]) catch @panic("out of memory");
        if (end < unread.len) {
            unread = unread[end + 1 ..];
            if (std.mem.endsWith(u8, line.items, "\r")) _ = line.pop();
            return line.items;
        }
        unread = "";
    }
}

pub fn readFileBytes(path: []const u8) []i64 {
    const io = std.Io.Threaded.global_single_threaded.io();
    const data = std.Io.Dir.cwd().readFileAlloc(io, path, std.heap.page_allocator, .unlimited) catch @panic("cannot read file");
    defer std.heap.page_allocator.free(data);
    const bytes = input.allocator().alloc(i64, data.len) catch @panic("out of memory");
    for (data, bytes) |byte, *item| item.* = byte;
    return bytes;
}

pub fn writeFileBytes(path: []const u8, bytes: []const i64) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    const data = std.heap.page_allocator.alloc(u8, bytes.len) catch @panic("out of memory");
    defer std.heap.page_allocator.free(data);
    for (bytes, data) |item, *byte| {
        if (item < 0 or item > 255) @panic("invalid file byte");
        byte.* = @intCast(item);
    }
    std.Io.Dir.cwd().writeFile(io, .{ .sub_path = path, .data = data }) catch @panic("cannot write file");
}
