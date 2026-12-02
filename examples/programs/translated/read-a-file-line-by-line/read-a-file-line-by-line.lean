-- Print each line of a UTF-8 file.

import CommonLibrary

def main : IO Unit := do
  let lines : Array String := (← CommonLibrary.readFileLines "input.txt")
  for index in (0 : Int)...<Int.ofNat lines.size do
    let line : String := lines[Int.toNat index]!
    IO.println line
