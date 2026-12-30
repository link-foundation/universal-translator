func openListener() -> UtTcpListener {
    return utTcpListen("127.0.0.1", 0)
}

func receiveMessage(_ stream: UtTcpStream, _ byteCount: Int) -> String {
    return utTcpReceive(stream, byteCount)
}

func receiveRequest(_ stream: UtTcpStream) -> String {
    return receiveMessage(stream, 3)
}

func disconnect(_ stream: UtTcpStream) {
    utTcpClose(stream)
}

let listener = openListener()
let port = utTcpLocalPort(listener)
let client = utTcpConnect("127.0.0.1", port)
let server = utTcpAccept(listener)
utTcpSend(client, "hé")
print(receiveRequest(server))
utTcpSend(server, "okay")
print(utTcpReceive(client, 4))
disconnect(server)
utTcpClose(client)
utTcpClose(listener)
