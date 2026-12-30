import CommonLibrary

def main : IO Unit := do
  let mut stack : Int := (← CommonLibrary.stackCreate ())
  CommonLibrary.stackPush stack 1
  CommonLibrary.stackPush stack 2
  IO.println (← CommonLibrary.stackPeek stack)
  IO.println (← CommonLibrary.stackPop stack)
  IO.println (← CommonLibrary.stackPop stack)
  IO.println (← CommonLibrary.stackSize stack)
