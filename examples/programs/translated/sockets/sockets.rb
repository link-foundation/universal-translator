require_relative "common_library"

def open_listener()
    return tcp_listen("127.0.0.1", 0)
end

def receive_message(stream, byte_count)
    return tcp_receive(stream, byte_count)
end

def receive_request(stream)
    return receive_message(stream, 3)
end

def disconnect(stream)
    tcp_close(stream)
    nil
end

listener = open_listener()
port = tcp_local_port(listener)
client = tcp_connect("127.0.0.1", port)
server = tcp_accept(listener)
tcp_send(client, "hé")
print(receive_request(server), "\n")
tcp_send(server, "okay")
print(tcp_receive(client, 4), "\n")
disconnect(server)
tcp_close(client)
tcp_close(listener)
