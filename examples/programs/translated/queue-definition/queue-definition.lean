import CommonLibrary

def main : IO Unit := do
  let mut queue : Int := (← CommonLibrary.queueCreate ())
  CommonLibrary.queueEnqueue queue 1
  CommonLibrary.queueEnqueue queue 2
  IO.println (← CommonLibrary.queuePeek queue)
  IO.println (← CommonLibrary.queueDequeue queue)
  IO.println (← CommonLibrary.queueDequeue queue)
  IO.println (← CommonLibrary.queueSize queue)
