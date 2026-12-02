-- Copy the entire input file to a new file without changing its bytes.

import CommonLibrary

def main : IO Unit := do
  let contents : String := (← CommonLibrary.readFile "input.txt")
  CommonLibrary.writeFile "output.txt" contents
