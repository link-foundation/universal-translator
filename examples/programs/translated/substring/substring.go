// Extract a range by scalar position

package main

import "fmt"

// Universal Translator Unicode scalar operation: ut_scalar_slice
func ut_scalar_slice(text string, start int, end int) string {
    values := []rune(text)
    if start < 0 {
        start = 0
    }
    if end > len(values) {
        end = len(values)
    }
    if end <= start {
        return ""
    }
    return string(values[start:end])
}

func main() {
	input := "a😀éz"
	fmt.Println(ut_scalar_slice(input, 1, 4))
	fmt.Println(ut_scalar_slice(input, -2, 2))
	fmt.Println(ut_scalar_slice(input, 4, 2))
}
