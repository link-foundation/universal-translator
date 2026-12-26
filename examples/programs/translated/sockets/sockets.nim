import common_library

proc openListener(): UtTcpListener =
    return tcpListen("127.0.0.1", 0)

proc receiveMessage(stream: UtTcpStream, byteCount: int): string =
    return tcpReceive(stream, byteCount)

proc receiveRequest(stream: UtTcpStream): string =
    return receiveMessage(stream, 3)

proc disconnect(stream: UtTcpStream) =
    tcpClose(stream)

let listener = openListener()
let port = tcpLocalPort(listener)
let client = tcpConnect("127.0.0.1", port)
let server = tcpAccept(listener)
tcpSend(client, "hé")
echo receiveRequest(server)
tcpSend(server, "okay")
echo tcpReceive(client, 4)
disconnect(server)
tcpClose(client)
tcpClose(listener)
