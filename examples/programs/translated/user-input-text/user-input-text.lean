-- Read and print one line supplied on standard input.

import CommonLibrary

def main : IO Unit := do
  let line : String := (← CommonLibrary.readLine ())
  IO.println line
