import Std.Async.TCP
-- Standard input, standard output, files and arguments for Lean.

namespace CommonLibrary

def printLine (text : String) : IO Unit := IO.println text

def writeText (text : String) : IO Unit := IO.print text

def writeInteger (integer : Int) : IO Unit := IO.print integer

-- Lean calls a function without parameters with the unit value: endLine ().
def endLine (_ : Unit) : IO Unit := IO.println ""

-- Consume exactly one UTF-8 scalar, leaving the rest for the next stream read.
def readCharacter (_ : Unit) : IO String := do
  let input ← IO.getStdin
  let mut bytes ← input.read 1
  if bytes.isEmpty then return ""
  let lead := bytes[0]!
  let width : Nat := if lead < 128 then 1 else if lead < 224 then 2 else if lead < 240 then 3 else 4
  for _ in [1:width] do
    let next ← input.read 1
    if next.isEmpty then throw (IO.userError "Truncated UTF-8 character")
    bytes := bytes.push next[0]!
  let some text := String.fromUTF8? bytes | throw (IO.userError "Invalid UTF-8 character")
  return text

def readLine (_ : Unit) : IO String := do
  let line ← (← IO.getStdin).getLine
  if line.back != '\n' then
    return line
  let line := (line.dropEnd 1).copy
  return if line.back == '\r' then (line.dropEnd 1).copy else line

def readFile (path : String) : IO String := IO.FS.readFile path

def readFileLines (path : String) : IO (Array String) := IO.FS.lines path

def writeFile (path contents : String) : IO Unit := IO.FS.writeFile path contents

def appendFile (path contents : String) : IO Unit :=
  IO.FS.withFile path .append fun h => do
    h.write contents.toUTF8
    h.flush

def isFile (path : String) : IO Bool := do
  try
    return (← System.FilePath.metadata path).type == .file
  catch _ => return false

def isDirectory (path : String) : IO Bool := do
  return ← System.FilePath.isDir path

def isSymlink (path : String) : IO Bool := do
  try
    return (← System.FilePath.symlinkMetadata path).type == .symlink
  catch _ => return false

def listDirectory (path : String) : IO (Array String) := do
  let entries ← System.FilePath.readDir path
  return (entries.map IO.FS.DirEntry.fileName).qsort (fun a b => a < b)

def realPath (path : String) : IO String := do
  let _ ← System.FilePath.metadata path
  return toString (← IO.FS.realPath path)

def fileSize (path : String) : IO Int := do
  return Int.ofNat (← System.FilePath.metadata path).byteSize.toNat

def makeDirectory (path : String) : IO Unit := do
  try
    IO.FS.createDir path
  catch e =>
    unless ← isDirectory path do throw e

def removeFile (path : String) : IO Unit := IO.FS.removeFile path

def removeDirectory (path : String) : IO Unit := IO.FS.removeDir path

def renamePath (path destination : String) : IO Unit := IO.FS.rename path destination

def tryTruncateFile (path : String) (size : Int) : IO Bool := do
  if size < 0 then return false
  try
    let info ← System.FilePath.metadata path
    if info.type != .file || size.toNat >= info.byteSize.toNat then return false
    IO.FS.withFile path .readWrite fun h => do
      -- Handle.truncate uses the current cursor. Advance in bounded byte chunks.
      let mut remaining := size.toNat
      while remaining > 0 do
        let bytes ← h.read (min remaining 65536).toUSize
        if bytes.isEmpty then return false
        remaining := remaining - bytes.size
      h.truncate
      return true
  catch _ => return false

def readFileBytes (path : String) : IO (Array Int) := do
  let bytes ← IO.FS.readBinFile path
  return bytes.data.map (fun b => Int.ofNat b.toNat)

def writeFileBytes (path : String) (contents : Array Int) : IO Unit := do
  let mut bytes := ByteArray.empty
  for value in contents do
    if value < 0 || value > 255 then
      throw (IO.userError "invalid unsigned byte")
    bytes := bytes.push value.toNat.toUInt8
  IO.FS.writeBinFile path bytes

initialize invocationArguments : IO.Ref (Array String) ← IO.mkRef #[]

def setProcessArguments (args : List String) : IO Unit :=
  invocationArguments.set args.toArray

def processArguments (includeProgram : Bool) : IO (Array String) := do
  let args ← invocationArguments.get
  if includeProgram then
    return #[toString (← IO.appPath)] ++ args
  return args

-- A handle identifies one mutable row, shared by copies and function calls.
private inductive Element where
  | integer (n : Int)
  | text (s : String)
  | boolean (b : Bool)
  | real (x : Float)
  deriving Inhabited

private abbrev Row := Array (String × Element)

private initialize collections : IO.Ref (Array Row) ← IO.mkRef #[]

def mapCreate (_ : Unit) : IO Int := do
  let rows ← collections.get
  collections.set (rows.push #[])
  return Int.ofNat rows.size

private def readRow (h : Int) : IO Row := do
  let rows ← collections.get
  if h < 0 || h.toNat >= rows.size then throw (IO.userError "invalid collection handle")
  return rows[h.toNat]!

private def writeRow (h : Int) (row : Row) : IO Unit :=
  collections.modify fun rows => rows.set! h.toNat row

private def put (h : Int) (key : String) (v : Element) : IO Unit := do
  let row ← readRow h
  for i in [:row.size] do
    if row[i]!.1 == key then
      return ← writeRow h (row.set! i (key, v))
  writeRow h (row.push (key, v))

private def getElement (h : Int) (key : String) : IO Element := do
  for (k, v) in (← readRow h) do
    if k == key then return v
  throw (IO.userError "missing map key")

def mapHas (h : Int) (key : String) : IO Bool := do
  return (← readRow h).any fun p => p.1 == key

def mapKeys (h : Int) : IO (Array String) := do
  return ((← readRow h).map Prod.fst).qsort (fun a b => a < b)

def mapSize (h : Int) : IO Int := do
  return Int.ofNat (← readRow h).size

def stackCreate := mapCreate
def queueCreate := mapCreate
def stackSize := mapSize
def queueSize := mapSize

private def appendElement (h : Int) (v : Element) : IO Unit := do
  writeRow h ((← readRow h).push ("", v))

private def peek (h : Int) (front remove : Bool) : IO Element := do
  let row ← readRow h
  if row.isEmpty then throw (IO.userError "empty collection")
  let i := if front then 0 else row.size - 1
  if remove then
    writeRow h (if front then row.extract 1 row.size else row.pop)
  return row[i]!.2

private def asInt (item : IO Element) : IO Int := do
  let .integer v ← item | throw (IO.userError "collection element type mismatch")
  return v

def mapSet (h : Int) (key : String) (v : Int) := put h key (.integer v)
def mapGet (h : Int) (key : String) := asInt (getElement h key)
def stackPush (h : Int) (v : Int) := appendElement h (.integer v)
def stackPeek (h : Int) := asInt (peek h false false)
def stackPop (h : Int) := asInt (peek h false true)
def queueEnqueue := stackPush
def queuePeek (h : Int) := asInt (peek h true false)
def queueDequeue (h : Int) := asInt (peek h true true)

private def asString (item : IO Element) : IO String := do
  let .text v ← item | throw (IO.userError "collection element type mismatch")
  return v

def mapSetText (h : Int) (key : String) (v : String) := put h key (.text v)
def mapGetText (h : Int) (key : String) := asString (getElement h key)
def stackPushText (h : Int) (v : String) := appendElement h (.text v)
def stackPeekText (h : Int) := asString (peek h false false)
def stackPopText (h : Int) := asString (peek h false true)
def queueEnqueueText := stackPushText
def queuePeekText (h : Int) := asString (peek h true false)
def queueDequeueText (h : Int) := asString (peek h true true)

private def asBool (item : IO Element) : IO Bool := do
  let .boolean v ← item | throw (IO.userError "collection element type mismatch")
  return v

def mapSetBoolean (h : Int) (key : String) (v : Bool) := put h key (.boolean v)
def mapGetBoolean (h : Int) (key : String) := asBool (getElement h key)
def stackPushBoolean (h : Int) (v : Bool) := appendElement h (.boolean v)
def stackPeekBoolean (h : Int) := asBool (peek h false false)
def stackPopBoolean (h : Int) := asBool (peek h false true)
def queueEnqueueBoolean := stackPushBoolean
def queuePeekBoolean (h : Int) := asBool (peek h true false)
def queueDequeueBoolean (h : Int) := asBool (peek h true true)

private def asFloat (item : IO Element) : IO Float := do
  let .real v ← item | throw (IO.userError "collection element type mismatch")
  return v

def mapSetReal (h : Int) (key : String) (v : Float) := put h key (.real v)
def mapGetReal (h : Int) (key : String) := asFloat (getElement h key)
def stackPushReal (h : Int) (v : Float) := appendElement h (.real v)
def stackPeekReal (h : Int) := asFloat (peek h false false)
def stackPopReal (h : Int) := asFloat (peek h false true)
def queueEnqueueReal := stackPushReal
def queuePeekReal (h : Int) := asFloat (peek h true false)
def queueDequeueReal (h : Int) := asFloat (peek h true true)

end CommonLibrary

open Std.Async.TCP Std.Net

abbrev UtThreadHandle := Task Int
abbrev UtTcpListener := IO.Ref (Option Socket.Server)
abbrev UtTcpStream := IO.Ref (Option Socket.Client)

namespace CommonLibrary

def threadStart (worker : Unit → Int) : IO UtThreadHandle :=
  pure (Task.spawn worker .dedicated)

def threadJoin (worker : UtThreadHandle) : IO Int := pure worker.get

private def endpoint (host : String) (port : Int) : IO SocketAddress := do
  if port < 0 || port > 65535 then throw (IO.userError "invalid TCP port")
  if let some addr := IPv4Addr.ofString host then
    return .v4 ⟨addr, port.toNat.toUInt16⟩
  if let some addr := IPv6Addr.ofString host then
    return .v6 ⟨addr, port.toNat.toUInt16⟩
  throw (IO.userError "expected a numeric IP address")

private def socketOf (ref : IO.Ref (Option α)) : IO α := do
  let some socket ← ref.get | throw (IO.userError "closed socket")
  return socket

def tcpListen (host : String) (port : Int) : IO UtTcpListener := do
  let socket ← Socket.Server.mk
  socket.bind (← endpoint host port)
  socket.listen 64
  IO.mkRef (some socket)

def tcpLocalPort (listener : UtTcpListener) : IO Int := do
  return (← (← socketOf listener).getSockName).port.toNat

def tcpAccept (listener : UtTcpListener) : IO UtTcpStream := do
  IO.mkRef (some (← (← socketOf listener).accept.block))

def tcpConnect (host : String) (port : Int) : IO UtTcpStream := do
  let socket ← Socket.Client.mk
  (socket.connect (← endpoint host port)).block
  IO.mkRef (some socket)

def tcpSend (stream : UtTcpStream) (text : String) : IO Unit := do
  ((← socketOf stream).send text.toUTF8).block

def tcpReceive (stream : UtTcpStream) (count : Int) : IO String := do
  if count < 0 then throw (IO.userError "negative receive length")
  let socket ← socketOf stream
  let mut bytes := ByteArray.empty
  while bytes.size < count.toNat do
    let some chunk ← (socket.recv? (min 65536 (count.toNat - bytes.size)).toUInt64).block
      | throw (IO.userError "unexpected EOF")
    if chunk.isEmpty then throw (IO.userError "unexpected EOF")
    bytes := bytes ++ chunk
  let some text := String.fromUTF8? bytes | throw (IO.userError "invalid UTF-8")
  return text

def tcpClose (socket : IO.Ref (Option α)) : IO Unit := socket.set none

end CommonLibrary
