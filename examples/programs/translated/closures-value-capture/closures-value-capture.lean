partial def makeAdder (offset : Int) : (Int → Int) := Id.run do
  let scale : Int := 2
  let add : (Int → Int) := (fun (value : Int) => value + offset * scale)
  return add

def main : IO Unit := do
  let addSix : (Int → Int) := makeAdder 3
  let addTen : (Int → Int) := makeAdder 5
  IO.println (addSix 10)
  IO.println (addTen 10)
  IO.println (addSix 20)
