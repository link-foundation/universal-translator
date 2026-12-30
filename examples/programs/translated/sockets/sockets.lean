import CommonLibrary

partial def openListener (_ : Unit) : IO UtTcpListener := do
  return (← CommonLibrary.tcpListen "127.0.0.1" 0)

partial def receiveMessage (stream : UtTcpStream) (byteCount : Int) : IO String := do
  return (← CommonLibrary.tcpReceive stream byteCount)

partial def receiveRequest (stream : UtTcpStream) : IO String := do
  return (← receiveMessage stream 3)

partial def disconnect (stream : UtTcpStream) : IO Unit := do
  CommonLibrary.tcpClose stream

def main : IO Unit := do
  let listener : UtTcpListener := (← openListener ())
  let port : Int := (← CommonLibrary.tcpLocalPort listener)
  let client : UtTcpStream := (← CommonLibrary.tcpConnect "127.0.0.1" port)
  let server : UtTcpStream := (← CommonLibrary.tcpAccept listener)
  CommonLibrary.tcpSend client "hé"
  IO.println (← receiveRequest server)
  CommonLibrary.tcpSend server "okay"
  IO.println (← CommonLibrary.tcpReceive client 4)
  disconnect server
  CommonLibrary.tcpClose client
  CommonLibrary.tcpClose listener
