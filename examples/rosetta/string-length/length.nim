import unicode

proc report(sample: string) =
  echo unicode.runeLen(sample)
  echo len(sample)

report("møøse")
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
report("J̲o̲s̲é̲")
report("")
