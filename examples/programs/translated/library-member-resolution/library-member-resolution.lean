-- Universal Translator UTF-16 operation: ut_utf16_length
def ut_utf16_length (text : String) : Int :=
  text.toList.foldl (fun n ch => n + (if ch.toNat > 65535 then 2 else 1)) 0

-- Universal Translator rounding operation: ut_integer_abs
def ut_integer_abs (value : Int) : Int := Int.ofNat value.natAbs

def main : IO Unit := do
  -- Find an absolute value and count the elements of an array and a string.
  let signedValue : Int := -4
  let items : Array Int := #[1, 2, 3]
  let text : String := "a😀"
  IO.println (ut_integer_abs signedValue)
  IO.println (Int.ofNat items.size)
  IO.println (ut_utf16_length text)
