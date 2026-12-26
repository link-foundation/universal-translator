#import "CommonLibrary.h"
#import "common_library_system.h"
#import <stdio.h>

ut_tcp_listener openListener() {
    return tcpListen("127.0.0.1", 0);
}

const char * receiveMessage(ut_tcp_stream stream, int byteCount) {
    return tcpReceive(stream, byteCount);
}

const char * receiveRequest(ut_tcp_stream stream) {
    return receiveMessage(stream, 3);
}

void disconnect(ut_tcp_stream stream) {
    tcpClose(stream);
}

int main(void) {
    ut_tcp_listener listener = openListener();
    int port = tcpLocalPort(listener);
    ut_tcp_stream client = tcpConnect("127.0.0.1", port);
    ut_tcp_stream server = tcpAccept(listener);
    tcpSend(client, "hé");
    printf("%s\n", receiveRequest(server));
    tcpSend(server, "okay");
    printf("%s\n", tcpReceive(client, 4));
    disconnect(server);
    tcpClose(client);
    tcpClose(listener);
    return 0;
}
