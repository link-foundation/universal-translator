1;
source(fullfile(fileparts(mfilename('fullpath')),'common_library.m'));

function result = open_listener()
    result = tcp_listen('127.0.0.1', 0);
    return;
end

function result = receive_message(stream, byte_count)
    result = tcp_receive(stream, byte_count);
    return;
end

function result = receive_request(stream)
    result = receive_message(stream, 3);
    return;
end

function disconnect(stream)
    tcp_close(stream);
end

listener = open_listener();
port = tcp_local_port(listener);
client = tcp_connect('127.0.0.1', port);
server = tcp_accept(listener);
tcp_send(client, 'hé');
fprintf('%s\n', receive_request(server));
tcp_send(server, 'okay');
fprintf('%s\n', tcp_receive(client, 4));
disconnect(server);
tcp_close(client);
tcp_close(listener);
