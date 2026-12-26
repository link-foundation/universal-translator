package main

import "fmt"

func openListener() UtTcpListener {
	return utTcpListen("127.0.0.1", 0)
}

func receiveMessage(stream UtTcpStream, byteCount int) string {
	return utTcpReceive(stream, byteCount)
}

func receiveRequest(stream UtTcpStream) string {
	return receiveMessage(stream, 3)
}

func disconnect(stream UtTcpStream) {
	utTcpClose(stream)
}

func main() {
	listener := openListener()
	port := utTcpLocalPort(listener)
	client := utTcpConnect("127.0.0.1", port)
	server := utTcpAccept(listener)
	utTcpSend(client, "hé")
	fmt.Println(receiveRequest(server))
	utTcpSend(server, "okay")
	fmt.Println(utTcpReceive(client, 4))
	disconnect(server)
	utTcpClose(client)
	utTcpClose(listener)
}
