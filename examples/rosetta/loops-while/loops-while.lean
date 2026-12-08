def main : IO Unit := do
  let mut remaining : Int := 1024
  while remaining >= 1 do
    IO.println remaining
    remaining := Int.tdiv remaining 2
