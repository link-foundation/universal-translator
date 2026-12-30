#include "common_library.h"
#include "common_library_system.h"
#include <stdio.h>

ut_tcp_listener open_listener() {
    return tcp_listen("127.0.0.1", 0);
}

const char * receive_message(ut_tcp_stream stream, int byte_count) {
    return tcp_receive(stream, byte_count);
}

const char * receive_request(ut_tcp_stream stream) {
    return receive_message(stream, 3);
}

void disconnect(ut_tcp_stream stream) {
    tcp_close(stream);
}

int main(void) {
    ut_tcp_listener listener = open_listener();
    int port = tcp_local_port(listener);
    ut_tcp_stream client = tcp_connect("127.0.0.1", port);
    ut_tcp_stream server = tcp_accept(listener);
    tcp_send(client, "hé");
    printf("%s\n", receive_request(server));
    tcp_send(server, "okay");
    printf("%s\n", tcp_receive(client, 4));
    disconnect(server);
    tcp_close(client);
    tcp_close(listener);
}
