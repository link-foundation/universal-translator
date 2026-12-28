program Main;
{$codepage utf8}
uses CommonLibrary;

function OpenListener: UtTcpListener;
begin
    Exit(TcpListen('127.0.0.1', 0));
end;

function ReceiveMessage(Stream: UtTcpStream; ByteCount: Int64): UTF8String;
begin
    Exit(TcpReceive(Stream, ByteCount));
end;

function ReceiveRequest(Stream: UtTcpStream): UTF8String;
begin
    Exit(ReceiveMessage(Stream, 3));
end;

procedure Disconnect(Stream: UtTcpStream);
begin
    TcpClose(Stream);
end;

var
    Listener: UtTcpListener;
    Port: Int64;
    Client: UtTcpStream;
    Server: UtTcpStream;

begin
    Listener := OpenListener();
    Port := TcpLocalPort(Listener);
    Client := TcpConnect('127.0.0.1', Port);
    Server := TcpAccept(Listener);
    TcpSend(Client, System.UTF8String('hé'));
    WriteLn(ReceiveRequest(Server));
    TcpSend(Server, 'okay');
    WriteLn(TcpReceive(Client, 4));
    Disconnect(Server);
    TcpClose(Client);
    TcpClose(Listener);
end.
