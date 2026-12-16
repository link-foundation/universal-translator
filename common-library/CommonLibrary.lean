-- Standard input, standard output, files and arguments for Lean.

namespace CommonLibrary

def printLine (text : String) : IO Unit := IO.println text

def writeText (text : String) : IO Unit := IO.print text

def writeInteger (integer : Int) : IO Unit := IO.print integer

-- Lean calls a function without parameters with the unit value: endLine ().
def endLine (_ : Unit) : IO Unit := IO.println ""

def readLine (_ : Unit) : IO String := do
  let line ← (← IO.getStdin).getLine
  if line.back != '\n' then
    return line
  let line := (line.dropEnd 1).copy
  return if line.back == '\r' then (line.dropEnd 1).copy else line

def readFile (path : String) : IO String := IO.FS.readFile path

def readFileLines (path : String) : IO (Array String) := IO.FS.lines path

def writeFile (path contents : String) : IO Unit := IO.FS.writeFile path contents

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

end CommonLibrary
