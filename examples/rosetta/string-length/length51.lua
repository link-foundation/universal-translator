local function report(sample)
    print(select(2, string.gsub(sample, "[^" .. string.char(128, 45, 191) .. "]", "")))
    print(string.len(sample))
end

report("møøse")
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
report("J̲o̲s̲é̲")
report("")
