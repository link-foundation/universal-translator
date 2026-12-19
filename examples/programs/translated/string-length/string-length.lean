-- Count the scalar values in a text

-- Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length (text : String) : Int := Int.ofNat (String.length text)

def main : IO Unit := do
  let input : String := "a😀é"
  IO.println (ut_scalar_length input)
  IO.println (ut_scalar_length "")
