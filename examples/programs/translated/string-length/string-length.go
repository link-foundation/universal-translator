// Count the scalar values in a text

package main

import "fmt"

// Universal Translator Unicode scalar operation: ut_scalar_length
func ut_scalar_length(text string) int {
    count := 0
    for range text {
        count++
    }
    return count
}

func main() {
	input := "a😀é"
	fmt.Println(ut_scalar_length(input))
	fmt.Println(ut_scalar_length(""))
}
