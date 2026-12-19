package main

import "fmt"
import "unicode/utf8"

func report(sample string) {
	fmt.Println(utf8.RuneCountInString(sample))
	fmt.Println(len(sample))
}

func main() {
	report("møøse")
	report("𝔘𝔫𝔦𝔠𝔬𝔡𝔢")
	report("J̲o̲s̲é̲")
	report("")
}
