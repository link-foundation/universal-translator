mod common_library;
use common_library::{tcp_listen, tcp_receive, tcp_close, tcp_local_port, tcp_connect, tcp_accept, tcp_send};

fn open_listener() -> common_library::TcpListener {
    return tcp_listen("127.0.0.1", 0);
}

fn receive_message(stream: &common_library::TcpStream, byte_count: i64) -> String {
    return tcp_receive(&stream, byte_count);
}

fn receive_request(stream: &common_library::TcpStream) -> String {
    return receive_message(&stream, 3);
}

fn disconnect(stream: common_library::TcpStream) {
    tcp_close(stream);
}

fn main() {
    let listener = open_listener();
    let port: i64 = tcp_local_port(&listener);
    let client = tcp_connect("127.0.0.1", port);
    let server = tcp_accept(&listener);
    tcp_send(&client, "hé");
    println!("{}", receive_request(&server));
    tcp_send(&server, "okay");
    println!("{}", tcp_receive(&client, 4));
    disconnect(server);
    tcp_close(client);
    tcp_close(listener);
}
