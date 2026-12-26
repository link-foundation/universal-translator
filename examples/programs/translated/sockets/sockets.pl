use strict;
use warnings;
require "./common_library.pl";

sub open_listener {
    return tcp_listen("127.0.0.1", 0);
}

sub receive_message {
    my ($stream, $byte_count) = @_;
    return tcp_receive($stream, $byte_count);
}

sub receive_request {
    my ($stream) = @_;
    return receive_message($stream, 3);
}

sub disconnect {
    my ($stream) = @_;
    tcp_close($stream);
}

my $listener = open_listener();
my $port = tcp_local_port($listener);
my $client = tcp_connect("127.0.0.1", $port);
my $server = tcp_accept($listener);
tcp_send($client, "hé");
print(receive_request($server) . "\n");
tcp_send($server, "okay");
print(tcp_receive($client, 4) . "\n");
disconnect($server);
tcp_close($client);
tcp_close($listener);
