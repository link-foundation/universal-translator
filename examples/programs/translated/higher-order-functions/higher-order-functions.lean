partial def double (value : Int) : Int := Id.run do
  return value * 2

partial def applyTwice (callback : (Int → Int)) (value : Int) : Int := Id.run do
  return (callback (callback value))

def main : IO Unit := do
  let operation : (Int → Int) := double
  IO.println (applyTwice operation 7)
  IO.println (applyTwice (fun (value : Int) => value + 3) 7)
