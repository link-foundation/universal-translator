source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))

open_listener <- function() {
    return(tcp_listen("127.0.0.1", 0L))
}

receive_message <- function(stream, byte_count) {
    return(tcp_receive(stream, byte_count))
}

receive_request <- function(stream) {
    return(receive_message(stream, 3L))
}

disconnect <- function(stream) {
    tcp_close(stream)
}

listener <- open_listener()
port <- tcp_local_port(listener)
client <- tcp_connect("127.0.0.1", port)
server <- tcp_accept(listener)
tcp_send(client, "hé")
cat(receive_request(server), "\n", sep = "")
tcp_send(server, "okay")
cat(tcp_receive(client, 4L), "\n", sep = "")
disconnect(server)
tcp_close(client)
tcp_close(listener)
