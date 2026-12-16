-- Check if a text reads the same in both directions

-- Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length (text : String) : Int := Int.ofNat (String.length text)

-- Universal Translator Unicode scalar operation: ut_scalar_at
def ut_scalar_at (text : String) (index : Int) : String :=
  if index < 0 then "" else ((text.toList[index.toNat]?).map String.singleton).getD ""

partial def palindrome (input : String) : String := Id.run do
  let size : Int := (ut_scalar_length input)
  for index in (0 : Int)...<size do
    let first : String := (ut_scalar_at input index)
    let last : String := (ut_scalar_at input (size - index - 1))
    if first != last then
      return "no"
  return "yes"

def main : IO Unit := do
  IO.println (palindrome "😀a😀")
  IO.println (palindrome "😀ab")
  IO.println (palindrome "")
