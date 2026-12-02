-- Print each command-line argument in order.

import CommonLibrary

def main (utArguments : List String) : IO Unit := do
  CommonLibrary.setProcessArguments utArguments
  let argumentsList : Array String := (← CommonLibrary.processArguments false)
  for index in (0 : Int)...<Int.ofNat argumentsList.size do
    let argument : String := argumentsList[Int.toNat index]!
    IO.println argument
