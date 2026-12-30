import CommonLibrary

partial def count (_ : Unit) : Int := Id.run do
  return 6 * 7

partial def double (_ : Unit) : Int := Id.run do
  return 2 * 11

partial def startCount (_ : Unit) : IO UtThreadHandle := do
  return (← CommonLibrary.threadStart count)

partial def collect (worker : UtThreadHandle) : IO Int := do
  return (← CommonLibrary.threadJoin worker)

def main : IO Unit := do
  let first : UtThreadHandle := (← startCount ())
  let second : UtThreadHandle := (← CommonLibrary.threadStart double)
  IO.println (← collect first)
  IO.println (← CommonLibrary.threadJoin second)
