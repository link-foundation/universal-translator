ServerSocket openListener() {
    return CommonLibrary.tcpListen("127.0.0.1", 0)
}

String receiveMessage(Socket stream, long byteCount) {
    return CommonLibrary.tcpReceive(stream, byteCount)
}

String receiveRequest(Socket stream) {
    return receiveMessage(stream, 3)
}

void disconnect(Socket stream) {
    CommonLibrary.tcpClose(stream)
}

ServerSocket listener = openListener()
long port = CommonLibrary.tcpLocalPort(listener)
Socket client = CommonLibrary.tcpConnect("127.0.0.1", port)
Socket server = CommonLibrary.tcpAccept(listener)
CommonLibrary.tcpSend(client, "hé")
println(receiveRequest(server))
CommonLibrary.tcpSend(server, "okay")
println(CommonLibrary.tcpReceive(client, 4))
disconnect(server)
CommonLibrary.tcpClose(client)
CommonLibrary.tcpClose(listener)
