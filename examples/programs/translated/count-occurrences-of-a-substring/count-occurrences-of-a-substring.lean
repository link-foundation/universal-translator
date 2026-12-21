-- Count non-overlapping occurrences of a substring

-- Universal Translator Unicode scalar operation: ut_scalar_length
def ut_scalar_length (text : String) : Int := Int.ofNat (String.length text)

-- Universal Translator Unicode scalar operation: ut_scalar_slice
def ut_scalar_slice (text : String) (first last : Int) : String :=
  String.ofList ((text.toList.take last.toNat).drop first.toNat)

partial def occurrences (haystack : String) (needle : String) : Int := Id.run do
  let width : Int := (ut_scalar_length needle)
  if width == 0 then
    return 0
  let mut count : Int := 0
  let mut index : Int := 0
  let size : Int := (ut_scalar_length haystack)
  while index + width <= size do
    if (ut_scalar_slice haystack index (index + width)) == needle then
      count := count + 1
      index := index + width
    else
      index := index + 1
  return count

def main : IO Unit := do
  IO.println (occurrences "😀a😀a😀" "😀a")
  IO.println (occurrences "aaaaa" "aa")
  IO.println (occurrences "😀" "")
