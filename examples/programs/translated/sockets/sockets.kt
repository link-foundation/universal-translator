fun openListener(): UtTcpListener {
    return utTcpListen("127.0.0.1", 0)
}

fun receiveMessage(stream: UtTcpStream, byteCount: Int): String {
    return utTcpReceive(stream, byteCount)
}

fun receiveRequest(stream: UtTcpStream): String {
    return receiveMessage(stream, 3)
}

fun disconnect(stream: UtTcpStream) {
    utTcpClose(stream)
}

fun main() {
    val listener = openListener()
    val port = utTcpLocalPort(listener)
    val client = utTcpConnect("127.0.0.1", port)
    val server = utTcpAccept(listener)
    utTcpSend(client, "hé")
    println(receiveRequest(server))
    utTcpSend(server, "okay")
    println(utTcpReceive(client, 4))
    disconnect(server)
    utTcpClose(client)
    utTcpClose(listener)
}
