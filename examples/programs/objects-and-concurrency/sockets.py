from common_library import tcp_listen, tcp_local_port, tcp_connect, tcp_accept, tcp_send, tcp_receive, tcp_close

def open_listener():
    return tcp_listen("127.0.0.1", 0)


def receive_message(stream, byte_count):
    return tcp_receive(stream, byte_count)


def receive_request(stream):
    return receive_message(stream, 3)


def disconnect(stream):
    tcp_close(stream)


listener = open_listener()
port = tcp_local_port(listener)
client = tcp_connect("127.0.0.1", port)
server = tcp_accept(listener)
tcp_send(client, "hé")
print(receive_request(server))
tcp_send(server, "okay")
print(tcp_receive(client, 4))
disconnect(server)
tcp_close(client)
tcp_close(listener)
