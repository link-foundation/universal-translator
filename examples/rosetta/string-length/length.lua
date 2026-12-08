local function report(sample)
    print(utf8.len(sample))
    print(string.len(sample))
end

report("møøse")
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
report("J̲o̲s̲é̲")
report("")
