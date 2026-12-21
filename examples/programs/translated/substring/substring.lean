-- Extract a range by scalar position

-- Universal Translator Unicode scalar operation: ut_scalar_slice
def ut_scalar_slice (text : String) (first last : Int) : String :=
  String.ofList ((text.toList.take last.toNat).drop first.toNat)

def main : IO Unit := do
  let input : String := "a😀éz"
  IO.println (ut_scalar_slice input 1 4)
  IO.println (ut_scalar_slice input (-2) 2)
  IO.println (ut_scalar_slice input 4 2)
