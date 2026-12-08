def main : IO Unit := do
  for index in (1 : Int)...<11 do
    IO.print index
    if Int.tmod index 5 == 0 then
      IO.println ""
      continue
    IO.print ", "
