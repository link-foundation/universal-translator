report <- function(sample) {
    cat(nchar(sample, type = "chars"), "\n", sep = "")
    cat(nchar(enc2utf8(sample), type = "bytes"), "\n", sep = "")
}

report("møøse")
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
report("J̲o̲s̲é̲")
report("")
