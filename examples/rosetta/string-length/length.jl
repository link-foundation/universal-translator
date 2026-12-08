function report(sample)
    println(length(sample))
    println(ncodeunits(sample))
end

report("møøse")
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
report("J̲o̲s̲é̲")
report("")
