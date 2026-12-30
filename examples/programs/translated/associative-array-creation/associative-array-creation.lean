import CommonLibrary

def main : IO Unit := do
  let mut colors : Int := (← CommonLibrary.mapCreate ())
  CommonLibrary.mapSet colors "blue" 2
  CommonLibrary.mapSet colors "red" 1
  CommonLibrary.mapSet colors "blue" 3
  IO.println (← CommonLibrary.mapSize colors)
  IO.println (← CommonLibrary.mapGet colors "blue")
