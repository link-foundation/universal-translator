// I/O operations of the common library for Zig.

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

// The translated program can retain several lines or file snapshots at
// once. Keep their slices valid through main, including across nested calls.
var inputs = std.heap.ArenaAllocator.init(std.heap.page_allocator);

pub fn releaseInput() void {
    _ = inputs.reset(.free_all);
}

pub fn readLine() []const u8 {
    const io = std.Io.Threaded.global_single_threaded.io();
    const allocator = inputs.allocator();
    var line: std.ArrayList(u8) = .empty;
    var octet: [1]u8 = undefined;
    while (true) {
        const n = std.Io.File.stdin().readStreaming(io, &.{&octet}) catch |err| switch (err) {
            error.EndOfStream => break,
            else => @panic("cannot read standard input"),
        };
        if (n == 0) continue;
        if (octet[0] == '\n') {
            if (std.mem.endsWith(u8, line.items, "\r")) _ = line.pop();
            break;
        }
        line.append(allocator, octet[0]) catch @panic("line allocation failed");
    }
    return line.items;
}

pub fn readFileBytes(path: []const u8) []i64 {
    const io = std.Io.Threaded.global_single_threaded.io();
    const allocator = std.heap.page_allocator;
    const bytes = std.Io.Dir.cwd().readFileAlloc(io, path, allocator, .unlimited) catch @panic("cannot read file");
    defer allocator.free(bytes);
    const values = inputs.allocator().alloc(i64, bytes.len) catch @panic("file allocation failed");
    for (bytes, 0..) |byte, i| values[i] = byte;
    return values;
}

pub fn writeFileBytes(path: []const u8, values: []const i64) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    const allocator = std.heap.page_allocator;
    const bytes = allocator.alloc(u8, values.len) catch @panic("file allocation failed");
    defer allocator.free(bytes);
    for (values, 0..) |value, i| {
        if (value < 0 or value > 255) @panic("invalid byte");
        bytes[i] = @intCast(value);
    }
    std.Io.Dir.cwd().writeFile(io, .{ .sub_path = path, .data = bytes }) catch @panic("cannot write file");
}
