import { tcpListen, tcpReceive, tcpClose, tcpLocalPort, tcpConnect, tcpAccept, tcpSend } from './common-library.ts';

function openListener(): number {
    return tcpListen("127.0.0.1", 0);
}

function receiveMessage(stream: number, byteCount: number): string {
    return tcpReceive(stream, byteCount);
}

function receiveRequest(stream: number): string {
    return receiveMessage(stream, 3);
}

function disconnect(stream: number): void {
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
