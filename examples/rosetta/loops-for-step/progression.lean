def main : IO Unit := do
  let mut term : Int := -4
  while term <= 7 do
    IO.println term
    term := term + 3
  term := 0
  while term <= 10 do
    IO.println term
    term := term + 5
