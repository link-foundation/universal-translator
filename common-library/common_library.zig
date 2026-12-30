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

var arguments: []const []const u8 = &.{};

pub fn setProcessArguments(init: std.process.Init) void {
    const arena = input.allocator();
    const raw = init.minimal.args.toSlice(arena) catch @panic("cannot read arguments");
    const values = arena.alloc([]const u8, raw.len) catch @panic("cannot allocate arguments");
    for (raw, values) |value, *arg| arg.* = value;
    arguments = values;
}

pub fn processArguments(include_program: bool) []const []const u8 {
    return if (include_program or arguments.len == 0) arguments else arguments[1..];
}

// Numeric slices returned from a function may outlive its stack frame.
// Use the same program lifetime as the input buffers, including in recursion.
pub fn makeNumbers(comptime T: type, count: usize, fill: T) []T {
    const values = input.allocator().alloc(T, count) catch @panic("cannot allocate array");
    @memset(values, fill);
    return values;
}

pub fn copyNumbers(comptime T: type, values: []const T) []T {
    return input.allocator().dupe(T, values) catch @panic("cannot copy array");
}

// A returned slice carries its length but does not expose spare capacity.
// Keep the full arena allocation by backing address for owned slices. The
// translator rejects growth through aliases and during traversal.
fn Spare(comptime T: type) type {
    return struct {
        var buffers: std.AutoHashMapUnmanaged(usize, []T) = .empty;
    };
}

pub fn appendValue(values: anytype, value: std.meta.Elem(@TypeOf(values))) @TypeOf(values) {
    const T = std.meta.Elem(@TypeOf(values));
    if (T != i64 and T != f64 and T != []const u8) @compileError("unsupported array element");
    const arena = input.allocator();
    const buffers = &Spare(T).buffers;
    const previous = if (values.len == 0) null else buffers.get(@intFromPtr(values.ptr));
    const storage = previous orelse blk: {
        const next = arena.alloc(T, @max(8, values.len * 2)) catch @panic("cannot grow array");
        @memcpy(next[0..values.len], values);
        buffers.put(arena, @intFromPtr(next.ptr), next) catch @panic("cannot track array");
        break :blk next;
    };
    storage[values.len] = value;
    const length = values.len + 1;
    if (length == storage.len) _ = buffers.remove(@intFromPtr(storage.ptr));
    return storage[0..length];
}

// Own one stable UTF-8 buffer and slice it at scalar boundaries.
pub fn scalarCharacters(text: []const u8) []const []const u8 {
    const arena = input.allocator();
    const bytes = arena.dupe(u8, text) catch @panic("cannot copy text");
    const count = std.unicode.utf8CountCodepoints(bytes) catch @panic("invalid UTF-8");
    const values = arena.alloc([]const u8, count) catch @panic("cannot allocate scalars");
    var it = (std.unicode.Utf8View.init(bytes) catch @panic("invalid UTF-8")).iterator();
    for (values) |*value| value.* = it.nextCodepointSlice().?;
    return values;
}

pub fn releaseInput() void {
    arguments = &.{};
    inline for (.{ i64, f64, []const u8 }) |T| Spare(T).buffers = .empty;
    input.deinit();
    input = std.heap.ArenaAllocator.init(std.heap.page_allocator);
}

fn available() bool {
    if (unread.len == 0) {
        const io = std.Io.Threaded.global_single_threaded.io();
        const count = std.Io.File.stdin().readStreaming(io, &.{&buffer_in}) catch |err| switch (err) {
            error.EndOfStream => return false,
            else => @panic("cannot read stdin"),
        };
        unread = buffer_in[0..count];
    }
    return unread.len != 0;
}

pub fn readCharacter() []const u8 {
    if (!available()) return "";
    const count = std.unicode.utf8ByteSequenceLength(unread[0]) catch @panic("invalid UTF-8 character");
    const bytes = input.allocator().alloc(u8, count) catch @panic("out of memory");
    for (bytes) |*byte| {
        if (!available()) @panic("incomplete UTF-8 character");
        byte.* = unread[0];
        unread = unread[1..];
    }
    _ = std.unicode.utf8Decode(bytes) catch @panic("invalid UTF-8 character");
    return bytes;
}

pub fn readLine() []const u8 {
    var line: std.ArrayList(u8) = .empty;
    while (available()) {
        const end = std.mem.indexOfScalar(u8, unread, '\n') orelse unread.len;
        line.appendSlice(input.allocator(), unread[0..end]) catch @panic("out of memory");
        if (end < unread.len) {
            unread = unread[end + 1 ..];
            if (std.mem.endsWith(u8, line.items, "\r")) _ = line.pop();
            return line.items;
        }
        unread = "";
    }
    return line.items;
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

pub fn readFile(path: []const u8) []const u8 {
    const io = std.Io.Threaded.global_single_threaded.io();
    const text = std.Io.Dir.cwd().readFileAlloc(io, path, input.allocator(), .unlimited) catch @panic("cannot read file");
    if (!std.unicode.utf8ValidateSlice(text)) @panic("invalid UTF-8 file");
    return text;
}

pub fn readFileLines(path: []const u8) [][]const u8 {
    var rest = readFile(path);
    var lines: std.ArrayList([]const u8) = .empty;
    while (std.mem.indexOfScalar(u8, rest, '\n')) |end| {
        const length = if (end > 0 and rest[end - 1] == '\r') end - 1 else end;
        lines.append(input.allocator(), rest[0..length]) catch @panic("out of memory");
        rest = rest[end + 1 ..];
    }
    if (rest.len > 0) lines.append(input.allocator(), rest) catch @panic("out of memory");
    return lines.items;
}

pub fn writeFile(path: []const u8, text: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    std.Io.Dir.cwd().writeFile(io, .{ .sub_path = path, .data = text }) catch @panic("cannot write file");
}

pub fn appendFile(path: []const u8, text: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    const file = std.Io.Dir.cwd().createFile(io, path, .{ .truncate = false }) catch @panic("cannot open file");
    defer file.close(io);
    const length = file.length(io) catch @panic("cannot measure file");
    file.writePositionalAll(io, text, length) catch @panic("cannot append file");
}

fn stat(path: []const u8, follow: bool) ?std.Io.File.Stat {
    const io = std.Io.Threaded.global_single_threaded.io();
    return std.Io.Dir.cwd().statFile(io, path, .{ .follow_symlinks = follow }) catch null;
}

pub fn isFile(path: []const u8) bool {
    return (stat(path, true) orelse return false).kind == .file;
}

pub fn isDirectory(path: []const u8) bool {
    return (stat(path, true) orelse return false).kind == .directory;
}

pub fn isSymlink(path: []const u8) bool {
    return (stat(path, false) orelse return false).kind == .sym_link;
}

pub fn fileSize(path: []const u8) i64 {
    return @intCast((stat(path, true) orelse @panic("cannot measure file")).size);
}

pub fn realPath(path: []const u8) []const u8 {
    const io = std.Io.Threaded.global_single_threaded.io();
    return std.Io.Dir.cwd().realPathFileAlloc(io, path, input.allocator()) catch @panic("cannot resolve path");
}

fn nameBefore(_: void, a: []const u8, b: []const u8) bool {
    // UTF-8 byte order agrees with Unicode scalar order.
    return std.mem.lessThan(u8, a, b);
}

pub fn listDirectory(path: []const u8) [][]const u8 {
    const io = std.Io.Threaded.global_single_threaded.io();
    var dir = std.Io.Dir.cwd().openDir(io, path, .{ .iterate = true }) catch @panic("cannot open directory");
    defer dir.close(io);
    var iter = dir.iterate();
    var names: std.ArrayList([]const u8) = .empty;
    while (iter.next(io) catch @panic("cannot read directory")) |entry| {
        const name = input.allocator().dupe(u8, entry.name) catch @panic("out of memory");
        names.append(input.allocator(), name) catch @panic("out of memory");
    }
    std.mem.sort([]const u8, names.items, {}, nameBefore);
    return names.items;
}

pub fn makeDirectory(path: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    std.Io.Dir.cwd().createDir(io, path, .default_dir) catch {
        if (!isDirectory(path)) @panic("cannot create directory");
    };
}

pub fn removeFile(path: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    std.Io.Dir.cwd().deleteFile(io, path) catch @panic("cannot remove file");
}

pub fn removeDirectory(path: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    std.Io.Dir.cwd().deleteDir(io, path) catch @panic("cannot remove directory");
}

pub fn renamePath(path: []const u8, destination: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    std.Io.Dir.cwd().rename(path, .cwd(), destination, io) catch @panic("cannot rename path");
}

pub fn tryTruncateFile(path: []const u8, size: i64) bool {
    if (size < 0 or size > 9007199254740991 or !isFile(path)) return false;
    const io = std.Io.Threaded.global_single_threaded.io();
    const file = std.Io.Dir.cwd().openFile(io, path, .{ .mode = .write_only }) catch return false;
    defer file.close(io);
    const length = file.length(io) catch return false;
    if (size >= length) return false;
    file.setLength(io, @intCast(size)) catch return false;
    return true;
}

// Handles are indices, so growing an arena-backed table does not invalidate
// the receiver stored in a function parameter or another variable.
const Scalar = union(enum) {
    integer: i64,
    real: f64,
    boolean: bool,
    text: []const u8,

    fn from(value: anytype) Scalar {
        return switch (@typeInfo(@TypeOf(value))) {
            .int, .comptime_int => .{ .integer = value },
            .float, .comptime_float => .{ .real = value },
            .bool => .{ .boolean = value },
            else => .{ .text = value },
        };
    }
};
const Map = std.StringHashMapUnmanaged(Scalar);
const Sequence = std.ArrayList(Scalar);
var maps: std.ArrayList(Map) = .empty;
var sequences: std.ArrayList(Sequence) = .empty;

pub fn mapCreate() i64 {
    maps.append(input.allocator(), .empty) catch @panic("out of memory");
    return @intCast(maps.items.len - 1);
}

fn mapAt(handle: i64) *Map {
    return &maps.items[@intCast(handle)];
}

pub fn mapSet(handle: i64, key: []const u8, value: anytype) void {
    mapAt(handle).put(input.allocator(), key, Scalar.from(value)) catch @panic("out of memory");
}

pub fn mapHas(handle: i64, key: []const u8) bool {
    return mapAt(handle).contains(key);
}

pub fn mapSize(handle: i64) i64 {
    return @intCast(mapAt(handle).count());
}

pub fn mapKeys(handle: i64) []const []const u8 {
    const items = mapAt(handle);
    const keys = input.allocator().alloc([]const u8, items.count()) catch @panic("out of memory");
    var iterator = items.keyIterator();
    for (keys) |*key| key.* = iterator.next().?.*;
    std.mem.sort([]const u8, keys, {}, nameBefore);
    return keys;
}

fn mapItem(handle: i64, key: []const u8) Scalar {
    return mapAt(handle).get(key) orelse @panic("missing map key");
}

fn sequence(handle: i64) *Sequence {
    return &sequences.items[@intCast(handle)];
}

pub fn stackCreate() i64 {
    sequences.append(input.allocator(), .empty) catch @panic("out of memory");
    return @intCast(sequences.items.len - 1);
}

pub fn stackPush(handle: i64, value: anytype) void {
    sequence(handle).append(input.allocator(), Scalar.from(value)) catch @panic("out of memory");
}

pub fn stackSize(handle: i64) i64 {
    return @intCast(sequence(handle).items.len);
}

pub const queueCreate = stackCreate;
pub const queueSize = stackSize;
pub const queueEnqueue = stackPush;

fn sequenceItem(handle: i64, last: bool, remove: bool) Scalar {
    const items = sequence(handle);
    if (items.items.len == 0) @panic("empty collection");
    const index = if (last) items.items.len - 1 else 0;
    return if (remove) items.orderedRemove(index) else items.items[index];
}

pub fn mapGet(handle: i64, key: []const u8) i64 {
    return mapItem(handle, key).integer;
}

pub fn mapGetReal(handle: i64, key: []const u8) f64 {
    return mapItem(handle, key).real;
}

pub fn mapGetText(handle: i64, key: []const u8) []const u8 {
    return mapItem(handle, key).text;
}

pub fn mapGetBoolean(handle: i64, key: []const u8) bool {
    return mapItem(handle, key).boolean;
}

pub fn stackPeek(handle: i64) i64 {
    return sequenceItem(handle, true, false).integer;
}

pub fn stackPeekReal(handle: i64) f64 {
    return sequenceItem(handle, true, false).real;
}

pub fn stackPeekText(handle: i64) []const u8 {
    return sequenceItem(handle, true, false).text;
}

pub fn stackPeekBoolean(handle: i64) bool {
    return sequenceItem(handle, true, false).boolean;
}

pub fn stackPop(handle: i64) i64 {
    return sequenceItem(handle, true, true).integer;
}

pub fn stackPopReal(handle: i64) f64 {
    return sequenceItem(handle, true, true).real;
}

pub fn stackPopText(handle: i64) []const u8 {
    return sequenceItem(handle, true, true).text;
}

pub fn stackPopBoolean(handle: i64) bool {
    return sequenceItem(handle, true, true).boolean;
}

pub fn queuePeek(handle: i64) i64 {
    return sequenceItem(handle, false, false).integer;
}

pub fn queuePeekReal(handle: i64) f64 {
    return sequenceItem(handle, false, false).real;
}

pub fn queuePeekText(handle: i64) []const u8 {
    return sequenceItem(handle, false, false).text;
}

pub fn queuePeekBoolean(handle: i64) bool {
    return sequenceItem(handle, false, false).boolean;
}

pub fn queueDequeue(handle: i64) i64 {
    return sequenceItem(handle, false, true).integer;
}

pub fn queueDequeueReal(handle: i64) f64 {
    return sequenceItem(handle, false, true).real;
}

pub fn queueDequeueText(handle: i64) []const u8 {
    return sequenceItem(handle, false, true).text;
}

pub fn queueDequeueBoolean(handle: i64) bool {
    return sequenceItem(handle, false, true).boolean;
}

// Joining publishes the worker's integer result to its caller.
const Worker = struct {
    thread: std.Thread,
    value: i64,

    fn run(self: *Worker, work: *const fn () i64) void {
        self.value = work();
    }
};
pub const UtThreadHandle = *Worker;

pub fn threadStart(work: *const fn () i64) UtThreadHandle {
    const worker = std.heap.page_allocator.create(Worker) catch @panic("cannot allocate worker");
    worker.thread = std.Thread.spawn(.{}, Worker.run, .{ worker, work }) catch @panic("cannot start worker");
    return worker;
}

pub fn threadJoin(worker: UtThreadHandle) i64 {
    worker.thread.join();
    defer std.heap.page_allocator.destroy(worker);
    return worker.value;
}

const net = std.Io.net;
pub const UtTcpListener = *net.Server;
pub const UtTcpStream = net.Stream;

fn endpoint(host: []const u8, port: i64) net.IpAddress {
    return net.IpAddress.parse(host, @intCast(port)) catch @panic("invalid TCP address");
}

pub fn tcpListen(host: []const u8, port: i64) UtTcpListener {
    const io = std.Io.Threaded.global_single_threaded.io();
    const listener = input.allocator().create(net.Server) catch @panic("cannot allocate listener");
    listener.* = endpoint(host, port).listen(io, .{}) catch @panic("cannot listen");
    return listener;
}

pub fn tcpLocalPort(listener: UtTcpListener) i64 {
    return listener.socket.address.getPort();
}

pub fn tcpConnect(host: []const u8, port: i64) UtTcpStream {
    const io = std.Io.Threaded.global_single_threaded.io();
    return endpoint(host, port).connect(io, .{ .mode = .stream }) catch @panic("cannot connect");
}

pub fn tcpAccept(listener: UtTcpListener) UtTcpStream {
    const io = std.Io.Threaded.global_single_threaded.io();
    return listener.accept(io) catch @panic("cannot accept connection");
}

pub fn tcpSend(stream: UtTcpStream, message: []const u8) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    var writer = stream.writer(io, &.{});
    writer.interface.writeAll(message) catch @panic("TCP send failed");
}

pub fn tcpReceive(stream: UtTcpStream, count: i64) []const u8 {
    const io = std.Io.Threaded.global_single_threaded.io();
    const bytes = input.allocator().alloc(u8, @intCast(count)) catch @panic("cannot allocate TCP buffer");
    var reader = stream.reader(io, &.{});
    reader.interface.readSliceAll(bytes) catch @panic("TCP receive failed");
    if (!std.unicode.utf8ValidateSlice(bytes)) @panic("invalid UTF-8");
    return bytes;
}

pub fn tcpClose(handle: anytype) void {
    const io = std.Io.Threaded.global_single_threaded.io();
    if (@TypeOf(handle) == UtTcpListener) handle.deinit(io) else handle.close(io);
}
