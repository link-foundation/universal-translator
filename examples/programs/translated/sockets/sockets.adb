with Ada.Text_IO; use Ada.Text_IO;
with Common_Library; use Common_Library;

procedure Main is
    function Open_Listener return UtTcpListener is
    begin
        return Tcp_Listen("127.0.0.1", 0);
    end Open_Listener;

    function Receive_Message (Stream : UtTcpStream; Byte_Count : Long_Long_Integer) return String is
    begin
        return Tcp_Receive(Stream, Byte_Count);
    end Receive_Message;

    function Receive_Request (Stream : UtTcpStream) return String is
    begin
        return Receive_Message (Stream, 3);
    end Receive_Request;

    procedure Disconnect (Stream : UtTcpStream) is
    begin
        Tcp_Close(Stream);
    end Disconnect;

    Listener : UtTcpListener;
    Port : Long_Long_Integer;
    Client : UtTcpStream;
    Server : UtTcpStream;

begin
    Listener := Open_Listener;
    Port := Tcp_Local_Port(Listener);
    Client := Tcp_Connect("127.0.0.1", Port);
    Server := Tcp_Accept(Listener);
    Tcp_Send(Client, "hé");
    Put_Line (Receive_Request (Server));
    Tcp_Send(Server, "okay");
    Put_Line (Tcp_Receive(Client, 4));
    Disconnect (Server);
    Tcp_Close(Client);
    Tcp_Close(Listener);
end Main;
