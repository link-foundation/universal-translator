def main : IO Unit := do
  let mut square : Int := 0
  let mut odd : Int := 1
  while odd < 20 do
    square := square + odd
    IO.println square
    odd := odd + 2
