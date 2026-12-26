import CommonLibrary

def main : IO Unit := do
  let mut colors : Int := (← CommonLibrary.mapCreate ())
  CommonLibrary.mapSet colors "red" 3
  CommonLibrary.mapSet colors "blue" 2
  CommonLibrary.mapSet colors "amber" 1
  let keys : Array String := (← CommonLibrary.mapKeys colors)
  for index in (0 : Int)...<Int.ofNat keys.size do
    let key : String := keys[Int.toNat index]!
    IO.println s!"{key} {(← CommonLibrary.mapGet colors key)}"
