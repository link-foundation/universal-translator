class Program {
    static UtTcpListener OpenListener() {
        return global::UniversalTranslator.CommonLibrary.Network.TcpListen("127.0.0.1", 0);
    }

    static string ReceiveMessage(UtTcpStream stream, int byteCount) {
        return global::UniversalTranslator.CommonLibrary.Network.TcpReceive(stream, byteCount);
    }

    static string ReceiveRequest(UtTcpStream stream) {
        return ReceiveMessage(stream, 3);
    }

    static void Disconnect(UtTcpStream stream) {
        global::UniversalTranslator.CommonLibrary.Network.TcpClose(stream);
    }

    static void Main() {
        UtTcpListener listener = OpenListener();
        int port = global::UniversalTranslator.CommonLibrary.Network.TcpLocalPort(listener);
        UtTcpStream client = global::UniversalTranslator.CommonLibrary.Network.TcpConnect("127.0.0.1", port);
        UtTcpStream server = global::UniversalTranslator.CommonLibrary.Network.TcpAccept(listener);
        global::UniversalTranslator.CommonLibrary.Network.TcpSend(client, "hé");
        System.Console.WriteLine(ReceiveRequest(server));
        global::UniversalTranslator.CommonLibrary.Network.TcpSend(server, "okay");
        System.Console.WriteLine(global::UniversalTranslator.CommonLibrary.Network.TcpReceive(client, 4));
        Disconnect(server);
        global::UniversalTranslator.CommonLibrary.Network.TcpClose(client);
        global::UniversalTranslator.CommonLibrary.Network.TcpClose(listener);
    }
}
