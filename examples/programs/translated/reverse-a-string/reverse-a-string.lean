-- Reverse the scalar values in a text

-- Universal Translator Unicode scalar operation: ut_scalar_characters
def ut_scalar_characters (text : String) : Array String :=
  (text.toList.map String.singleton).toArray

def main : IO Unit := do
  let input : String := "a😀é"
  let mut reversed : String := ""
  let characters : Array String := (ut_scalar_characters input)
  for index in (0 : Int)...<Int.ofNat characters.size do
    let scalar : String := characters[Int.toNat index]!
    reversed := s!"{scalar}{reversed}"
  IO.println reversed
