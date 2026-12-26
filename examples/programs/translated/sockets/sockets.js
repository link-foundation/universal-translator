import { tcpListen, tcpReceive, tcpClose, tcpLocalPort, tcpConnect, tcpAccept, tcpSend } from './common-library.mjs';

function openListener() {
    return tcpListen("127.0.0.1", 0);
}

function receiveMessage(stream, byteCount) {
    return tcpReceive(stream, byteCount);
}

function receiveRequest(stream) {
    return receiveMessage(stream, 3);
}

function disconnect(stream) {
    tcpClose(stream);
}

const listener = openListener();
const port = tcpLocalPort(listener);
const client = tcpConnect("127.0.0.1", port);
const server = tcpAccept(listener);
tcpSend(client, "hé");
console.log(receiveRequest(server));
tcpSend(server, "okay");
console.log(tcpReceive(client, 4));
disconnect(server);
tcpClose(client);
tcpClose(listener);
