import 'common_library.dart';

Future<UtTcpListener> openListener() async {
    return await tcpListen("127.0.0.1", 0);
}

Future<String> receiveMessage(UtTcpStream stream, int byteCount) async {
    return await tcpReceive(stream, byteCount);
}

Future<String> receiveRequest(UtTcpStream stream) async {
    return await receiveMessage(stream, 3);
}

Future<void> disconnect(UtTcpStream stream) async {
    await tcpClose(stream);
}

Future<void> main() async {
    final listener = await openListener();
    final port = tcpLocalPort(listener);
    final client = await tcpConnect("127.0.0.1", port);
    final server = await tcpAccept(listener);
    await tcpSend(client, "hé");
    print(await receiveRequest(server));
    await tcpSend(server, "okay");
    print(await tcpReceive(client, 4));
    await disconnect(server);
    await tcpClose(client);
    await tcpClose(listener);
}
