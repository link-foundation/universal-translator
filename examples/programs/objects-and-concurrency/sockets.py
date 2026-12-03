from common_library import tcp_listen, tcp_local_port, tcp_connect, tcp_accept, tcp_send, tcp_receive, tcp_close

listener = tcp_listen("127.0.0.1", 0)
port = tcp_local_port(listener)
client = tcp_connect("127.0.0.1", port)
server = tcp_accept(listener)
tcp_send(client, "hé")
print(tcp_receive(server, 3))
tcp_send(server, "okay")
print(tcp_receive(client, 4))
tcp_close(server)
tcp_close(client)
tcp_close(listener)
