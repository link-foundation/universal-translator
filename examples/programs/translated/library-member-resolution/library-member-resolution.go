package main

import "fmt"

// Universal Translator UTF-16 operation: ut_utf16_length
func ut_utf16_length(text string) int {
    count := 0
    for _, value := range text {
        count++
        if value > 0xFFFF {
            count++
        }
    }
    return count
}

// Universal Translator rounding operation: ut_integer_abs
func ut_integer_abs(value int) int {
    if value < 0 {
        return -value
    }
    return value
}

func main() {
	// Find an absolute value and count the elements of an array and a string.
	signedValue := -4
	items := []int{1, 2, 3}
	text := "a😀"
	fmt.Println(ut_integer_abs(signedValue))
	fmt.Println(len(items))
	fmt.Println(ut_utf16_length(text))
}
