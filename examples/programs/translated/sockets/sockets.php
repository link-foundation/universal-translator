<?php

require_once __DIR__ . '/common_library.php';

function openListener() {
    return tcpListen("127.0.0.1", 0);
}

function receiveMessage($stream, $byteCount) {
    return tcpReceive($stream, $byteCount);
}

function receiveRequest($stream) {
    return receiveMessage($stream, 3);
}

function disconnect($stream) {
    tcpClose($stream);
}

$listener = openListener();
$port = tcpLocalPort($listener);
$client = tcpConnect("127.0.0.1", $port);
$server = tcpAccept($listener);
tcpSend($client, "hé");
echo receiveRequest($server) . "\n";
tcpSend($server, "okay");
echo tcpReceive($client, 4) . "\n";
disconnect($server);
tcpClose($client);
tcpClose($listener);
