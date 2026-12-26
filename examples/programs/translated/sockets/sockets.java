class Main {
    static UtTcpListener openListener() {
        return CommonLibrary.tcpListen("127.0.0.1", 0);
    }

    static String receiveMessage(UtTcpStream stream, int byteCount) {
        return CommonLibrary.tcpReceive(stream, byteCount);
    }

    static String receiveRequest(UtTcpStream stream) {
        return receiveMessage(stream, 3);
    }

    static void disconnect(UtTcpStream stream) {
        CommonLibrary.tcpClose(stream);
    }

    public static void main(String[] args) {
        UtTcpListener listener = openListener();
        int port = CommonLibrary.tcpLocalPort(listener);
        UtTcpStream client = CommonLibrary.tcpConnect("127.0.0.1", port);
        UtTcpStream server = CommonLibrary.tcpAccept(listener);
        CommonLibrary.tcpSend(client, "hé");
        System.out.println(receiveRequest(server));
        CommonLibrary.tcpSend(server, "okay");
        System.out.println(CommonLibrary.tcpReceive(client, 4));
        disconnect(server);
        CommonLibrary.tcpClose(client);
        CommonLibrary.tcpClose(listener);
    }
}
