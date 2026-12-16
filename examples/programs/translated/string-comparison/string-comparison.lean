-- Compare texts in Unicode scalar order

-- Universal Translator Unicode scalar operation: ut_scalar_compare
def ut_scalar_compare (a b : String) : Int :=
  if a < b then -1 else if b < a then 1 else 0

def main : IO Unit := do
  IO.println (ut_scalar_compare "😀" "")
  IO.println (ut_scalar_compare "cat" "catalog")
  IO.println (ut_scalar_compare "café" "café")
  IO.println (ut_scalar_compare "é" "é")
