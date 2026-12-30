include("common_library.jl")

function open_listener()
    return tcp_listen("127.0.0.1", 0)
end

function receive_message(stream, byte_count)
    return tcp_receive(stream, byte_count)
end

function receive_request(stream)
    return receive_message(stream, 3)
end

function disconnect(stream)
    tcp_close(stream)
end

function main()
    listener = open_listener()
    port = tcp_local_port(listener)
    client = tcp_connect("127.0.0.1", port)
    server = tcp_accept(listener)
    tcp_send(client, "hé")
    println(receive_request(server))
    tcp_send(server, "okay")
    println(tcp_receive(client, 4))
    disconnect(server)
    tcp_close(client)
    tcp_close(listener)
end

main()
