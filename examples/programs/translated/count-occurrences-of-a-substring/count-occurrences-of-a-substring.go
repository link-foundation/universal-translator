// Count non-overlapping occurrences of a substring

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

// Universal Translator Unicode scalar operation: ut_scalar_compare
func ut_scalar_compare(left string, right string) int {
    if left < right {
        return -1
    }
    if left > right {
        return 1
    }
    return 0
}

func occurrences(haystack string, needle string) int {
	width := ut_scalar_length(needle)
	if width == 0 {
		return 0
	}
	count := 0
	index := 0
	size := ut_scalar_length(haystack)
	for index + width <= size {
		if ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0 {
			count += 1
			index += width
		} else {
			index += 1
		}
	}
	return count
}

func main() {
	fmt.Println(occurrences("😀a😀a😀", "😀a"))
	fmt.Println(occurrences("aaaaa", "aa"))
	fmt.Println(occurrences("😀", ""))
}
