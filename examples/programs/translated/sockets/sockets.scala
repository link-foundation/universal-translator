object Main {
    def openListener(): UtTcpListener = {
        return CommonLibrary.tcpListen("127.0.0.1", 0)
    }

    def receiveMessage(stream: UtTcpStream, byteCount: Long): String = {
        return CommonLibrary.tcpReceive(stream, byteCount)
    }

    def receiveRequest(stream: UtTcpStream): String = {
        return receiveMessage(stream, 3)
    }

    def disconnect(stream: UtTcpStream): Unit = {
        CommonLibrary.tcpClose(stream)
    }

    def main(args: Array[String]): Unit = {
        val listener: UtTcpListener = openListener()
        val port: Long = CommonLibrary.tcpLocalPort(listener)
        val client: UtTcpStream = CommonLibrary.tcpConnect("127.0.0.1", port)
        val server: UtTcpStream = CommonLibrary.tcpAccept(listener)
        CommonLibrary.tcpSend(client, "hé")
        println(receiveRequest(server))
        CommonLibrary.tcpSend(server, "okay")
        println(CommonLibrary.tcpReceive(client, 4))
        disconnect(server)
        CommonLibrary.tcpClose(client)
        CommonLibrary.tcpClose(listener)
    }
}
