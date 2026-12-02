partial def applyToEach (callback : (Int → Int)) : IO Unit := do
  let values : Array Int := #[1, 2, 3]
  for index in (0 : Int)...<Int.ofNat values.size do
    let value : Int := values[Int.toNat index]!
    IO.println (callback value)

def main : IO Unit := do
  applyToEach (fun (value : Int) => value * 3)
