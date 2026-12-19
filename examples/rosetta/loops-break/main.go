package main

import "fmt"
import "math/rand"

// Universal Translator bounded random operation: ut_random_below2
var ut_random_below2 = rand.Intn

func main() {
	for true {
		first := ut_random_below2(20)
		fmt.Println(first)
		if first == 10 {
			break
		}
		second := ut_random_below2(20)
		fmt.Println(second)
	}
}
