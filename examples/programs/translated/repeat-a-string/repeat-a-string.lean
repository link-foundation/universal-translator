-- Repeat a text a given number of times
partial def repeat_ (text : String) (count : Int) : String := Id.run do
  let mut result : String := ""
  for index in (0 : Int)...<count do
    result := s!"{result}{text}"
  return result

def main : IO Unit := do
  IO.println (repeat_ "ha" 5)
  IO.println (repeat_ "*" 3)
