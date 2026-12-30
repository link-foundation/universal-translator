// Universal Translator I/O operation: ut_tcp_listen
global.ut_tcp_listen_listen = external_define("./ut_gml_system.so", "ut_gml_listen", dll_cdecl, ty_real, 2, ty_string, ty_real);
function ut_tcp_listen(host, port) {
    return external_call(global.ut_tcp_listen_listen, host, port);
}

// Universal Translator I/O operation: ut_tcp_local_port
global.ut_tcp_local_port_local_port = external_define("./ut_gml_system.so", "ut_gml_local_port", dll_cdecl, ty_real, 1, ty_real);
function ut_tcp_local_port(listener) {
    return external_call(global.ut_tcp_local_port_local_port, listener);
}

// Universal Translator I/O operation: ut_tcp_connect
global.ut_tcp_connect_connect = external_define("./ut_gml_system.so", "ut_gml_connect", dll_cdecl, ty_real, 2, ty_string, ty_real);
function ut_tcp_connect(host, port) {
    return external_call(global.ut_tcp_connect_connect, host, port);
}

// Universal Translator I/O operation: ut_tcp_accept
global.ut_tcp_accept_accept = external_define("./ut_gml_system.so", "ut_gml_accept", dll_cdecl, ty_real, 1, ty_real);
function ut_tcp_accept(listener) {
    return external_call(global.ut_tcp_accept_accept, listener);
}

// Universal Translator I/O operation: ut_tcp_send
global.ut_tcp_send_send = external_define("./ut_gml_system.so", "ut_gml_send", dll_cdecl, ty_real, 2, ty_real, ty_string);
function ut_tcp_send(socket, message) {
    return external_call(global.ut_tcp_send_send, socket, message);
}

// Universal Translator I/O operation: ut_tcp_receive
global.ut_tcp_receive_receive = external_define("./ut_gml_system.so", "ut_gml_receive", dll_cdecl, ty_string, 2, ty_real, ty_real);
function ut_tcp_receive(socket, count) {
    return external_call(global.ut_tcp_receive_receive, socket, count);
}

// Universal Translator I/O operation: ut_tcp_close
global.ut_tcp_close_close = external_define("./ut_gml_system.so", "ut_gml_close", dll_cdecl, ty_real, 1, ty_real);
function ut_tcp_close(socket) {
    return external_call(global.ut_tcp_close_close, socket);
}

function open_listener() {
    return ut_tcp_listen("127.0.0.1", 0);
}

function receive_message(stream, byte_count) {
    return ut_tcp_receive(stream, byte_count);
}

function receive_request(stream) {
    return receive_message(stream, 3);
}

function disconnect(stream) {
    ut_tcp_close(stream);
}

var listener = open_listener();
var port = ut_tcp_local_port(listener);
var client = ut_tcp_connect("127.0.0.1", port);
var server = ut_tcp_accept(listener);
ut_tcp_send(client, "hé");
show_debug_message(receive_request(server));
ut_tcp_send(server, "okay");
show_debug_message(ut_tcp_receive(client, 4));
disconnect(server);
ut_tcp_close(client);
ut_tcp_close(listener);
