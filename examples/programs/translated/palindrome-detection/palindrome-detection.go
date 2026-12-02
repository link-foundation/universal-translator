// Check if a text reads the same in both directions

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

// Universal Translator Unicode scalar operation: ut_scalar_at
func ut_scalar_at(text string, index int) string {
    for _, value := range text {
        if index == 0 {
            return string(value)
        }
        index--
    }
    return ""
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

func palindrome(input string) string {
	size := ut_scalar_length(input)
	for index := 0; index < size; index++ {
		first := ut_scalar_at(input, index)
		last := ut_scalar_at(input, size - index - 1)
		if ut_scalar_compare(first, last) != 0 {
			return "no"
		}
	}
	return "yes"
}

func main() {
	fmt.Println(palindrome("😀a😀"))
	fmt.Println(palindrome("😀ab"))
	fmt.Println(palindrome(""))
}
