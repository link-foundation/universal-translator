import std.stdio;
import common_library;

UtTcpListener openListener() {
    return tcpListen("127.0.0.1", 0);
}

string receiveMessage(UtTcpStream stream, long byteCount) {
    return tcpReceive(stream, byteCount);
}

string receiveRequest(UtTcpStream stream) {
    return receiveMessage(stream, 3);
}

void disconnect(UtTcpStream stream) {
    tcpClose(stream);
}

void main() {
    UtTcpListener listener = openListener();
    long port = tcpLocalPort(listener);
    UtTcpStream client = tcpConnect("127.0.0.1", port);
    UtTcpStream server = tcpAccept(listener);
    tcpSend(client, "hé");
    writeln(receiveRequest(server));
    tcpSend(server, "okay");
    writeln(tcpReceive(client, 4));
    disconnect(server);
    tcpClose(client);
    tcpClose(listener);
}
