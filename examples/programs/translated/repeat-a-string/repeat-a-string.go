package main

import "fmt"

// Repeat a text a given number of times
func repeat(text string, count int) string {
	result := ""
	for index := 0; index < count; index++ {
		result = fmt.Sprintf("%s%s", result, text)
	}
	return result
}

func main() {
	fmt.Println(repeat("ha", 5))
	fmt.Println(repeat("*", 3))
}
