mod common_library;
use common_library::{tcp_listen, tcp_local_port, tcp_connect, tcp_accept, tcp_send, tcp_receive, tcp_close};

fn main() {
    let listener = tcp_listen("127.0.0.1", 0);
    let port: i64 = tcp_local_port(&listener);
    let client = tcp_connect("127.0.0.1", port);
    let server = tcp_accept(&listener);
    tcp_send(&client, "hé");
    println!("{}", tcp_receive(&server, 3));
    tcp_send(&server, "okay");
    println!("{}", tcp_receive(&client, 4));
    tcp_close(server);
    tcp_close(client);
    tcp_close(listener);
}
