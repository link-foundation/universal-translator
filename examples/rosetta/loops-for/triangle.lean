def main : IO Unit := do
  for length in (1 : Int)...<6 do
    for position in (1 : Int)...<(length + 1) do
      IO.print "*"
    IO.println ""
