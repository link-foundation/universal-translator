Module Program
    Function OpenListener() As UtTcpListener
        Return CommonLibrary.TcpListen("127.0.0.1", 0)
    End Function

    Function ReceiveMessage(stream As UtTcpStream, byteCount As Long) As String
        Return CommonLibrary.TcpReceive(stream, byteCount)
    End Function

    Function ReceiveRequest(stream As UtTcpStream) As String
        Return ReceiveMessage(stream, 3)
    End Function

    Sub Disconnect(stream As UtTcpStream)
        CommonLibrary.TcpClose(stream)
    End Sub

    Sub Main()
        Dim listener As UtTcpListener = OpenListener()
        Dim port As Long = CommonLibrary.TcpLocalPort(listener)
        Dim client As UtTcpStream = CommonLibrary.TcpConnect("127.0.0.1", port)
        Dim server As UtTcpStream = CommonLibrary.TcpAccept(listener)
        CommonLibrary.TcpSend(client, "hé")
        Console.WriteLine(ReceiveRequest(server))
        CommonLibrary.TcpSend(server, "okay")
        Console.WriteLine(CommonLibrary.TcpReceive(client, 4))
        Disconnect(server)
        CommonLibrary.TcpClose(client)
        CommonLibrary.TcpClose(listener)
    End Sub
End Module
