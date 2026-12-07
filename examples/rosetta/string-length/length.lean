def report (sample : String) : IO Unit := do
  IO.println (String.length sample)
  IO.println sample.utf8ByteSize

def main : IO Unit := do
  report "møøse"
  report "𝔘𝔫𝔦𝔠𝔬𝔡𝔢"
  report "J̲o̲s̲é̲"
  report ""
