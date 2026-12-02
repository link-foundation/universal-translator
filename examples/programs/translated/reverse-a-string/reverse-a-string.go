// Reverse the scalar values in a text

package main

import "fmt"

// Universal Translator Unicode scalar operation: ut_scalar_characters
func ut_scalar_characters(text string) []string {
    values := make([]string, 0)
    for _, value := range text {
        values = append(values, string(value))
    }
    return values
}

func main() {
	input := "a😀é"
	reversed := ""
	characters := ut_scalar_characters(input)
	for _, scalar := range characters {
		reversed = fmt.Sprintf("%s%s", scalar, reversed)
	}
	fmt.Println(reversed)
}
