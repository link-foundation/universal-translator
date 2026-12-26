const std = @import("std");

var out: *std.Io.Writer = undefined;
const common_library = @import("common_library.zig");

fn openListener() common_library.UtTcpListener {
    return common_library.tcpListen("127.0.0.1", 0);
}

fn receiveMessage(stream: common_library.UtTcpStream, byte_count: i64) []const u8 {
    return common_library.tcpReceive(stream, byte_count);
}

fn receiveRequest(stream: common_library.UtTcpStream) []const u8 {
    return receiveMessage(stream, 3);
}

fn disconnect(stream: common_library.UtTcpStream) void {
    common_library.tcpClose(stream);
}

pub fn main(init: std.process.Init) void {
    var buffer: [4096]u8 = undefined;
    var writer = std.Io.File.stdout().writer(init.io, &buffer);
    out = &writer.interface;
    defer out.flush() catch {};

    const listener: common_library.UtTcpListener = openListener();
    const port: i64 = common_library.tcpLocalPort(listener);
    const client: common_library.UtTcpStream = common_library.tcpConnect("127.0.0.1", port);
    const server: common_library.UtTcpStream = common_library.tcpAccept(listener);
    common_library.tcpSend(client, "hé");
    out.print("{s}\n", .{receiveRequest(server)}) catch {};
    common_library.tcpSend(server, "okay");
    out.print("{s}\n", .{common_library.tcpReceive(client, 4)}) catch {};
    disconnect(server);
    common_library.tcpClose(client);
    common_library.tcpClose(listener);
}
