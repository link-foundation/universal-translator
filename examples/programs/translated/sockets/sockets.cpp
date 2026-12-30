#include "common_library.hpp"
#include "common_library_system.h"
#include <iostream>
#include <string>

ut_tcp_listener open_listener() {
    return tcp_listen("127.0.0.1", 0);
}

std::string receive_message(ut_tcp_stream stream, int byte_count) {
    return tcp_receive(stream, byte_count);
}

std::string receive_request(ut_tcp_stream stream) {
    return receive_message(stream, 3);
}

void disconnect(ut_tcp_stream stream) {
    tcp_close(stream);
}

int main() {
    ut_tcp_listener listener = open_listener();
    int port = tcp_local_port(listener);
    ut_tcp_stream client = tcp_connect("127.0.0.1", port);
    ut_tcp_stream server = tcp_accept(listener);
    tcp_send(client, "hé");
    std::cout << receive_request(server) << std::endl;
    tcp_send(server, "okay");
    std::cout << tcp_receive(client, 4) << std::endl;
    disconnect(server);
    tcp_close(client);
    tcp_close(listener);
}
