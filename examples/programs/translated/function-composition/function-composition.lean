partial def square (value : Int) : Int := Id.run do
  return value * value

partial def addOne (value : Int) : Int := Id.run do
  return value + 1

partial def compose (outer : (Int → Int)) (inner : (Int → Int)) : (Int → Int) := Id.run do
  return (fun (value : Int) => (outer (inner value)))

def main : IO Unit := do
  let squareAfterAdd : (Int → Int) := compose square addOne
  let addAfterSquare : (Int → Int) := compose addOne square
  IO.println (squareAfterAdd 4)
  IO.println (addAfterSquare 4)
  IO.println ((compose squareAfterAdd addAfterSquare) 2)
