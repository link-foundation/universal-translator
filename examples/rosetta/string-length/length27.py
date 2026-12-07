# -*- coding: utf-8 -*-
def report(sample):
    print(len(sample.decode("UTF-8").encode("UTF-32LE")) // 4)
    print(len(sample.decode("UTF-8").encode("UTF-8")))


report("møøse")
report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
report("J̲o̲s̲é̲")
report("")
